import { tr, locale } from "../lib/i18n.js";
import { useState } from "react";
import { api } from "../lib/api";
import { MODES } from "../lib/reasoningModes.js";

const gb = (bytes) =>
  `${(bytes / 1024 ** 3).toLocaleString(locale(), { maximumFractionDigits: 1 })} ${tr("Go", "GB")}`;

export function ModelDetails({ status, act, busy }) {
  const LABELS = MODES.filter((item) => item.id !== "auto").map(
    ({ id, name }) => [id, name],
  );

  const [drafts, setDrafts] = useState({});
  const profile = status.profile;
  if (!profile)
    return (
      <section className="settings-section">
        <h3>{tr("Modèles de cet ordinateur", "Models for this computer")}</h3>
        <p>
          {tr(
            "Le benchmark déterminera les modèles adaptés à cette machine.",
            "The benchmark will identify suitable models for this computer.",
          )}
        </p>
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
      <h3>{tr("Les modèles de cet ordinateur", "Models on this computer")}</h3>
      <p>
        {tr(
          "Le calibrage reste le point de départ. Vous pouvez essayer un autre modèle pour un niveau précis, puis revenir aux recommandations.",
          "Start with the calibration results. You can try another model for any level, then restore the recommendations.",
        )}
      </p>
      <div className="loaded-model">
        <span
          className={status.active_model ? "status-dot online" : "status-dot"}
        />
        <div>
          <strong>
            {status.active_model?.name ||
              tr("Aucun modèle chargé", "No model loaded")}
          </strong>
          <small>
            {status.active_model
              ? `${tr("Actuellement en mémoire", "Currently loaded")} · ${status.active_model.backend.toUpperCase()}${status.active_model.vision ? " · photos" : ""}`
              : tr(
                  "Chargement à votre prochaine question.",
                  "A model will load with your next question.",
                )}
          </small>
        </div>
      </div>
      <dl className="mode-models">
        <div>
          <dt>{tr("Automatique", "Automatic")}</dt>
          <dd>
            {tr(
              "Choisit le niveau, puis son modèle",
              "Chooses a level, then a model",
            )}
            <small>
              {tr(
                "Vos choix par niveau sont également respectés.",
                "Your choices for each level still apply.",
              )}
            </small>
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
                    ? tr(
                        "Votre choix · essai de fonctionnement terminé",
                        "Your choice · model tested successfully",
                      )
                    : tr(
                        "Recommandation du calibrage",
                        "Recommended by calibration",
                      )}
                  {measured?.quality &&
                    ` · ${measured.quality.passed}/${measured.quality.total} ${tr("contrôles réussis", "checks passed")}`}
                </small>
                <small>
                  {id === "instant" || id === "comfort"
                    ? tr(
                        "Réponse directe · raisonnement interne désactivé si pris en charge.",
                        "Direct response · internal reasoning disabled where supported.",
                      )
                    : tr(
                        "Raisonnement interne activé si l’architecture le permet, sans plafond artificiel de sortie.",
                        "Internal reasoning enabled where supported, with no arbitrary output cap.",
                      )}{" "}
                  {measured?.short_turn && (
                    <span>
                      {tr("Échange court · ", "Short exchange · ")}
                      {measured.short_turn.seconds.toFixed(2)}
                      {tr(
                        " s jusqu’à la fin · premier texte en",
                        " s total · first text in",
                      )}{" "}
                      {measured.short_turn.visible_seconds?.toFixed(2) ?? "—"}{" "}
                      s.{" "}
                    </span>
                  )}
                  {measured &&
                    `${tr("Essai sur", "Tested on")} ${measured.backend.toUpperCase()} · ${measured.elapsed_seconds} ${tr("s pour le protocole", "s ·")} ${measured.depth === "quick" ? "direct" : tr("approfondi", "extended")}.`}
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
        <summary>
          {tr(
            "Personnaliser les modèles par niveau",
            "Customize models by level",
          )}
        </summary>
        <p>
          {tr(
            "Un fichier plus lourd peut être plus lent et ne garantit pas une meilleure réponse. Seuls les modèles estimés compatibles avec la mémoire disponible sont proposés. Chaque nouveau choix est téléchargé si nécessaire, puis essayé avant activation.",
            "Larger models can be slower and may not give better answers. NOMA shows only models expected to fit in available memory. Each new selection is downloaded if needed and tested before use.",
          )}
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
                <option value="">
                  {tr("Recommandation automatique", "Automatic recommendation")}
                </option>
                {value && !selected && (
                  <option value={value} disabled>
                    {name(value)}
                    {tr(
                      " · mémoire actuellement insuffisante",
                      " · not enough memory right now",
                    )}
                  </option>
                )}
                {options.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} · {gb(m.size)} · {m.relative}
                    {m.thinking ? tr(" · raisonnement", " · reasoning") : ""}
                    {m.installed ? tr(" · présent", " · installed") : ""}
                  </option>
                ))}
              </select>
              {selected && (
                <small>
                  {selected.purpose} ·{" "}
                  {selected.installed
                    ? tr("Fichier présent", "File available")
                    : `${gb(selected.size)} ${tr("à télécharger", "to download")}`}{" "}
                  {tr("· RAM estimée : ", "· estimated RAM ")}
                  {gb(selected.memory_estimate)}
                  {observed
                    ? ` · ${observed.quality.passed}/${observed.quality.total} ${tr("contrôles", "checks")} (${{ extended: tr("approfondi", "extended"), reasoning: tr("raisonnement", "reasoning"), window: tr("contexte", "context"), quick: tr("rapide", "quick") }[observed.depth] || tr("rapide", "quick")}) · ${observed.elapsed_seconds} ${tr("s au total · premier texte", "s total · first text")} ${observed.first_token?.toFixed(2) ?? tr("indisponible", "unavailable")} s (${observed.backend})`
                    : tr(
                        " · Mesure indisponible",
                        " · No measurement available",
                      )}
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
                {value
                  ? tr("Tester et utiliser", "Test and use")
                  : tr("Rétablir la recommandation", "Restore recommendation")}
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
              {tr("Interrompre", "Stop")}
            </button>
          </div>
        )}
        {!status.job.active &&
          ["error", "cancelled"].includes(status.job.phase) && (
            <p role="alert">
              {status.job.message}
              {tr(
                " Le choix précédent est conservé.",
                " Your previous choice has been kept.",
              )}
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
          {tr(
            "Revenir à toutes les recommandations",
            "Restore all recommendations",
          )}
        </button>
      </details>
      <p className="safety-note">
        {tr(
          "Les garde-fous de mémoire et de température restent actifs. En cas de manque de mémoire, un repli annoncé peut utiliser le profil léger. Le mode Approfondi ne rend pas un modèle infaillible, notamment en mécanique ou en calcul.",
          "Memory and temperature safeguards remain active. If memory runs low, NOMA may switch to a lighter profile and let you know. Even Deep mode can make mistakes, especially in mechanics and math.",
        )}
      </p>
    </section>
  );
}
