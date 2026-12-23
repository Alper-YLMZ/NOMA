import { useEffect, useState } from "react";
import { api } from "../lib/api.js";

const METRICS = [
  ["cpu_percent", "Utilisation CPU", "%", 100],
  ["memory_percent", "Mémoire système", "%", 100],
  ["cpu_c", "Température CPU", "°C", 110],
  ["gpu_c", "Température GPU", "°C", 110],
  ["gpu_hotspot_c", "Point chaud GPU", "°C", 120],
  ["gpu_power_w", "Puissance GPU", "W", null],
];
const number = (value) =>
  value == null
    ? "Indisponible"
    : value.toLocaleString("fr-FR", { maximumFractionDigits: 1 });
const gb = (value) =>
  value == null
    ? "Indisponible"
    : value < 1024 ** 3
      ? `${number(value / 1024 ** 2)} Mo`
      : `${number(value / 1024 ** 3)} Go`;

export function ResourceMonitorView({ status }) {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState(300);
  const [metric, setMetric] = useState("cpu_percent");
  const [hover, setHover] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false,
      timer;
    async function update() {
      if (!document.hidden) {
        try {
          const result = await api(
            `resources?seconds=${period}&metric=${encodeURIComponent(metric)}`,
          );
          if (!disposed) {
            setData(result);
            setError("");
          }
        } catch (e) {
          if (!disposed) setError(e.message);
        }
      }
      if (!disposed) timer = setTimeout(update, 1500);
    }
    update();
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [period, metric]);
  const state = data?.state || status.resources || {};
  const rows = data?.history || [];
  const metrics = [
    ...METRICS,
    ...(state.sensors || [])
      .filter((s) => s.component)
      .map((s) => [s.id, s.label, "°C", 120]),
  ];
  const [, label, unit, fixedMax] = metrics.find((m) => m[0] === metric) || [
    metric,
    "Capteur devenu indisponible",
    "°C",
    120,
  ];
  const statistics = data?.statistics?.[metric];
  const values = rows.map((r) => r[metric]).filter((v) => Number.isFinite(v));
  const maxY = fixedMax || Math.max(10, ...values) * 1.15;
  const start = rows[0]?.at || 0,
    span = Math.max(1, (rows.at(-1)?.at || 0) - start);
  const x = (row) => 50 + ((row.at - start) / span) * 700;
  const y = (value) => 200 - (Math.min(maxY, value) / maxY) * 170;
  let path = "",
    connected = false;
  for (const row of rows) {
    if (!Number.isFinite(row[metric])) {
      connected = false;
      continue;
    }
    path += `${connected ? "L" : "M"}${x(row).toFixed(1)},${y(row[metric]).toFixed(1)} `;
    connected = true;
  }
  const selected = rows[Math.min(hover ?? rows.length - 1, rows.length - 1)];
  return (
    <section className="settings-section resource-monitor">
      <div className="monitor-heading">
        <div>
          <h3>Ce qui se passe sur votre ordinateur</h3>
          <p>Mesures locales · historique en mémoire limité à une heure.</p>
        </div>
        <span className="live-badge">
          <i /> En direct
        </span>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="monitor-metrics">
        {METRICS.slice(0, 4).map(([id, title, suffix]) => (
          <button
            key={id}
            aria-pressed={metric === id}
            onClick={() => {
              setMetric(id);
              setHover(null);
            }}
          >
            <span>{title}</span>
            <strong>
              {number(state[id])}
              {state[id] != null && <small> {suffix}</small>}
            </strong>
          </button>
        ))}
      </div>
      <div className="chart-controls">
        <label>
          Mesure
          <select
            value={metric}
            onChange={(e) => {
              setMetric(e.target.value);
              setHover(null);
            }}
          >
            {metrics.map(([id, title]) => (
              <option value={id} key={id}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Période
          <select
            value={period}
            onChange={(e) => {
              setPeriod(Number(e.target.value));
              setHover(null);
            }}
          >
            <option value={60}>1 minute</option>
            <option value={300}>5 minutes</option>
            <option value={900}>15 minutes</option>
            <option value={3600}>1 heure</option>
          </select>
        </label>
      </div>
      <figure className="resource-chart">
        <figcaption>
          {label}{" "}
          <span>
            {selected
              ? new Date(selected.at * 1000).toLocaleTimeString("fr-FR")
              : "En attente"}{" "}
            · {number(selected?.[metric])} {selected?.[metric] != null && unit}
          </span>
        </figcaption>
        <svg
          viewBox="0 0 780 230"
          role="img"
          aria-label={`${label} : ${values.length} mesures disponibles. Les interruptions de la courbe indiquent des valeurs indisponibles.`}
          onMouseMove={(e) => {
            const bounds = e.currentTarget.getBoundingClientRect();
            const ratio = Math.max(
              0,
              Math.min(
                1,
                (((e.clientX - bounds.left) / bounds.width) * 780 - 50) / 700,
              ),
            );
            const target = start + ratio * span;
            let index = 0;
            for (let i = 1; i < rows.length; i++)
              if (
                Math.abs(rows[i].at - target) <
                Math.abs(rows[index].at - target)
              )
                index = i;
            setHover(index);
          }}
          onMouseLeave={() => setHover(null)}
        >
          {[0, 0.5, 1].map((f) => (
            <g key={f}>
              <line
                x1="50"
                x2="750"
                y1={y(f * maxY)}
                y2={y(f * maxY)}
                className="chart-grid"
              />
              <text x="40" y={y(f * maxY) + 4} textAnchor="end">
                {Math.round(f * maxY)}
              </text>
            </g>
          ))}
          <path d={path} fill="none" className="chart-line" />
          {selected && Number.isFinite(selected[metric]) && (
            <>
              <line
                x1={x(selected)}
                x2={x(selected)}
                y1="30"
                y2="200"
                className="chart-cursor"
              />
              <circle
                cx={x(selected)}
                cy={y(selected[metric])}
                r="4"
                className="chart-point"
              />
            </>
          )}
          <text x="50" y="223">
            {rows.length
              ? new Date(start * 1000).toLocaleTimeString("fr-FR")
              : ""}
          </text>
          <text x="750" y="223" textAnchor="end">
            Maintenant
          </text>
        </svg>
        {!values.length && (
          <p className="chart-empty">
            Aucune mesure accessible pour ce capteur. Aucune valeur n’est
            inventée.
          </p>
        )}
        {!!rows.length && (
          <input
            type="range"
            min="0"
            max={rows.length - 1}
            value={Math.min(hover ?? rows.length - 1, rows.length - 1)}
            onChange={(e) => setHover(Number(e.target.value))}
            aria-label="Parcourir les mesures du graphique au clavier"
          />
        )}
        <div className="chart-statistics">
          <span>
            Min.{" "}
            <strong>
              {values.length
                ? number(statistics?.min ?? Math.min(...values))
                : "—"}
            </strong>
          </span>
          <span>
            Moy.{" "}
            <strong>
              {values.length
                ? number(
                    statistics?.average ??
                      values.reduce((a, b) => a + b, 0) / values.length,
                  )
                : "—"}
            </strong>
          </span>
          <span>
            Max.{" "}
            <strong>
              {values.length
                ? number(statistics?.max ?? Math.max(...values))
                : "—"}
            </strong>
          </span>
          <span>
            {statistics?.count ?? values.length} mesures · {unit}
          </span>
        </div>
      </figure>
      {statistics?.peak_at && (
        <p className="safety-note">
          Pic mesuré à{" "}
          {new Date(statistics.peak_at * 1000).toLocaleTimeString("fr-FR")}.
          {data?.stride > 1 &&
            " La courbe est réduite aux pics par intervalle ; les statistiques utilisent toutes les mesures disponibles."}
        </p>
      )}
      <h3>Mémoire et alimentation</h3>
      <dl className="settings-facts">
        <div>
          <dt>RAM disponible / totale</dt>
          <dd>
            {gb(state.available_bytes)} / {gb(state.total_bytes)}
          </dd>
        </div>
        <div>
          <dt>Service NOMA · RAM résidente</dt>
          <dd>{gb(state.application_rss_bytes)}</dd>
        </div>
        <div>
          <dt>Moteur d’inférence · RAM résidente</dt>
          <dd>{gb(state.engine_rss_bytes)}</dd>
        </div>
        <div>
          <dt>Alimentation</dt>
          <dd>
            {state.on_battery ? "Batterie" : "Secteur / sans batterie"}
            {state.battery_percent != null &&
              ` · ${number(state.battery_percent)} %`}
          </dd>
        </div>
        <div>
          <dt>Moteur chargé</dt>
          <dd>
            {status.active_model
              ? `${status.active_model.name} · ${status.active_model.backend.toUpperCase()}`
              : "Aucun"}
          </dd>
        </div>
      </dl>
      <details>
        <summary>Charge des processeurs logiques</summary>
        <div className="core-loads">
          {state.cpu_cores_percent?.map((value, i) => (
            <label key={i}>
              CPU {i}
              <meter min="0" max="100" value={value} />
              {number(value)} %
            </label>
          ))}
        </div>
      </details>
      <details>
        <summary>Sources et validité des capteurs</summary>
        {Object.entries(state.probe_status || {}).map(([name, value]) => (
          <p key={name}>
            {name} · {value}
          </p>
        ))}
        <div className="benchmark-table">
          <table>
            <thead>
              <tr>
                <th>Mesure</th>
                <th>Valeur</th>
                <th>Source</th>
                <th>Âge / état</th>
              </tr>
            </thead>
            <tbody>
              {state.sensors?.map((s) => (
                <tr key={s.id}>
                  <td>{s.label}</td>
                  <td>
                    {s.unit === "bytes"
                      ? gb(s.value)
                      : `${number(s.value)} ${s.value != null ? s.unit : ""}`}
                  </td>
                  <td>{s.source || "Aucune"}</td>
                  <td>
                    {s.validity === "valid"
                      ? `${number(s.age_seconds)} s`
                      : s.validity === "stale"
                        ? "Périmé"
                        : "Indisponible"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Les températures GPU peuvent être agrégées entre périphériques. La
          puissance, lorsqu’elle est accessible, concerne le périphérique
          entier. L’absence de capteur après une surchauffe ne déclenche pas une
          reprise.
        </p>
      </details>
      <details>
        <summary>Événements de régulation</summary>
        {data?.events?.length ? (
          <ul className="resource-events">
            {data.events
              .slice()
              .reverse()
              .map((event, i) => (
                <li key={i}>
                  <time>
                    {new Date(event.at * 1000).toLocaleTimeString("fr-FR")}
                  </time>{" "}
                  {event.message}
                  {event.duty_cycle != null &&
                    ` · ${Math.round(event.duty_cycle * 100)} %`}
                </li>
              ))}
          </ul>
        ) : (
          <p>Aucun changement de cadence enregistré sur cette période.</p>
        )}
      </details>
      <p className="safety-note">
        La surveillance ne remplace pas les protections du matériel. Aucun
        pilote n’est installé automatiquement. Le service mesure la RAM et les
        charges même lorsque les températures ne sont pas accessibles. La
        mémoire de la fenêtre Edge n’est pas incluse dans celle du service.
      </p>
    </section>
  );
}
