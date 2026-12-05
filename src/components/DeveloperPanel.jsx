import { useState } from "react";
import { Copy, Eye, EyeSlash, ArrowsClockwise } from "@phosphor-icons/react";

export function DeveloperPanel({ status, act }) {
  const [port, setPort] = useState(status.developer?.port || 8787);
  const [reveal, setReveal] = useState(false);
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
            ? "API active sur le réseau local"
            : "API désactivée"}
        </strong>
      </div>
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
        L’activation ouvre une écoute sur les interfaces réseau de cet
        ordinateur. Utilisez un réseau de confiance et gardez la clé privée. La
        V1 utilise HTTP, sans chiffrement TLS. Aucune règle de pare-feu n’est
        ajoutée automatiquement.
      </p>
      <button
        className={developer.enabled ? "secondary" : "primary"}
        onClick={() =>
          act(() => configure({ enabled: !developer.enabled, port }))
        }
      >
        {developer.enabled ? "Désactiver l’API" : "Activer sur le réseau local"}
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
          value={developer.key}
        />
        <button
          className="icon-button"
          aria-label={reveal ? "Masquer la clé" : "Afficher la clé"}
          onClick={() => setReveal(!reveal)}
        >
          {reveal ? <EyeSlash size={20} /> : <Eye size={20} />}
        </button>
        <button
          className="icon-button"
          aria-label="Copier la clé API"
          onClick={() =>
            act(async () => {
              await navigator.clipboard.writeText(developer.key);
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
        onClick={() => act(() => configure({ rotate: true }))}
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
