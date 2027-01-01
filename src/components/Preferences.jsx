import { tr } from "../lib/i18n.js";
import { useState } from "react";
import { api } from "../lib/api";
import { preferredTheme } from "../lib/theme.js";
import { ThemeGallery } from "./ThemeGallery.jsx";

export function Preferences({ status, act, onComplete, onThemeChange }) {
  const [theme, setTheme] = useState(() => preferredTheme(status.preferences));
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
        {tr(
          "Un espace à votre goût. Ces choix restent sur cet ordinateur ; toutes les informations personnelles sont facultatives.",
          "Make it yours. Your choices stay on this computer. All personal details are optional.",
        )}
      </p>
      <ThemeGallery value={theme} onChange={choose} />
      <label className="field-label" htmlFor="profile-name">
        {tr("Comment vous appeler ?", "What should we call you?")}
      </label>
      <input
        id="profile-name"
        className="api-input"
        maxLength={60}
        placeholder={tr(
          "Un prénom ou un surnom, si vous le souhaitez",
          "Your first name or nickname, if you like",
        )}
        value={profile.name || ""}
        onChange={(event) => field("name", event.target.value)}
      />
      <label className="field-label" htmlFor="profile-age">
        {tr("Âge · facultatif", "Age · optional")}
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
        {tr(
          "Ce qui vous serait utile · facultatif",
          "How can NOMA help you? · optional",
        )}
      </label>
      <textarea
        id="profile-context"
        className="api-input"
        rows={3}
        maxLength={400}
        placeholder={tr(
          "Par exemple : je débute en programmation, j’aime les explications concrètes.",
          "For example, I’m new to programming and I like practical examples.",
        )}
        value={profile.context || ""}
        onChange={(event) => field("context", event.target.value)}
      />
      <p className="safety-note">
        {tr(
          "Ce profil sera communiqué aux modèles locaux pour adapter leurs réponses. Effacez les champs puis enregistrez pour retirer ces informations.",
          "Local models use this profile to tailor their answers. To remove the information, clear the fields and save.",
        )}
      </p>
      <div className="dialog-actions">
        <button className="primary" type="submit">
          {status.preferences?.onboarded
            ? tr("Enregistrer", "Save")
            : tr("Continuer vers le benchmark", "Continue to benchmark")}
        </button>
      </div>
    </form>
  );
}
