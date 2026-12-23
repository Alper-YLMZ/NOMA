import { useState } from "react";
import { api } from "../lib/api";
import { BenchmarkResult } from "./BenchmarkResult.jsx";
const number = (value, digits = 1) =>
  value == null
    ? "Non mesuré"
    : value.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const gb = (value) =>
  value == null ? "Non mesurée" : `${number(value / 1024 ** 3)} Go`;

export function ResourceReadings({ status }) {
  const r = status.resources;
  if (!r) return null;
  return (
    <div className="resource-readings">
      <span>CPU {number(r.cpu_percent, 0)} %</span>
      <span>RAM {number(r.memory_percent, 0)} %</span>
      <span>
        CPU :{" "}
        {r.cpu_c == null ? "capteur indisponible" : `${number(r.cpu_c)} °C`}
      </span>
      <span>
        GPU :{" "}
        {r.gpu_c == null ? "capteur indisponible" : `${number(r.gpu_c)} °C`}
      </span>
      {r.gpu_hotspot_c != null && (
        <span>Point chaud GPU {number(r.gpu_hotspot_c)} °C</span>
      )}
      <small>
        {[r.cpu_source, r.gpu_source].filter(Boolean).join(" · ") ||
          "Aucune température accessible. Aucun pilote de surveillance n’est installé automatiquement."}{" "}
        · {r.on_battery ? "Sur batterie" : "Sur secteur / sans batterie"}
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
          <h3>Ressources et températures</h3>
          <label className="workbench-field">
            Utilisation de l’ordinateur
            <select
              value={status.resource_mode || "balanced"}
              disabled={disabled}
              onChange={(event) =>
                act(() => api("resource-mode", { mode: event.target.value }))
              }
            >
              <option value="assistant">
                Assistant · réserver des ressources
              </option>
              <option value="balanced">Équilibré · usage quotidien</option>
              <option value="power">Puissance maximale · sur secteur</option>
            </select>
          </label>
          <ResourceReadings status={status} />
          <p>
            Les capteurs accessibles sont relus régulièrement. Une température
            inconnue reste inconnue : NOMA continue avec ses garde-fous de
            mémoire disponible et sa surveillance des ressources.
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
              Seuil de pause CPU (°C)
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
              Seuil de pause GPU (°C)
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
              {savingLimits ? "Enregistrement…" : "Enregistrer les seuils"}
            </button>
          </form>
          <p role="status" className="thermal-status">
            Seuils actifs · CPU {r.cpu_limit} °C, GPU {r.gpu_limit} °C.
            {(Number(cpu) !== r.cpu_limit || Number(gpu) !== r.gpu_limit) &&
              " Modifications en attente d’enregistrement."}
          </p>
          <small>
            Limites conservatrices de NOMA, pas les limites constructeur. Une
            valeur indisponible ne prouve pas un refroidissement. La nouvelle
            limite s’applique aussi pendant une pause, dès la prochaine mesure
            valide. Une pause conserve la RAM et la VRAM. La chaleur réduit
            d’abord la cadence, puis met le calcul en attente si nécessaire. La
            reprise est automatique, sans délai maximal de refroidissement. Une
            pression mémoire critique peut encore arrêter la réponse.
          </small>
          <details>
            <summary>Moteurs d’inférence</summary>
            <ul className="backend-list">
              {(status.backends || []).map((b) => (
                <li key={b.id}>
                  <strong>{b.name}</strong>
                  <span>{b.status}</span>
                </li>
              ))}
            </ul>
            <p>
              Le calibrage compare les moteurs disponibles. ROCm et SYCL restent
              expérimentaux et nécessitent un runtime préparé. Aucun pilote ni
              toolkit système n’est installé. Metal, MLX et NPU ne sont pas
              encore intégrés à cette version Windows.
            </p>
          </details>
        </>
      )}
      {section !== "thermal" && (
        <details open={section === "benchmarks"}>
          <summary>Mesures locales et comparaison</summary>
          <p>
            Le protocole rapide chronomètre la réponse et vérifie deux consignes
            courtes et trois résultats numériques. L’essai approfondi ajoute
            notamment des exercices de mécanique à plusieurs étapes et une
            vérification statique de code Python. Comparez les modèles avec le
            même moteur et le même protocole.
          </p>
          {status.profile && (
            <div className="compare-models">
              <label>
                Premier modèle
                <select
                  value={first}
                  disabled={disabled}
                  onChange={(e) => {
                    setFirst(e.target.value);
                    if (e.target.value === second) setSecond("");
                  }}
                >
                  <option value="">Choisir</option>
                  {options.map((m) => (
                    <option value={m.id} key={m.id}>
                      {m.name}
                      {m.installed
                        ? ""
                        : ` · ${(m.size / 1024 ** 3).toFixed(1)} Go à télécharger`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Second modèle (facultatif)
                <select
                  value={second}
                  disabled={disabled}
                  onChange={(e) => setSecond(e.target.value)}
                >
                  <option value="">Un seul modèle</option>
                  {options
                    .filter((m) => m.id !== first)
                    .map((m) => (
                      <option value={m.id} key={m.id}>
                        {m.name}
                        {m.installed
                          ? ""
                          : ` · ${(m.size / 1024 ** 3).toFixed(1)} Go à télécharger`}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Profondeur de l’essai
                <select
                  value={depth}
                  disabled={disabled}
                  onChange={(e) => setDepth(e.target.value)}
                >
                  <option value="quick">
                    Rapide · {status.benchmark_cases?.quick ?? 6} demandes
                  </option>
                  <option value="extended">
                    Approfondi · {status.benchmark_cases?.extended ?? 28}{" "}
                    demandes par modèle
                  </option>
                  <option value="window">
                    Contexte · 3 longueurs de texte
                  </option>
                </select>
              </label>
              <label>
                Moteur à tester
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
                Réutiliser les essais identiques de moins de 7 jours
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
                Lancer l’essai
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
                Interrompre
              </button>
            </div>
          )}
          {!status.job.active && status.job.phase === "error" && (
            <p role="alert">{status.job.message}</p>
          )}
          {records.length > 0 && (
            <label className="benchmark-filter">
              Afficher
              <select
                value={resultsDepth}
                onChange={(e) => {
                  setResultsDepth(e.target.value);
                  setShown(12);
                  setSelected(null);
                }}
              >
                <option value="all">Tous les essais</option>
                <option value="quick">Essais rapides</option>
                <option value="extended">Essais approfondis</option>
                <option value="reasoning">Problèmes de raisonnement</option>
                <option value="window">Fenêtre de contexte</option>
              </select>
            </label>
          )}
          <div className="benchmark-table">
            <table>
              <caption>Derniers essais de cet ordinateur</caption>
              <thead>
                <tr>
                  <th>Modèle / moteur</th>
                  <th>Débit</th>
                  <th>Premier token</th>
                  <th>Chargement</th>
                  <th>RAM résidente max.</th>
                  <th>Exactitude</th>
                  <th>Mécanique</th>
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
                            reasoning: "Raisonnement",
                            extended: "Approfondi",
                            window: "Contexte",
                            quick: "Rapide",
                          }[row.depth || "quick"]
                        }{" "}
                        · {new Date(row.at * 1000).toLocaleString("fr-FR")}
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
              Afficher les essais suivants ({visibleRecords.length - shown})
            </button>
          )}
          {selected && <BenchmarkResult id={selected} />}
          {!visibleRecords.length && (
            <p>Aucun résultat pour ce type d’essai.</p>
          )}
          {visibleRecords[0] && (
            <p>
              Dernier essai affiché : {number(visibleRecords[0].seconds)} s de
              génération au total · VRAM du modèle :{" "}
              {gb(visibleRecords[0].resources?.gpu_process_memory_peak_bytes)} ·
              énergie GPU estimée :{" "}
              {number(visibleRecords[0].resources?.gpu_energy_j)}{" "}
              {visibleRecords[0].resources?.gpu_energy_j == null ? "" : "J"}.
              Les mesures GPU couvrent aussi les autres applications ; l’énergie
              totale du PC n’est pas mesurée.
            </p>
          )}
          <button
            className="secondary"
            disabled={exporting || !records.length}
            onClick={() => act(download)}
          >
            Exporter les mesures en JSON
          </button>
          <p className="safety-note">
            L’export contient les modèles, résultats et caractéristiques
            CPU/GPU/RAM, sans discussions, profil personnel, chemin local ni clé
            API. Rien n’est envoyé. Relisez le fichier avant de le partager
            volontairement. La base communautaire reste un projet futur.
          </p>
        </details>
      )}
    </section>
  );
}
