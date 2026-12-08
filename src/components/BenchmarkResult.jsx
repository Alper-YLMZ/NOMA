import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

const LABELS = {
  numeric: "Calcul numérique",
  mechanics: "Mécanique",
  logic: "Logique",
  instructions: "Consignes",
  reading: "Compréhension",
  translation: "Traduction",
  technical: "Analyse technique",
  physics: "Physique",
  complex: "Problème à plusieurs étapes",
  prose: "Rédaction sous contraintes",
  math: "Mathématiques",
  false_premise: "Prémisses incorrectes",
  long_context: "Rappel en contexte",
  context: "Rappel dans la fenêtre du modèle",
  code: "Python · AST statique",
};
const num = (v) =>
  v == null
    ? "Non mesuré"
    : v.toLocaleString("fr-FR", { maximumFractionDigits: 2 });

export function BenchmarkResult({ id }) {
  const [record, setRecord] = useState(null),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setRecord(null);
    setError("");
    api(`benchmark-record/${id}`)
      .then((row) => {
        if (active) setRecord(row);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [id]);
  if (error) return <p role="alert">{error}</p>;
  if (!record) return <p role="status">Lecture du résultat…</p>;
  const samples = record.resources?.samples || [];
  const start = samples[0]?.at || 0,
    duration = Math.max(1, (samples.at(-1)?.at || 0) - start);
  function curve(key) {
    let path = "",
      connected = false;
    for (const row of samples) {
      if (!Number.isFinite(row[key])) {
        connected = false;
        continue;
      }
      path += `${connected ? "L" : "M"}${(50 + ((row.at - start) / duration) * 700).toFixed(1)},${(200 - (row[key] / 120) * 170).toFixed(1)} `;
      connected = true;
    }
    return path;
  }
  const categories = record.quality?.categories || {};
  return (
    <section className="benchmark-result">
      <h3>
        {record.model_name} · {record.backend.toUpperCase()}
      </h3>
      <p>
        {record.suite} ·{" "}
        {
          { extended: "Approfondi", window: "Contexte", quick: "Rapide" }[
            record.depth || "quick"
          ]
        }{" "}
        · {record.on_battery ? "Batterie" : "Secteur"}
      </p>
      <div className="benchmark-categories">
        {Object.entries(categories).map(([key, result]) => (
          <div key={key}>
            <span>{LABELS[key] || key}</span>
            <meter
              aria-label={LABELS[key] || key}
              min="0"
              max={result.total}
              value={result.passed}
            />
            <strong>
              {result.passed}/{result.total}
            </strong>
          </div>
        ))}
      </div>
      <p>{record.quality?.scope}</p>
      <dl className="settings-facts">
        <div>
          <dt>Temps total, chargement compris</dt>
          <dd>{num(record.elapsed_seconds)} s</dd>
        </div>
        <div>
          <dt>Durée de génération totale</dt>
          <dd>{num(record.seconds)} s</dd>
        </div>
        <div>
          <dt>Premier token moyen</dt>
          <dd>{num(record.first_token)} s</dd>
        </div>
        <div>
          <dt>Chargement</dt>
          <dd>{num(record.load_seconds)} s</dd>
        </div>
        <div>
          <dt>CPU · initial / moyen / max.</dt>
          <dd>
            {num(record.resources?.cpu_initial_c)} /{" "}
            {num(record.resources?.cpu_average_c)} /{" "}
            {num(record.resources?.cpu_peak_c)} °C
          </dd>
        </div>
        <div>
          <dt>GPU · initial / moyen / max.</dt>
          <dd>
            {num(record.resources?.gpu_initial_c)} /{" "}
            {num(record.resources?.gpu_average_c)} /{" "}
            {num(record.resources?.gpu_peak_c)} °C
          </dd>
        </div>
        <div>
          <dt>Énergie GPU échantillonnée</dt>
          <dd>
            {num(record.resources?.gpu_energy_j)}{" "}
            {record.resources?.gpu_energy_j != null &&
              "J · périphérique entier"}
          </dd>
        </div>
        <div>
          <dt>Contexte / seed / sortie par exercice</dt>
          <dd>
            {record.protocol?.context} / {record.protocol?.seed} /{" "}
            {record.protocol?.max_output_tokens} tokens
          </dd>
        </div>
        {record.protocol?.reasoning_budget > 0 && (
          <div>
            <dt>Budget de réflexion par exercice</dt>
            <dd>{record.protocol.reasoning_budget} tokens</dd>
          </div>
        )}
      </dl>
      {samples.some((row) => row.cpu_c != null || row.gpu_c != null) ? (
        <figure className="resource-chart">
          <figcaption>
            Températures pendant l’essai <span>CPU forêt · GPU gris</span>
          </figcaption>
          <svg
            viewBox="0 0 780 230"
            role="img"
            aria-label="Températures réellement échantillonnées pendant cet essai, en degrés Celsius"
          >
            <line x1="50" x2="750" y1="200" y2="200" className="chart-grid" />
            <text x="10" y="35">
              120 °C
            </text>
            <text x="20" y="200">
              0
            </text>
            <path d={curve("cpu_c")} fill="none" className="chart-line" />
            <path
              d={curve("gpu_c")}
              fill="none"
              className="chart-line chart-secondary"
            />
            <text x="50" y="223">
              Début
            </text>
            <text x="750" y="223" textAnchor="end">
              {num(duration)} s
            </text>
          </svg>
        </figure>
      ) : (
        <p>
          Aucune courbe thermique : aucun capteur exploitable n’a été enregistré
          pendant cet essai.
        </p>
      )}
      <details>
        <summary>Exercices et réponses vérifiées</summary>
        {record.cases?.map((row) => (
          <div className="benchmark-case" key={row.case}>
            <strong>
              {LABELS[row.category] || row.case}
              {row.raw_prompt_tokens
                ? " · " + row.raw_prompt_tokens + " tokens de texte"
                : ""}{" "}
              ·{" "}
              {row.correct === null
                ? "Non noté"
                : row.correct
                  ? "Réussi"
                  : "Non réussi"}
            </strong>
            {row.prompt && <p>{row.prompt}</p>}
            <pre>{row.answer || "Réponse vide"}</pre>
            {row.numeric_result === true && !row.correct && (
              <p>
                Valeur numérique attendue trouvée. La réponse ne respecte pas le
                format demandé.
              </p>
            )}
            {row.expected != null && (
              <p>
                Attendu :{" "}
                {row.expected === "python_square"
                  ? "Une fonction carre(x) qui renvoie x × x"
                  : row.expected === "notice_rubric"
                    ? "Avis de 12 à 35 mots, fermeture et réouverture aux jours indiqués."
                    : Array.isArray(row.expected)
                      ? row.expected.join(" ou ")
                      : typeof row.expected === "object"
                        ? JSON.stringify(row.expected)
                        : row.expected}
              </p>
            )}
            <small>
              {num(row.stats?.seconds)} s · {row.stats?.tokens} tokens ·{" "}
              {row.stats?.finish_cause}
            </small>
          </div>
        ))}
      </details>
      <p className="safety-note">
        Les tests imposent un format exact. Un échec peut venir du format plutôt
        que du raisonnement. Le code est analysé statiquement et n’est jamais
        exécuté. Ce petit échantillon ne constitue pas un classement général des
        modèles.
      </p>
    </section>
  );
}
