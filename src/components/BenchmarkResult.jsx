import { tr, locale } from "../lib/i18n.js";
import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

const num = (v) =>
  v == null
    ? tr("Non mesuré", "Not measured")
    : v.toLocaleString(locale(), { maximumFractionDigits: 2 });

export function BenchmarkResult({ id }) {
  const LABELS = {
    numeric: tr("Calcul numérique", "Arithmetic"),
    mechanics: tr("Mécanique", "Mechanics"),
    logic: tr("Logique", "Logic"),
    instructions: tr("Consignes", "Following instructions"),
    reading: tr("Compréhension", "Reading comprehension"),
    translation: tr("Traduction", "Translation"),
    technical: tr("Analyse technique", "Technical analysis"),
    physics: tr("Physique", "Physics"),
    complex: tr("Problème à plusieurs étapes", "Multi-step problem"),
    prose: tr("Rédaction sous contraintes", "Constrained writing"),
    math: tr("Mathématiques", "Mathematics"),
    false_premise: tr("Prémisses incorrectes", "False premises"),
    long_context: tr("Rappel en contexte", "Context recall"),
    context: tr(
      "Rappel dans la fenêtre du modèle",
      "Recall within the model’s context window",
    ),
    code: tr("Python · AST statique", "Python · static AST"),
  };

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
  if (!record)
    return <p role="status">{tr("Lecture du résultat…", "Loading result…")}</p>;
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
          {
            extended: tr("Approfondi", "Extended"),
            reasoning: tr("Raisonnement", "Reasoning"),
            window: tr("Contexte", "Context"),
            quick: tr("Rapide", "Quick"),
          }[record.depth || "quick"]
        }{" "}
        ·{" "}
        {record.on_battery
          ? tr("Batterie", "Battery")
          : tr("Secteur", "Plugged in")}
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
          <dt>
            {tr(
              "Temps total, chargement compris",
              "Total time including loading",
            )}
          </dt>
          <dd>{num(record.elapsed_seconds)} s</dd>
        </div>
        <div>
          <dt>{tr("Durée de génération totale", "Total generation time")}</dt>
          <dd>{num(record.seconds)} s</dd>
        </div>
        <div>
          <dt>{tr("Premier token moyen", "Average time to first token")}</dt>
          <dd>{num(record.first_token)} s</dd>
        </div>
        <div>
          <dt>{tr("Chargement", "Load time")}</dt>
          <dd>{num(record.load_seconds)} s</dd>
        </div>
        <div>
          <dt>
            {tr(
              "CPU · initial / moyen / max.",
              "CPU · initial / average / peak",
            )}
          </dt>
          <dd>
            {num(record.resources?.cpu_initial_c)} /{" "}
            {num(record.resources?.cpu_average_c)} /{" "}
            {num(record.resources?.cpu_peak_c)} °C
          </dd>
        </div>
        <div>
          <dt>
            {tr(
              "GPU · initial / moyen / max.",
              "GPU · initial / average / peak",
            )}
          </dt>
          <dd>
            {num(record.resources?.gpu_initial_c)} /{" "}
            {num(record.resources?.gpu_average_c)} /{" "}
            {num(record.resources?.gpu_peak_c)} °C
          </dd>
        </div>
        <div>
          <dt>{tr("Énergie GPU échantillonnée", "Sampled GPU energy")}</dt>
          <dd>
            {num(record.resources?.gpu_energy_j)}{" "}
            {record.resources?.gpu_energy_j != null &&
              tr("J · périphérique entier", "J · entire device")}
          </dd>
        </div>
        <div>
          <dt>
            {tr(
              "Contexte / seed / sortie par exercice",
              "Context / seed / output per task",
            )}
          </dt>
          <dd>
            {record.protocol?.context} / {record.protocol?.seed} /{" "}
            {record.protocol?.max_output_tokens} tokens
          </dd>
        </div>
        {record.protocol?.reasoning_budget > 0 && (
          <div>
            <dt>
              {tr(
                "Budget de réflexion par exercice",
                "Reasoning budget per task",
              )}
            </dt>
            <dd>{record.protocol.reasoning_budget} tokens</dd>
          </div>
        )}
      </dl>
      {samples.some((row) => row.cpu_c != null || row.gpu_c != null) ? (
        <figure className="resource-chart">
          <figcaption>
            {tr(
              "Températures pendant l’essai ",
              "Temperatures during the test ",
            )}
            <span>
              {tr("CPU forêt · GPU gris", "CPU in green · GPU in gray")}
            </span>
          </figcaption>
          <svg
            viewBox="0 0 780 230"
            role="img"
            aria-label={tr(
              "Températures réellement échantillonnées pendant cet essai, en degrés Celsius",
              "Temperatures sampled during this test, in degrees Celsius",
            )}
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
              {tr("Début", "Start")}
            </text>
            <text x="750" y="223" textAnchor="end">
              {num(duration)} s
            </text>
          </svg>
        </figure>
      ) : (
        <p>
          {tr(
            "Aucune courbe thermique : aucun capteur exploitable n’a été enregistré pendant cet essai.",
            "No temperature chart available. No usable sensor readings were recorded during this test.",
          )}
        </p>
      )}
      <details>
        <summary>
          {tr("Exercices et réponses vérifiées", "Tasks and verified answers")}
        </summary>
        {record.cases?.map((row) => (
          <div className="benchmark-case" key={row.case}>
            <strong>
              {LABELS[row.category] || row.case}
              {row.raw_prompt_tokens
                ? " · " +
                  row.raw_prompt_tokens +
                  tr(" tokens de texte", " output tokens")
                : ""}{" "}
              ·{" "}
              {row.correct === null
                ? tr("Non noté", "Not scored")
                : row.correct
                  ? tr("Réussi", "Passed")
                  : tr("Non réussi", "Failed")}
            </strong>
            {row.prompt && <p>{row.prompt}</p>}
            <pre>{row.answer || tr("Réponse vide", "Empty response")}</pre>
            {row.numeric_result === true && !row.correct && (
              <p>
                {tr(
                  "Valeur numérique attendue trouvée. La réponse ne respecte pas le format demandé.",
                  "The expected number was found, but the answer did not follow the requested format.",
                )}
              </p>
            )}
            {row.expected != null && (
              <p>
                {tr("Attendu :", "Expected")}{" "}
                {row.expected === "python_square"
                  ? tr(
                      "Une fonction carre(x) qui renvoie x × x",
                      "A function named carre(x) that returns x × x",
                    )
                  : row.expected === "notice_rubric"
                    ? tr(
                        "Avis de 12 à 35 mots, fermeture et réouverture aux jours indiqués.",
                        "A 12–35 word notice with the specified closing and reopening days.",
                      )
                    : Array.isArray(row.expected)
                      ? row.expected.join(tr(" ou ", " or "))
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
        {tr(
          "Les tests imposent un format exact. Un échec peut venir du format plutôt que du raisonnement. Le code est analysé statiquement et n’est jamais exécuté. Ce petit échantillon ne constitue pas un classement général des modèles.",
          "Tests expect an exact format. A formatting error can cause an otherwise correct answer to fail. Code is inspected statically and never executed. This small sample does not rank overall model performance.",
        )}
      </p>
    </section>
  );
}
