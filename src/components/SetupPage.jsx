import { Check, LockSimple, ArrowLeft } from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark.jsx";

export function SetupPage({ step, title, intro, children, onBack, error }) {
  return (
    <main className="setup-page">
      <header className="setup-header">
        <div className="brand">
          <BrandMark />
          <span>NOMA</span>
        </div>
        {onBack ? (
          <button className="text-button" onClick={onBack}>
            <ArrowLeft size={17} />
            Retour à la discussion
          </button>
        ) : (
          <span className="setup-local">
            <LockSimple size={16} />
            Votre espace reste local
          </span>
        )}
      </header>
      <div className="setup-layout">
        <section className="setup-intro">
          <span className="eyebrow">FAISONS LES PRÉSENTATIONS</span>
          <h1>{title}</h1>
          <p>{intro}</p>
          <ol className="setup-steps">
            <li className={step === "preferences" ? "current" : "complete"}>
              <span>{step === "preferences" ? "1" : <Check size={17} />}</span>
              <div>
                <strong>Votre espace</strong>
                <small>Une ambiance, quelques préférences.</small>
              </div>
            </li>
            <li className={step === "benchmark" ? "current" : ""}>
              <span>2</span>
              <div>
                <strong>Votre ordinateur</strong>
                <small>Le bon équilibre pour cette machine.</small>
              </div>
            </li>
          </ol>
          <p className="setup-footnote">
            Aucun compte. Aucun choix de modèle à faire. NOMA prépare ce qui
            convient à votre ordinateur.
          </p>
        </section>
        <section
          className="setup-content"
          aria-label={
            step === "preferences"
              ? "Personnalisation"
              : "Benchmark de cet ordinateur"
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
