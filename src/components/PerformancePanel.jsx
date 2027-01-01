import { tr, locale } from "../lib/i18n.js";
import { useState } from "react";
import { api } from "../lib/api";
import { BenchmarkResult } from "./BenchmarkResult.jsx";
const number = (value, digits = 1) =>
  value == null
    ? tr("Non mesuré", "Not measured")
    : value.toLocaleString(locale(), { maximumFractionDigits: digits });
const gb = (value) =>
  value == null
    ? tr("Non mesurée", "Not measured")
    : `${number(value / 1024 ** 3)} ${tr("Go", "GB")}`;

export function ResourceReadings({ status }) {
  const r = status.resources;
  if (!r) return null;
  return (
    <div className="resource-readings">
      <span>CPU {number(r.cpu_percent, 0)} %</span>
      <span>RAM {number(r.memory_percent, 0)} %</span>
      <span>
        {tr("CPU :", "CPU")}{" "}
        {r.cpu_c == null
          ? tr("capteur indisponible", "sensor unavailable")
          : `${number(r.cpu_c)} °C`}
      </span>
      <span>
        {tr("GPU :", "GPU")}{" "}
        {r.gpu_c == null
          ? tr("capteur indisponible", "sensor unavailable")
          : `${number(r.gpu_c)} °C`}
      </span>
      {r.gpu_hotspot_c != null && (
        <span>
          {tr("Point chaud GPU ", "GPU hot spot ")}
          {number(r.gpu_hotspot_c)} °C
        </span>
      )}
      <small>
        {[r.cpu_source, r.gpu_source].filter(Boolean).join(" · ") ||
          tr(
            "Aucune température accessible. Aucun pilote de surveillance n’est installé automatiquement.",
            "No temperature readings available. No monitoring drivers are installed automatically.",
          )}{" "}
        ·{" "}
        {r.on_battery
          ? tr("Sur batterie", "On battery")
          : tr("Sur secteur / sans batterie", "Plugged in / no battery")}
      </small>
    </div>
  );
}

export function PerformancePanel({ status, act, busy, section = "all" }) {
  const r = status.resources || {};
  const [cpu, setCpu] = useState(r.cpu_limit || 85);
  const [gpu, setGpu] = useState(r.gpu_limit || 83);
  const [first, setFirst] = useState(status.profile?.model.id || "");
  const [second, setSecond] = useState(
    status.profile?.fast_model?.id !== first
      ? status.profile?.fast_model?.id || ""
      : "",
  );
  const [savingLimits, setSavingLimits] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [depth, setDepth] = useState("quick");
  const [backend, setBackend] = useState(status.profile?.backend || "cpu");
  const [useCache, setUseCache] = useState(true);
  const [selected, setSelected] = useState(null);
  const [shown, setShown] = useState(12);
  const [resultsDepth, setResultsDepth] = useState("all");
  const options = status.alternatives || [];
  const records = status.benchmarks || [];
  const visibleRecords = records.filter(
    (row) => resultsDepth === "all" || (row.depth || "quick") === resultsDepth,
  );
  const disabled = busy || status.job.active;
  async function download() {
    setExporting(true);
    try {
      const report = await api("benchmark-export");
      const url = URL.createObjectURL(
        new Blob([JSON.stringify(report, null, 2)], {
          type: "application/json",
        }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "noma-benchmarks.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } finally {
      setExporting(false);
    }
  }
  return (
    <section className="settings-section performance-panel">
      {section !== "benchmarks" && (
        <>
          <h3>
            {tr("Ressources et températures", "Resources and temperatures")}
          </h3>
          <label className="workbench-field">
            {tr("Utilisation de l’ordinateur", "Resource usage")}
            <select
              value={status.resource_mode || "balanced"}
              disabled={disabled}
              onChange={(event) =>
                act(() => api("resource-mode", { mode: event.target.value }))
              }
            >
              <option value="assistant">
                {tr(
                  "Assistant · réserver des ressources",
                  "Assistant · leave resources free",
                )}
              </option>
              <option value="balanced">
                {tr("Équilibré · usage quotidien", "Balanced · everyday use")}
              </option>
              <option value="power">
                {tr(
                  "Puissance maximale · sur secteur",
                  "Maximum power · plugged in",
                )}
              </option>
            </select>
          </label>
          <ResourceReadings status={status} />
          <p>
            {tr(
              "Les capteurs accessibles sont relus régulièrement. Une température inconnue reste inconnue : NOMA continue avec ses garde-fous de mémoire disponible et sa surveillance des ressources.",
              "NOMA polls available sensors regularly. When temperatures are unavailable, memory safeguards and resource monitoring remain active.",
            )}
          </p>
          <form
            className="thermal-form"
            onSubmit={async (e) => {
              e.preventDefault();
              if (savingLimits) return;
              setSavingLimits(true);
              try {
                await act(() =>
                  api("thermal-limits", { cpu: Number(cpu), gpu: Number(gpu) }),
                );
              } finally {
                setSavingLimits(false);
              }
            }}
          >
            <label>
              {tr("Seuil de pause CPU (°C)", "CPU pause threshold (°C)")}
              <input
                type="number"
                required
                disabled={savingLimits}
                min="50"
                max="85"
                value={cpu}
                onChange={(e) => setCpu(e.target.value)}
              />
            </label>
            <label>
              {tr("Seuil de pause GPU (°C)", "GPU pause threshold (°C)")}
              <input
                type="number"
                required
                disabled={savingLimits}
                min="50"
                max="83"
                value={gpu}
                onChange={(e) => setGpu(e.target.value)}
              />
            </label>
            <button className="secondary" disabled={savingLimits}>
              {savingLimits
                ? tr("Enregistrement…", "Saving…")
                : tr("Enregistrer les seuils", "Save thresholds")}
            </button>
          </form>
          <p role="status" className="thermal-status">
            {tr("Seuils actifs · CPU ", "Active thresholds · CPU ")}
            {r.cpu_limit} °C, GPU {r.gpu_limit} °C.
            {(Number(cpu) !== r.cpu_limit || Number(gpu) !== r.gpu_limit) &&
              tr(
                " Modifications en attente d’enregistrement.",
                " Unsaved changes.",
              )}
          </p>
          <small>
            {tr(
              "Limites conservatrices de NOMA, pas les limites constructeur. Une valeur indisponible ne prouve pas un refroidissement. La nouvelle limite s’applique aussi pendant une pause, dès la prochaine mesure valide. Une pause conserve la RAM et la VRAM. La chaleur réduit d’abord la cadence, puis met le calcul en attente si nécessaire. La reprise est automatique, sans délai maximal de refroidissement. Une pression mémoire critique peut encore arrêter la réponse.",
              "These are conservative NOMA thresholds, not manufacturer limits. A missing reading does not indicate cooling. New thresholds apply at the next valid reading, even while paused. A pause keeps RAM and VRAM allocated. NOMA slows down first, then pauses if necessary. It resumes automatically after cooling, with no time limit. Critically low memory can still stop the response.",
            )}
          </small>
          <details>
            <summary>{tr("Moteurs d’inférence", "Inference engines")}</summary>
            <ul className="backend-list">
              {(status.backends || []).map((b) => (
                <li key={b.id}>
                  <strong>{b.name}</strong>
                  <span>{b.status}</span>
                </li>
              ))}
            </ul>
            <p>
              {tr(
                "Le calibrage compare les moteurs disponibles. ROCm et SYCL restent expérimentaux et nécessitent un runtime préparé. Aucun pilote ni toolkit système n’est installé. Metal, MLX et NPU ne sont pas encore intégrés à cette version Windows.",
                "Calibration compares available engines. ROCm and SYCL are experimental and require a prepared runtime. NOMA installs no drivers or system toolkits. This Windows version does not yet support Metal, MLX or NPUs.",
              )}
            </p>
          </details>
        </>
      )}
      {section !== "thermal" && (
        <details open={section === "benchmarks"}>
          <summary>
            {tr(
              "Mesures locales et comparaison",
              "Local tests and comparisons",
            )}
          </summary>
          <p>
            {tr(
              "Le protocole rapide chronomètre la réponse et vérifie deux consignes courtes et trois résultats numériques. L’essai approfondi ajoute notamment des exercices de mécanique à plusieurs étapes et une vérification statique de code Python. Comparez les modèles avec le même moteur et le même protocole.",
              "The quick test times responses and checks two short instructions and three numerical answers. The extended test adds multi-step mechanics problems and static Python checks. Use the same engine and test for fair comparisons.",
            )}
          </p>
          {status.profile && (
            <div className="compare-models">
              <label>
                {tr("Premier modèle", "First model")}
                <select
                  value={first}
                  disabled={disabled}
                  onChange={(e) => {
                    setFirst(e.target.value);
                    if (e.target.value === second) setSecond("");
                  }}
                >
                  <option value="">{tr("Choisir", "Choose")}</option>
                  {options.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                      {m.installed
                        ? ""
                        : ` · ${number(m.size / 1024 ** 3)} ${tr("Go à télécharger", "GB to download")}`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Second modèle (facultatif)", "Second model (optional)")}
                <select
                  value={second}
                  disabled={disabled}
                  onChange={(e) => setSecond(e.target.value)}
                >
                  <option value="">
                    {tr("Un seul modèle", "One model only")}
                  </option>
                  {options
                    .filter((m) => m.id !== first)
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                        {m.installed
                          ? ""
                          : ` · ${number(m.size / 1024 ** 3)} ${tr("Go à télécharger", "GB to download")}`}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                {tr("Profondeur de l’essai", "Test depth")}
                <select
                  value={depth}
                  disabled={disabled}
                  onChange={(e) => setDepth(e.target.value)}
                >
                  <option value="quick">
                    {tr("Rapide · ", "Quick · ")}
                    {status.benchmark_cases?.quick ?? 6}
                    {tr(" demandes", " prompts")}
                  </option>
                  <option value="extended">
                    {tr("Approfondi · ", "Extended · ")}
                    {status.benchmark_cases?.extended ?? 28}{" "}
                    {tr("demandes par modèle", "prompts per model")}
                  </option>
                  <option value="window">
                    {tr(
                      "Contexte · 3 longueurs de texte",
                      "Context · 3 text lengths",
                    )}
                  </option>
                </select>
              </label>
              <label>
                {tr("Moteur à tester", "Engine to test")}
                <select
                  value={backend}
                  disabled={disabled}
                  onChange={(e) => setBackend(e.target.value)}
                >
                  {(status.backends || [])
                    .filter((b) => b.can_test)
                    .map((b) => (
                      <option value={b.id} key={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={useCache}
                  onChange={(e) => setUseCache(e.target.checked)}
                />
                {tr(
                  "Réutiliser les essais identiques de moins de 7 jours",
                  "Reuse identical tests from the last 7 days",
                )}
              </label>
              <button
                className="primary"
                disabled={disabled || !first || first === second}
                onClick={() =>
                  act(() =>
                    api("benchmark", {
                      models: [first, second].filter(Boolean),
                      depth,
                      backend,
                      use_cache: useCache,
                    }),
                  )
                }
              >
                {tr("Lancer l’essai", "Run test")}
              </button>
            </div>
          )}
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
          {!status.job.active && status.job.phase === "error" && (
            <p role="alert">{status.job.message}</p>
          )}
          {records.length > 0 && (
            <label className="benchmark-filter">
              {tr("Afficher", "Show")}
              <select
                value={resultsDepth}
                onChange={(e) => {
                  setResultsDepth(e.target.value);
                  setShown(12);
                  setSelected(null);
                }}
              >
                <option value="all">
                  {tr("Tous les essais", "All tests")}
                </option>
                <option value="quick">
                  {tr("Essais rapides", "Quick tests")}
                </option>
                <option value="extended">
                  {tr("Essais approfondis", "Extended tests")}
                </option>
                <option value="reasoning">
                  {tr("Problèmes de raisonnement", "Reasoning tasks")}
                </option>
                <option value="window">
                  {tr("Fenêtre de contexte", "Context window")}
                </option>
              </select>
            </label>
          )}
          <div className="benchmark-table">
            <table>
              <caption>
                {tr(
                  "Derniers essais de cet ordinateur",
                  "Recent tests on this computer",
                )}
              </caption>
              <thead>
                <tr>
                  <th>{tr("Modèle / moteur", "Model / engine")}</th>
                  <th>{tr("Débit", "Speed")}</th>
                  <th>{tr("Premier token", "First token")}</th>
                  <th>{tr("Chargement", "Load time")}</th>
                  <th>{tr("RAM résidente max.", "Peak resident RAM")}</th>
                  <th>{tr("Exactitude", "Accuracy")}</th>
                  <th>{tr("Mécanique", "Mechanics")}</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.slice(0, shown).map((row) => (
                  <tr key={row.id}>
                    <td>
                      <button
                        className="text-button benchmark-name"
                        onClick={() => setSelected(row.id)}
                      >
                        {row.model_name}
                      </button>
                      <small>
                        {row.backend.toUpperCase()} ·{" "}
                        {
                          {
                            reasoning: tr("Raisonnement", "Reasoning"),
                            extended: tr("Approfondi", "Deep"),
                            window: tr("Contexte", "Context"),
                            quick: tr("Rapide", "Quick"),
                          }[row.depth || "quick"]
                        }{" "}
                        · {new Date(row.at * 1000).toLocaleString(locale())}
                      </small>
                    </td>
                    <td>{number(row.tokens_per_second)} t/s</td>
                    <td>{number(row.first_token)} s</td>
                    <td>{number(row.load_seconds)} s</td>
                    <td>{gb(row.resources?.rss_peak_bytes)}</td>
                    <td>
                      {row.quality?.total
                        ? `${row.quality.passed}/${row.quality.total}`
                        : "—"}
                    </td>
                    <td>
                      {row.quality?.categories?.mechanics
                        ? `${row.quality.categories.mechanics.passed}/${row.quality.categories.mechanics.total}`
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visibleRecords.length > shown && (
            <button className="secondary" onClick={() => setShown(shown + 12)}>
              {tr("Afficher les essais suivants (", "Show more tests (")}
              {visibleRecords.length - shown})
            </button>
          )}
          {selected && <BenchmarkResult id={selected} />}
          {!visibleRecords.length && (
            <p>
              {tr(
                "Aucun résultat pour ce type d’essai.",
                "No results for this test type.",
              )}
            </p>
          )}
          {visibleRecords[0] && (
            <p>
              {tr("Dernier essai affiché : ", "Last test shown · ")}
              {number(visibleRecords[0].seconds)}
              {tr(
                " s de génération au total · VRAM du modèle :",
                " s total generation time · model VRAM",
              )}{" "}
              {gb(visibleRecords[0].resources?.gpu_process_memory_peak_bytes)}
              {tr(" · énergie GPU estimée :", " · estimated GPU energy")}{" "}
              {number(visibleRecords[0].resources?.gpu_energy_j)}{" "}
              {visibleRecords[0].resources?.gpu_energy_j == null ? "" : "J"}
              {tr(
                ". Les mesures GPU couvrent aussi les autres applications ; l’énergie totale du PC n’est pas mesurée.",
                ". GPU measurements include other apps. Total computer energy use is not measured.",
              )}
            </p>
          )}
          <button
            className="secondary"
            disabled={exporting || !records.length}
            onClick={() => act(download)}
          >
            {tr("Exporter les mesures en JSON", "Export measurements as JSON")}
          </button>
          <p className="safety-note">
            {tr(
              "L’export contient les modèles, résultats et caractéristiques CPU/GPU/RAM, sans discussions, profil personnel, chemin local ni clé API. Rien n’est envoyé. Relisez le fichier avant de le partager volontairement. La base communautaire reste un projet futur.",
              "The export includes models, results and CPU, GPU and RAM details. It excludes chats, personal profile data, local paths and API keys. Nothing is sent. Review the file before sharing it. A community database is planned for a future release.",
            )}
          </p>
        </details>
      )}
    </section>
  );
}
