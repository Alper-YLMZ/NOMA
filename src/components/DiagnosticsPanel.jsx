import { tr, locale } from "../lib/i18n.js";
import { useState, useEffect } from "react";
import { api } from "../lib/api";

export function DiagnosticsPanel({ status, act, selected }) {
  const finishLabels = {
    model_stop: tr(
      "Réponse terminée par le modèle",
      "Model finished the response",
    ),
    deterministic_tool: tr(
      "Calcul terminé par l’outil local · aucun modèle utilisé",
      "Local calculation complete · no model used",
    ),
    user_stop: tr("Arrêt demandé", "Stop requested"),
    critical_memory: tr("Mémoire disponible critique", "Critically low memory"),
    client_token_limit: tr(
      "Limite demandée par le client API",
      "API client limit reached",
    ),
    engine_or_connection_error: tr(
      "Erreur du moteur ou de la connexion",
      "Engine or connection error",
    ),
    client_disconnected: tr("Interface déconnectée", "Interface disconnected"),
    governor_error: tr(
      "Contrôle du moteur indisponible",
      "Engine controls unavailable",
    ),
    request_failed: tr("Échec de la demande", "Request failed"),
    previous_session_ended: tr(
      "Session précédente interrompue",
      "Previous session interrupted",
    ),
    running: tr("En cours", "Running"),
    finished: tr("Terminée", "Completed"),
  };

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
    if (!response.ok)
      throw new Error(
        tr(
          "Ce journal n’est plus disponible.",
          "This log is no longer available.",
        ),
      );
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
        {tr(
          "Journaux locaux par réponse : compteurs de tokens du moteur, températures disponibles avec leur date de mesure, RAM, cadence, pauses, reprises et motif de fin. Les fragments réseau ne sont pas assimilés à des tokens.",
          "Local logs show engine token counts, timestamped temperature readings where available, RAM, speed, pauses, resumptions and the reason each response ended. Network chunks are counted separately from tokens.",
        )}
      </p>
      <p>
        {tr(
          "Le texte de vos messages, le code produit, les clés API et le raisonnement interne ne sont pas recopiés dans ces journaux. Ils contiennent des identifiants de discussion et de matériel. Aucun envoi automatique.",
          "These logs omit your messages, generated code, API keys and private reasoning. They include chat and device identifiers. Nothing is sent automatically.",
        )}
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
          {tr(
            "Journal détaillé pour les prochaines réponses",
            "Record detailed logs for future responses",
          )}
        </label>
        <label>
          {tr("Conservation (jours)", "Retention (days)")}
          <input
            type="number"
            min="1"
            max="365"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </label>
        <button className="secondary">{tr("Enregistrer", "Save")}</button>
      </form>
      <p className="safety-note">
        {tr(
          "Les anciens journaux terminés sont purgés au-delà de cette durée ou de 512 Mo. Un capteur est échantillonné moins souvent que les tokens : sa dernière valeur n’est pas une nouvelle mesure à chaque token. Un arrêt brutal de Windows peut laisser un journal partiel.",
          "Completed logs are removed after this period or when storage exceeds 512 MB. Sensors update less often than tokens, so readings may repeat. An unexpected Windows shutdown may leave a partial log.",
        )}
      </p>
      <button
        className="secondary"
        disabled={loading}
        onClick={() => setRevision((n) => n + 1)}
      >
        {loading
          ? tr("Chargement…", "Loading…")
          : tr("Actualiser les diagnostics", "Refresh diagnostics")}
      </button>
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !visible.length && (
        <p>
          {tr(
            "Aucun diagnostic disponible pour cette sélection. Les anciennes réponses ne peuvent pas être instrumentées rétroactivement.",
            "No diagnostics for this selection. Logging cannot be added retroactively.",
          )}
        </p>
      )}
      {visible.map((row) => (
        <section className="diagnostic-row" key={row.id}>
          <strong>
            {row.model || tr("Chargement non terminé", "Loading incomplete")} ·{" "}
            {row.backend?.toUpperCase() ||
              tr("moteur inconnu", "unknown engine")}
          </strong>
          <small>
            {new Date(row.created * 1000).toLocaleString(locale())} ·{" "}
            {row.stats?.tokens ?? tr("non mesuré", "not measured")} tokens
            {row.stats?.token_count_final
              ? tr(" (décompte final)", " (final count)")
              : tr(" (partiel ou indisponible)", " (partial or unavailable)")}
          </small>
          <dl>
            <div>
              <dt>{tr("Fin", "End")}</dt>
              <dd>
                {finishLabels[row.stats?.finish_cause || row.state] ||
                  row.stats?.finish_cause ||
                  row.state}
              </dd>
            </div>
            <div>
              <dt>{tr("Durée", "Duration")}</dt>
              <dd>{row.stats?.seconds?.toLocaleString(locale()) ?? "—"} s</dd>
            </div>
            <div>
              <dt>
                {tr("Pauses / cadence réduite", "Pauses / reduced speed")}
              </dt>
              <dd>
                {row.stats?.paused_seconds ?? 0} /{" "}
                {row.stats?.throttled_seconds ?? 0} s
              </dd>
            </div>
            <div>
              <dt>{tr("Fenêtres de contexte", "Context windows")}</dt>
              <dd>{row.stats?.segments ?? "—"}</dd>
            </div>
          </dl>
          <small>
            {row.journal?.dropped_events
              ? `${row.journal.dropped_events} ${tr("événements non enregistrés.", "unrecorded events.")}`
              : ""}
            {row.journal?.error
              ? `${tr("Erreur de journal :", "Log error ·")} ${row.journal.error}`
              : ""}
          </small>
          <button
            className="secondary"
            disabled={!row.available}
            onClick={() => act(() => download(row.id))}
          >
            {row.available
              ? tr(
                  "Télécharger le journal compressé",
                  "Download compressed log",
                )
              : tr(
                  "Journal désactivé, absent ou expiré",
                  "Logging disabled, missing or expired",
                )}
          </button>
        </section>
      ))}
    </>
  );
}
