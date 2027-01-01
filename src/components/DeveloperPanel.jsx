import { tr } from "../lib/i18n.js";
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
    return (
      <p>
        {tr(
          "Cette fonction sera disponible après le redémarrage de NOMA.",
          "This feature will be available after you restart NOMA.",
        )}
      </p>
    );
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
        {tr(
          "Branchez vos outils sur le moteur local de NOMA. L’API utilise les profils déjà préparés, sans télécharger de modèle supplémentaire.",
          "Connect your tools to NOMA’s local engine. The API uses the profiles you’ve already prepared. No additional models are downloaded.",
        )}
      </p>
      <div className="api-state">
        <span
          className={developer.enabled ? "status-dot online" : "status-dot"}
        />
        <strong>
          {developer.enabled
            ? developer.scope === "lan"
              ? tr(
                  "API active sur le réseau local",
                  "API running on the local network",
                )
              : tr(
                  "API active sur cet ordinateur",
                  "API running on this computer",
                )
            : tr("API désactivée", "API off")}
        </strong>
      </div>
      <label className="field-label" htmlFor="api-scope">
        {tr("Accès autorisé", "Allow access from")}
      </label>
      <select
        id="api-scope"
        disabled={developer.enabled}
        value={scope}
        onChange={(e) => setScope(e.target.value)}
      >
        <option value="loopback">
          {tr("Cet ordinateur", "This computer")}
        </option>
        <option value="lan">{tr("Réseau local", "Local network")}</option>
      </select>
      <label className="field-label" htmlFor="api-port">
        {tr("Port d’écoute", "Listening port")}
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
          ? tr(
              "Les autres appareils du réseau pourront utiliser NOMA avec votre clé. Utilisez un réseau de confiance. Les requêtes HTTP circulent en clair.",
              "Other devices on your network can use NOMA with your key. Use a trusted network. HTTP requests are unencrypted.",
            )
          : tr(
              "Seuls les programmes de cet ordinateur peuvent joindre cette adresse. La clé reste nécessaire pour chaque requête.",
              "Only programs on this computer can reach this address. Every request still requires a key.",
            )}
      </p>
      <button
        className={developer.enabled ? "secondary" : "primary"}
        onClick={() =>
          act(() => configure({ enabled: !developer.enabled, port, scope }))
        }
      >
        {developer.enabled
          ? tr("Désactiver l’API", "Disable API")
          : tr("Activer l’API", "Enable API")}
      </button>
      {developer.error && <p className="error">{developer.error}</p>}
      <div className="settings-section api-details">
        <h3>{tr("Adresse compatible OpenAI", "OpenAI-compatible endpoint")}</h3>
        {developer.urls.map((url) => (
          <code className="api-url" key={url}>
            {url}
          </code>
        ))}
        <p>
          {tr("Modèle : ", "Model · ")}
          <code>noma</code>
          {tr(
            ". Pour imposer un niveau d’effort :",
            ". To set a reasoning level, use",
          )}{" "}
          <code>noma-instant</code>, <code>noma-comfort</code>,{" "}
          <code>noma-reflect</code>
          {tr(" ou ", " or ")}
          <code>noma-deep</code>.
        </p>
      </div>
      <label className="field-label" htmlFor="api-key">
        {tr("Clé API", "API key")}
      </label>
      <div className="key-row">
        <input
          id="api-key"
          aria-label={tr("Clé API", "API key")}
          className="api-input"
          type={reveal ? "text" : "password"}
          readOnly
          value={reveal ? key : "••••••••••••"}
        />
        <button
          className="icon-button"
          aria-label={
            reveal
              ? tr("Masquer la clé", "Hide key")
              : tr("Afficher la clé", "Show key")
          }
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
          aria-label={tr("Copier la clé API", "Copy API key")}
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
      {copied && (
        <small className="copy-feedback">
          {tr("Clé copiée.", "Key copied.")}
        </small>
      )}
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
        {tr(
          "Renouveler la clé et révoquer l’ancienne",
          "Generate a new key and revoke the old one",
        )}
      </button>
      <p className="safety-note">
        {tr(
          "Une génération à la fois, partagée avec l’interface. Les clients API ne peuvent ni lire vos discussions, ni installer de modèle, ni parcourir les fichiers. Leurs échanges ne sont pas ajoutés à votre historique.",
          "NOMA processes one request at a time across the API and the app. API clients cannot read your chats, install models or browse your files. Their messages are never added to your chat history.",
        )}
      </p>
    </>
  );
}
