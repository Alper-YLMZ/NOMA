import { useState } from "react";
import { api } from "../lib/api";
import { MODES } from "../lib/reasoningModes.js";

const LABELS = MODES.filter((item) => item.id !== "auto").map(
  ({ id, name }) => [id, name],
);
const gb = (bytes) =>
  `${(bytes / 1024 ** 3).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Go`;

export function ModelDetails({ status, act, busy }) {
  const [drafts, setDrafts] = useState({});
  const profile = status.profile;
  if (!profile)
    return (
      <section className="settings-section">
        <h3>Modèles de cet ordinateur</h3>
        <p>Le benchmark déterminera les modèles adaptés à cette machine.</p>
      </section>
    );
  const main = profile.model;
  const fast = profile.fast_model || main;
  const choices = status.model_choices || {};
  const options = status.alternatives || [];
  const blocked = busy || status.job.active;
  const name = (id) =>
    options.find((m) => m.id === id)?.name ||
    status.benchmarks?.find((m) => m.model_id === id)?.model_name ||
    (main.id === id ? main.name : fast.id === id ? fast.name : id);
  function observation(level, modelId) {
    const recommended = profile.levels?.[level];
    if (recommended?.model_id === modelId) return recommended;
    const rows = (status.benchmarks || []).filter(
      (row) =>
        row.model_id === modelId && ["quick", "extended"].includes(row.depth),
    );
    const depth = ["instant", "comfort"].includes(level) ? "quick" : "extended";
    return rows.find((row) => row.depth === depth) || rows[0];
  }
  return (
    <section className="settings-section model-details">
      <h3>Les modèles de cet ordinateur</h3>
      <p>
        Le calibrage reste le point de départ. Vous pouvez essayer un autre
        modèle pour un niveau précis, puis revenir aux recommandations.
      </p>
      <div className="loaded-model">
        <span
          className={status.active_model ? "status-dot online" : "status-dot"}
        />
        <div>
          <strong>{status.active_model?.name || "Aucun modèle chargé"}</strong>
          <small>
            {status.active_model
              ? `Actuellement en mémoire · ${status.active_model.backend.toUpperCase()}${status.active_model.vision ? " · photos" : ""}`
              : "Chargement à votre prochaine question."}
          </small>
        </div>
      </div>
      <dl className="mode-models">
        <div>
          <dt>Automatique</dt>
          <dd>
            Choisit le niveau, puis son modèle
            <small>Vos choix par niveau sont également respectés.</small>
          </dd>
        </div>
        {LABELS.map(([id, label]) => {
          const key =
            choices[id] ||
            profile.levels?.[id]?.model_id ||
            (["instant", "comfort"].includes(id) ? fast.id : main.id);
          const measured = observation(id, key);
          return (
            <div key={id}>
              <dt>{label}</dt>
              <dd>
                {name(key)}
                <small>
                  {choices[id]
                    ? "Votre choix · essai de fonctionnement terminé"
                    : "Recommandation du calibrage"}
                  {measured?.quality &&
                    ` · ${measured.quality.passed}/${measured.quality.total} contrôles réussis`}
                </small>
                <small>
                  {id === "instant" || id === "comfort"
                    ? "Réponse directe · raisonnement interne désactivé si pris en charge."
                    : "Raisonnement interne activé si l’architecture le permet, sans plafond artificiel de sortie."}{" "}
                  {measured?.short_turn && (
                    <span>
                      Échange court · {measured.short_turn.seconds.toFixed(2)} s
                      jusqu’à la fin · premier texte en{" "}
                      {measured.short_turn.visible_seconds?.toFixed(2) ?? "—"}{" "}
                      s.{" "}
                    </span>
                  )}
                  {measured &&
                    `Essai sur ${measured.backend.toUpperCase()} · ${measured.elapsed_seconds} s pour le protocole ${measured.depth === "quick" ? "direct" : "approfondi"}.`}
                </small>
              </dd>
            </div>
          );
        })}
        {profile.vision_model && (
          <div>
            <dt>Photos</dt>
            <dd>{profile.vision_model.name}</dd>
          </div>
        )}
      </dl>
      <details className="model-customization">
        <summary>Personnaliser les modèles par niveau</summary>
        <p>
          Un fichier plus lourd peut être plus lent et ne garantit pas une
          meilleure réponse. Seuls les modèles estimés compatibles avec la
          mémoire disponible sont proposés. Chaque nouveau choix est téléchargé
          si nécessaire, puis essayé avant activation.
        </p>
        {LABELS.map(([id, label]) => {
          const value = drafts[id] ?? choices[id] ?? "";
          const selected = options.find((m) => m.id === value);
          const observed = selected && observation(id, selected.id);
          return (
            <div className="model-choice" key={id}>
              <label htmlFor={`model-${id}`}>{label}</label>
              <select
                id={`model-${id}`}
                value={value}
                disabled={blocked}
                onChange={(e) => setDrafts({ ...drafts, [id]: e.target.value })}
              >
                <option value="">Recommandation automatique</option>
                {value && !selected && (
                  <option value={value} disabled>
                    {name(value)} · mémoire actuellement insuffisante
                  </option>
                )}
                {options.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {gb(m.size)} · {m.relative}
                    {m.thinking ? " · raisonnement" : ""}
                    {m.installed ? " · présent" : ""}
                  </option>
                ))}
              </select>
              {selected && (
                <small>
                  {selected.purpose} ·{" "}
                  {selected.installed
                    ? "Fichier présent"
                    : `${gb(selected.size)} à télécharger`}{" "}
                  · RAM estimée : {gb(selected.memory_estimate)}
                  {observed
                    ? ` · ${observed.quality.passed}/${observed.quality.total} contrôles (${{ extended: "approfondi", reasoning: "raisonnement", window: "contexte", quick: "rapide" }[observed.depth] || "rapide"}) · ${observed.elapsed_seconds} s au total · premier texte ${observed.first_token?.toFixed(2) ?? "indisponible"} s (${observed.backend})`
                    : " · Mesure indisponible"}
                </small>
              )}
              <button
                className="secondary"
                disabled={blocked || value === (choices[id] || "")}
                onClick={() =>
                  act(() =>
                    api("model-choice", { mode: id, model_id: value || null }),
                  )
                }
              >
                {value ? "Tester et utiliser" : "Rétablir la recommandation"}
              </button>
            </div>
          );
        })}
        {status.job.active && (
          <div className="notice" role="status">
            {status.job.message}
            <button
              className="text-button"
              onClick={() => act(() => api("cancel", {}))}
            >
              Interrompre
            </button>
          </div>
        )}
        {!status.job.active &&
          ["error", "cancelled"].includes(status.job.phase) && (
            <p role="alert">
              {status.job.message} Le choix précédent est conservé.
            </p>
          )}
        <button
          className="secondary"
          disabled={blocked || !Object.keys(choices).length}
          onClick={() =>
            act(async () => {
              await api("model-choice", { reset: true });
              setDrafts({});
            })
          }
        >
          Revenir à toutes les recommandations
        </button>
      </details>
      <p className="safety-note">
        Les garde-fous de mémoire et de température restent actifs. En cas de
        manque de mémoire, un repli annoncé peut utiliser le profil léger. Le
        mode Approfondi ne rend pas un modèle infaillible, notamment en
        mécanique ou en calcul.
      </p>
    </section>
  );
}
