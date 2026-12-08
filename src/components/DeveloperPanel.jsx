import { useState } from "react";
import { api } from "../lib/api.js";
import { Copy, Eye, EyeSlash, ArrowsClockwise } from "@phosphor-icons/react";

export function DeveloperPanel({ status, act }) {
  const [port, setPort] = useState(status.developer?.port || 8787);
  const [scope, setScope] = useState(status.developer?.scope || "loopback");
  const [reveal, setReveal] = useState(false);
  const [key, setKey] = useState("");
  const [copied, setCopied] = useState(false);
  const developer = status.developer;
  if (!developer)
    return <p>Cette fonction sera disponible après le redémarrage de NOMA.</p>;
  async function configure(body) {
    const response = await fetch("/api/developer", {
      method: "POST",
      headers: { "X-Noma-Client": "1", "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
  }
  return (
    <>
      <p className="dialog-intro">
        Branchez vos outils sur le moteur local de NOMA. L’API utilise les
        profils déjà préparés, sans télécharger de modèle supplémentaire.
      </p>
      <div className="api-state">
        <span
          className={developer.enabled ? "status-dot online" : "status-dot"}
        />
        <strong>
          {developer.enabled
            ? developer.scope === "lan"
              ? "API active sur le réseau local"
              : "API active sur cet ordinateur"
            : "API désactivée"}
        </strong>
      </div>
      <label className="field-label" htmlFor="api-scope">
        Accès autorisé
      </label>
      <select
        id="api-scope"
        disabled={developer.enabled}
        value={scope}
        onChange={(e) => setScope(e.target.value)}
      >
        <option value="loopback">Cet ordinateur</option>
        <option value="lan">Réseau local</option>
      </select>
      <label className="field-label" htmlFor="api-port">
        Port d’écoute
      </label>
      <input
        id="api-port"
        className="api-input port-input"
        type="number"
        min="1024"
        max="65535"
        value={port}
        disabled={developer.enabled}
        onChange={(event) => setPort(Number(event.target.value))}
      />
      <p className="safety-note">
        {scope === "lan"
          ? "Les autres appareils du réseau pourront utiliser NOMA avec votre clé. Utilisez un réseau de confiance. Les requêtes HTTP circulent en clair."
          : "Seuls les programmes de cet ordinateur peuvent joindre cette adresse. La clé reste nécessaire pour chaque requête."}
      </p>
      <button
        className={developer.enabled ? "secondary" : "primary"}
        onClick={() =>
          act(() => configure({ enabled: !developer.enabled, port, scope }))
        }
      >
        {developer.enabled ? "Désactiver l’API" : "Activer l’API"}
      </button>
      {developer.error && <p className="error">{developer.error}</p>}
      <div className="settings-section api-details">
        <h3>Adresse compatible OpenAI</h3>
        {developer.urls.map((url) => (
          <code className="api-url" key={url}>
            {url}
          </code>
        ))}
        <p>
          Modèle : <code>noma</code>. Pour imposer un niveau d’effort :{" "}
          <code>noma-instant</code>, <code>noma-comfort</code>,{" "}
          <code>noma-reflect</code> ou <code>noma-deep</code>.
        </p>
      </div>
      <label className="field-label" htmlFor="api-key">
        Clé API
      </label>
      <div className="key-row">
        <input
          id="api-key"
          aria-label="Clé API"
          className="api-input"
          type={reveal ? "text" : "password"}
          readOnly
          value={reveal ? key : "••••••••••••"}
        />
        <button
          className="icon-button"
          aria-label={reveal ? "Masquer la clé" : "Afficher la clé"}
          onClick={() =>
            act(async () => {
              setKey(
                reveal ? "" : (await api("developer", { reveal: true })).key,
              );
              setReveal(!reveal);
            })
          }
        >
          {reveal ? <EyeSlash size={20} /> : <Eye size={20} />}
        </button>
        <button
          className="icon-button"
          aria-label="Copier la clé API"
          onClick={() =>
            act(async () => {
              await navigator.clipboard.writeText(
                (await api("developer", { reveal: true })).key,
              );
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            })
          }
        >
          <Copy size={20} />
        </button>
      </div>
      {copied && <small className="copy-feedback">Clé copiée.</small>}
      <button
        className="text-button"
        onClick={() =>
          act(async () => {
            await configure({ rotate: true });
            setKey("");
            setReveal(false);
          })
        }
      >
        <ArrowsClockwise size={16} />
        Renouveler la clé et révoquer l’ancienne
      </button>
      <p className="safety-note">
        Une génération à la fois, partagée avec l’interface. Les clients API ne
        peuvent ni lire vos discussions, ni installer de modèle, ni parcourir
        les fichiers. Leurs échanges ne sont pas ajoutés à votre historique.
      </p>
    </>
  );
}
