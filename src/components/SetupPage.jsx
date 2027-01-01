import { tr } from "../lib/i18n.js";
import { Check, LockSimple, ArrowLeft } from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark.jsx";
import { LanguagePicker } from "./LanguagePicker.jsx";

export function SetupPage({
  step,
  title,
  intro,
  children,
  onBack,
  error,
  languageControl,
}) {
  return (
    <main key={step} className="setup-page">
      <header className="setup-header">
        <div className="brand">
          <BrandMark />
          <span>NOMA</span>
        </div>
        <div className="setup-actions">
          {onBack ? (
            <button className="text-button" onClick={onBack}>
              <ArrowLeft size={17} />
              {tr("Retour à la discussion", "Back to chat")}
            </button>
          ) : (
            <span className="setup-local">
              <LockSimple size={16} />
              {tr("Votre espace reste local", "Your workspace stays local")}
            </span>
          )}
          <LanguagePicker {...languageControl} />
        </div>
      </header>
      <div className="setup-layout">
        <section className="setup-intro">
          <span className="eyebrow">
            {tr("FAISONS LES PRÉSENTATIONS", "GETTING STARTED")}
          </span>
          <h1>{title}</h1>
          <p>{intro}</p>
          <ol className="setup-steps">
            <li className={step === "preferences" ? "current" : "complete"}>
              <span>{step === "preferences" ? "1" : <Check size={17} />}</span>
              <div>
                <strong>{tr("Votre espace", "Your workspace")}</strong>
                <small>
                  {tr(
                    "Une ambiance, quelques préférences.",
                    "Choose a theme and set your preferences.",
                  )}
                </small>
              </div>
            </li>
            <li className={step === "benchmark" ? "current" : ""}>
              <span>2</span>
              <div>
                <strong>{tr("Votre ordinateur", "Your computer")}</strong>
                <small>
                  {tr(
                    "Le bon équilibre pour cette machine.",
                    "Find the right balance for this computer.",
                  )}
                </small>
              </div>
            </li>
          </ol>
          <p className="setup-footnote">
            {tr(
              "Aucun compte. Aucun choix de modèle à faire. NOMA prépare ce qui convient à votre ordinateur.",
              "No account needed. NOMA picks and prepares models for your computer.",
            )}
          </p>
        </section>
        <section
          className="setup-content"
          aria-label={
            step === "preferences"
              ? tr("Personnalisation", "Personalization")
              : tr("Benchmark de cet ordinateur", "Benchmark this computer")
          }
        >
          {error && (
            <div className="error" role="alert">
              {error}
            </div>
          )}
          {children}
        </section>
      </div>
    </main>
  );
}
