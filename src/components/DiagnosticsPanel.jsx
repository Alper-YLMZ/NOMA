import { useState, useEffect } from "react";
import { api } from "../lib/api";
const finishLabels = {
  model_stop: "Réponse terminée par le modèle",
  deterministic_tool: "Calcul terminé par l’outil local · aucun modèle utilisé",
  user_stop: "Arrêt demandé",
  critical_memory: "Mémoire disponible critique",
  client_token_limit: "Limite demandée par le client API",
  engine_or_connection_error: "Erreur du moteur ou de la connexion",
  client_disconnected: "Interface déconnectée",
  governor_error: "Contrôle du moteur indisponible",
  request_failed: "Échec de la demande",
  previous_session_ended: "Session précédente interrompue",
  running: "En cours",
  finished: "Terminée",
};
export function DiagnosticsPanel({ status, act, selected }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  const [enabled, setEnabled] = useState(status.diagnostics?.enabled ?? true);
  const [days, setDays] = useState(status.diagnostics?.days || 30);
  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setError("");
    api(
      selected ? `diagnostics/${encodeURIComponent(selected)}` : "diagnostics",
    )
      .then((data) => {
        if (mounted) setRows(data.generations);
      })
      .catch((err) => {
        if (mounted) setError(err.message);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [selected, revision]);
  async function download(id) {
    const response = await fetch(`/api/generation-log/${id}`, {
      headers: { "X-Noma-Client": "1" },
    });
    if (!response.ok) throw new Error("Ce journal n’est plus disponible.");
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement("a");
    link.href = url;
    link.download = `noma-generation-${id}.jsonl.gz`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const visible = selected ? rows.filter((row) => row.id === selected) : rows;
  return (
    <>
      <p>
        Journaux locaux par réponse : compteurs de tokens du moteur,
        températures disponibles avec leur date de mesure, RAM, cadence, pauses,
        reprises et motif de fin. Les fragments réseau ne sont pas assimilés à
        des tokens.
      </p>
      <p>
        Le texte de vos messages, le code produit, les clés API et le
        raisonnement interne ne sont pas recopiés dans ces journaux. Ils
        contiennent des identifiants de discussion et de matériel. Aucun envoi
        automatique.
      </p>
      <form
        className="thermal-form"
        onSubmit={(e) => {
          e.preventDefault();
          act(() => api("diagnostics-settings", { enabled, days }));
        }}
      >
        <label className="check-label">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
          />
          Journal détaillé pour les prochaines réponses
        </label>
        <label>
          Conservation (jours)
          <input
            type="number"
            min="1"
            max="365"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </label>
        <button className="secondary">Enregistrer</button>
      </form>
      <p className="safety-note">
        Les anciens journaux terminés sont purgés au-delà de cette durée ou de
        512 Mo. Un capteur est échantillonné moins souvent que les tokens : sa
        dernière valeur n’est pas une nouvelle mesure à chaque token. Un arrêt
        brutal de Windows peut laisser un journal partiel.
      </p>
      <button
        className="secondary"
        disabled={loading}
        onClick={() => setRevision((n) => n + 1)}
      >
        {loading ? "Chargement…" : "Actualiser les diagnostics"}
      </button>
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !visible.length && (
        <p>
          Aucun diagnostic disponible pour cette sélection. Les anciennes
          réponses ne peuvent pas être instrumentées rétroactivement.
        </p>
      )}
      {visible.map((row) => (
        <section className="diagnostic-row" key={row.id}>
          <strong>
            {row.model || "Chargement non terminé"} ·{" "}
            {row.backend?.toUpperCase() || "moteur inconnu"}
          </strong>
          <small>
            {new Date(row.created * 1000).toLocaleString("fr-FR")} ·{" "}
            {row.stats?.tokens ?? "non mesuré"} tokens
            {row.stats?.token_count_final
              ? " (décompte final)"
              : " (partiel ou indisponible)"}
          </small>
          <dl>
            <div>
              <dt>Fin</dt>
              <dd>
                {finishLabels[row.stats?.finish_cause || row.state] ||
                  row.stats?.finish_cause ||
                  row.state}
              </dd>
            </div>
            <div>
              <dt>Durée</dt>
              <dd>{row.stats?.seconds?.toLocaleString("fr-FR") ?? "—"} s</dd>
            </div>
            <div>
              <dt>Pauses / cadence réduite</dt>
              <dd>
                {row.stats?.paused_seconds ?? 0} /{" "}
                {row.stats?.throttled_seconds ?? 0} s
              </dd>
            </div>
            <div>
              <dt>Fenêtres de contexte</dt>
              <dd>{row.stats?.segments ?? "—"}</dd>
            </div>
          </dl>
          <small>
            {row.journal?.dropped_events
              ? `${row.journal.dropped_events} événements non enregistrés.`
              : ""}
            {row.journal?.error
              ? `Erreur de journal : ${row.journal.error}`
              : ""}
          </small>
          <button
            className="secondary"
            disabled={!row.available}
            onClick={() => act(() => download(row.id))}
          >
            {row.available
              ? "Télécharger le journal compressé"
              : "Journal désactivé, absent ou expiré"}
          </button>
        </section>
      ))}
    </>
  );
}
