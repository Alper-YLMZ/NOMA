import { useState } from "react";
import { api } from "../lib/api";
import { THEMES } from "../lib/theme.js";

export function Preferences({ status, act, onComplete, onThemeChange }) {
  const [theme, setTheme] = useState(status.preferences?.theme || "natural");
  const [profile, setProfile] = useState(status.user_profile || {});
  function field(key, value) {
    setProfile({ ...profile, [key]: value });
  }
  function choose(value) {
    setTheme(value);
    onThemeChange(value);
  }
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        act(async () => {
          await api("preferences", { preferences: { theme }, profile });
          onComplete(theme);
        });
      }}
    >
      <p className="dialog-intro">
        Un espace à votre goût. Ces choix restent sur cet ordinateur ; toutes
        les informations personnelles sont facultatives.
      </p>
      <label className="field-label">Ambiance</label>
      <select
        className="api-input"
        value={theme}
        onChange={(event) => choose(event.target.value)}
      >
        {THEMES.map(([value, label]) => (
          <option value={value} key={value}>
            {label}
          </option>
        ))}
      </select>
      <label className="field-label" htmlFor="profile-name">
        Comment vous appeler ?
      </label>
      <input
        id="profile-name"
        className="api-input"
        maxLength={60}
        placeholder="Un prénom ou un surnom, si vous le souhaitez"
        value={profile.name || ""}
        onChange={(event) => field("name", event.target.value)}
      />
      <label className="field-label" htmlFor="profile-age">
        Âge · facultatif
      </label>
      <input
        id="profile-age"
        className="api-input port-input"
        type="number"
        min="1"
        max="120"
        value={profile.age || ""}
        onChange={(event) => field("age", event.target.value)}
      />
      <label className="field-label" htmlFor="profile-context">
        Ce qui vous serait utile · facultatif
      </label>
      <textarea
        id="profile-context"
        className="api-input"
        rows={3}
        maxLength={400}
        placeholder="Par exemple : je débute en programmation, j’aime les explications concrètes."
        value={profile.context || ""}
        onChange={(event) => field("context", event.target.value)}
      />
      <p className="safety-note">
        Ce profil sera communiqué aux modèles locaux pour adapter leurs
        réponses. Effacez les champs puis enregistrez pour retirer ces
        informations.
      </p>
      <div className="dialog-actions">
        <button className="primary" type="submit">
          {status.preferences?.onboarded
            ? "Enregistrer"
            : "Continuer vers le benchmark"}
        </button>
      </div>
    </form>
  );
}
