import { useRef, useState } from "react";
import {
  ArrowLeft,
  MagnifyingGlass,
  Check,
  ArrowSquareOut,
  SlidersHorizontal,
  Palette,
  UserCircle,
  Cube,
  Pulse,
  Gauge,
  ChartBar,
  Toolbox,
  ShieldCheck,
  TerminalWindow,
  Info,
} from "@phosphor-icons/react";
import { api } from "../lib/api.js";
import { BrandMark } from "./BrandMark.jsx";
import { ThemeGallery } from "./ThemeGallery.jsx";
import { appearance, paintAppearance } from "../lib/appearance.js";
import { Markdown } from "./Markdown.jsx";
import { DiskUsage } from "./DiskUsage.jsx";
import { ModelDetails } from "./ModelDetails.jsx";
import { PerformancePanel } from "./PerformancePanel.jsx";
import { MachinePanel } from "./MachinePanel.jsx";
import { ResourceMonitorView } from "./ResourceMonitorView.jsx";

const PAGES = [
  ["general", "Général", "raccourcis langue démarrage version"],
  [
    "appearance",
    "Apparence",
    "thème sombre clair système densité texte animation accessibilité",
  ],
  [
    "profile",
    "Personnalisation",
    "nom âge métier études intérêts instructions profil mémoire",
  ],
  [
    "models",
    "Modèles",
    "modèle catalogue choix niveaux téléchargement stockage recommandations",
  ],
  [
    "resources",
    "Moniteur de ressources",
    "CPU GPU RAM mémoire température courbes historique batterie",
  ],
  [
    "performance",
    "Performances",
    "moteur accélération limites température cadence énergie",
  ],
  [
    "benchmarks",
    "Calibrage et essais",
    "benchmark qualité comparaison vitesse résultats export",
  ],
  ["tools", "Outils et capacités", "photos images vision web documents calcul"],
  [
    "privacy",
    "Données et confidentialité",
    "conversations exporter supprimer journaux diagnostic stockage espace disque nettoyage caches",
  ],
  ["advanced", "Avancé", "API développeur réseau local réglages techniques"],
  ["about", "À propos", "version licences github documentation open source"],
];

const PAGE_ICONS = {
  general: SlidersHorizontal,
  appearance: Palette,
  profile: UserCircle,
  models: Cube,
  resources: Pulse,
  performance: Gauge,
  benchmarks: ChartBar,
  tools: Toolbox,
  privacy: ShieldCheck,
  advanced: TerminalWindow,
  about: Info,
};

function Appearance({ status, act, onThemeChange }) {
  const preferences = status.preferences || {};
  const [theme, setTheme] = useState(preferences.theme || "violet");
  const [values, setValues] = useState(() => appearance(preferences));
  const pending = useRef(Promise.resolve());
  function save(key, value) {
    pending.current = pending.current
      .catch(() => {})
      .then(() =>
        act(() => api("preferences", { preferences: { [key]: value } })),
      );
  }
  function preview(key, value) {
    const next = { ...values, [key]: value };
    setValues(next);
    paintAppearance(next);
  }
  return (
    <section className="settings-section">
      <ThemeGallery
        value={theme}
        onChange={(id) => {
          setTheme(id);
          onThemeChange(id);
          save("theme", id);
        }}
      />
      <div className="settings-fields">
        {[
          ["density_percent", "Espacement de l’interface", 0, 100, "%"],
          ["response_px", "Taille du texte des réponses", 14, 24, "px"],
        ].map(([key, label, min, max, unit]) => (
          <label key={key}>
            {label} · {values[key]} {unit}
            <input
              type="range"
              min={min}
              max={max}
              value={values[key]}
              onChange={(e) => preview(key, Number(e.target.value))}
              onPointerUp={(e) => save(key, Number(e.currentTarget.value))}
              onKeyUp={(e) => save(key, Number(e.currentTarget.value))}
              onBlur={(e) => save(key, Number(e.currentTarget.value))}
            />
          </label>
        ))}
        <label>
          Animations
          <select
            value={values.motion}
            onChange={(e) => {
              preview("motion", e.target.value);
              save("motion", e.target.value);
            }}
          >
            <option value="system">Normales</option>
            <option value="reduced">Réduites</option>
            <option value="off">Désactivées</option>
          </select>
        </label>
      </div>
      <div className="appearance-preview">
        <span className="message-name">
          <BrandMark /> NOMA
        </span>
        <Markdown
          text={
            "Le chemin le plus court mesure **12 km**. À vélo, à 16 km/h, comptez **45 minutes**."
          }
        />
      </div>
    </section>
  );
}

function ProfileEditor({ status, act }) {
  const [profile, setProfile] = useState(status.user_profile || {});
  const [saved, setSaved] = useState(false);
  const fields = [
    ["name", "Nom ou pseudonyme", 60],
    ["age", "Âge", 3],
    ["occupation", "Profession ou études", 160],
    ["interests", "Centres d’intérêt", 400],
    ["goals", "Projets et objectifs", 400],
    ["expertise", "Connaissances et niveau technique", 200],
    ["communication", "Style et longueur des réponses", 200],
    ["context", "Autres informations utiles", 400],
    ["instructions", "Instructions personnelles", 2000],
  ];
  const update = (key, value) => {
    setProfile((p) => ({ ...p, [key]: value }));
    setSaved(false);
  };
  return (
    <form
      className="settings-section"
      onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          await api("preferences", { profile });
          setSaved(true);
        });
      }}
    >
      <h3>Ce que NOMA sait de vous</h3>
      <p>
        Tout est facultatif. Ces informations restent ici et sont ajoutées au
        contexte des modèles locaux uniquement lorsque la personnalisation est
        activée.
      </p>
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={profile.enabled !== false}
          onChange={(e) => update("enabled", e.target.checked)}
        />{" "}
        Utiliser ces informations dans mes conversations
      </label>
      <div className="settings-fields">
        {fields.map(([key, title, max]) => (
          <label key={key} className={max > 200 ? "span-all" : ""}>
            {title}
            {max <= 160 ? (
              <input
                value={profile[key] || ""}
                maxLength={max}
                type={key === "age" ? "number" : "text"}
                min={key === "age" ? 1 : undefined}
                max={key === "age" ? 120 : undefined}
                onChange={(e) => update(key, e.target.value)}
              />
            ) : (
              <textarea
                rows={key === "instructions" ? 4 : 2}
                maxLength={max}
                value={profile[key] || ""}
                onChange={(e) => update(key, e.target.value)}
              />
            )}
          </label>
        ))}
      </div>
      <div className="row-actions">
        <button className="primary">Enregistrer</button>
        <button
          type="button"
          className="text-button danger"
          onClick={() =>
            act(async () => {
              const empty = { enabled: false };
              await api("preferences", { profile: empty });
              setProfile(empty);
              setSaved(true);
            })
          }
        >
          Effacer mon profil
        </button>
        {saved && <span role="status">Enregistré sur cet appareil</span>}
      </div>
    </form>
  );
}

export function SettingsWorkspace({
  status,
  act,
  busy,
  setup,
  onClose,
  onNavigate,
  onThemeChange,
  exportChat,
  canExport,
  page,
  setPage,
  error,
}) {
  const [search, setSearch] = useState("");
  const normalized = (value) =>
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const visible = PAGES.filter((p) =>
    normalized(p.join(" ")).includes(normalized(search)),
  );
  const title = PAGES.find((p) => p[0] === page)?.[1];
  return (
    <main className="settings-workspace">
      <header className="settings-header">
        <button className="text-button" onClick={onClose}>
          <ArrowLeft size={18} /> Revenir au chat
        </button>
        <h1>Réglages</h1>
      </header>
      <div className="settings-layout">
        <nav className="settings-nav" aria-label="Catégories des paramètres">
          <label className="settings-search">
            <MagnifyingGlass size={18} />
            <input
              placeholder="Rechercher un réglage"
              aria-label="Rechercher dans les paramètres"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          {visible.map(([id, label]) => {
            const Icon = PAGE_ICONS[id];
            return (
              <button
                key={id}
                aria-current={page === id ? "page" : undefined}
                onClick={() => {
                  setPage(id);
                  setSearch("");
                }}
              >
                <Icon size={17} />
                <span>{label}</span>
              </button>
            );
          })}
          {!visible.length && <p className="muted">Aucun réglage trouvé.</p>}
        </nav>
        <div className="settings-content" key={page}>
          <div className="settings-title">
            <h2>{title}</h2>
          </div>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {page === "general" && (
            <section className="settings-section">
              <h3>Simple, dès l’ouverture</h3>
              <p>
                Le moteur libère sa mémoire après cinq minutes sans utilisation.
              </p>
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={status.preferences?.preload !== false}
                  onChange={(e) =>
                    act(() =>
                      api("preferences", {
                        preferences: { preload: e.target.checked },
                      }),
                    )
                  }
                />
                Préparer le modèle rapide au démarrage lorsque les ressources le
                permettent
              </label>
              <dl className="settings-facts">
                <div>
                  <dt>Langue de l’interface</dt>
                  <dd>Français</dd>
                </div>
                <div>
                  <dt>Envoyer un message</dt>
                  <dd>Entrée</dd>
                </div>
                <div>
                  <dt>Passer à la ligne</dt>
                  <dd>Maj + Entrée</dd>
                </div>
                <div>
                  <dt>Nouvelle discussion</dt>
                  <dd>Ctrl + Maj + O</dd>
                </div>
                <div>
                  <dt>Mises à jour</dt>
                  <dd>Installation manuelle · vos données sont conservées</dd>
                </div>
              </dl>
              <button
                className="secondary"
                disabled={busy || status.job.active}
                onClick={() => act(() => api("unload", {}))}
              >
                Libérer la mémoire du modèle
              </button>
            </section>
          )}
          {page === "appearance" && (
            <Appearance
              status={status}
              act={act}
              onThemeChange={onThemeChange}
            />
          )}
          {page === "profile" && <ProfileEditor status={status} act={act} />}
          {page === "models" && (
            <ModelDetails status={status} act={act} busy={busy} />
          )}
          {page === "resources" && <ResourceMonitorView status={status} />}
          {page === "performance" && (
            <PerformancePanel
              section="thermal"
              status={status}
              act={act}
              busy={busy}
            />
          )}
          {page === "benchmarks" && (
            <>
              <details
                className="calibration-details"
                open={!status.profile || undefined}
              >
                <summary>Profil de cet ordinateur et recalibrage</summary>
                <MachinePanel
                  status={status}
                  busy={busy}
                  setup={setup}
                  act={act}
                />
              </details>
              <PerformancePanel
                section="benchmarks"
                status={status}
                act={act}
                busy={busy}
              />
            </>
          )}
          {page === "tools" && (
            <section className="settings-section">
              <h3>Des capacités à ajouter selon vos besoins</h3>
              <div className="capability-row">
                <div>
                  <strong>Analyse d’images</strong>
                  <p>
                    {status.vision_ready
                      ? "Prête · analyse locale des PNG, JPEG et WebP."
                      : "Un complément visuel adapté à votre matériel est nécessaire."}
                  </p>
                </div>
                <button
                  className="secondary"
                  onClick={() => onNavigate("photos")}
                >
                  {status.vision_ready ? "Gérer" : "Configurer"}
                </button>
              </div>
              <div className="capability-row">
                <div>
                  <strong>Recherche Web</strong>
                  <p>
                    Optionnelle, à activer dans le champ de saisie. Votre
                    recherche est alors envoyée au moteur de recherche. Le
                    modèle reste local.
                  </p>
                </div>
              </div>
              <div className="capability-row">
                <div>
                  <strong>Calcul exact</strong>
                  <p>
                    En mode Automatique, une expression arithmétique seule est
                    calculée par un outil rationnel local. Aucun modèle n’est
                    chargé pour ce calcul et aucun code n’est exécuté.
                  </p>
                </div>
              </div>
              <div className="capability-row">
                <div>
                  <strong>PDF et Word</strong>
                  <p>
                    Dans le chat et dans Documents, ouvrez un PDF avec du texte
                    sélectionnable ou un fichier DOCX de 16 Mo maximum. NOMA lit
                    localement jusqu’à 7 000 caractères et, pour les PDF, les 20
                    premières pages. Les scans nécessitent une reconnaissance de
                    texte préalable.
                  </p>
                </div>
              </div>
              <div className="capability-row">
                <div>
                  <strong>Fichiers texte</strong>
                  <p>
                    Joignez un extrait TXT, Markdown, code ou CSV de 20 Ko
                    maximum.
                  </p>
                </div>
              </div>
            </section>
          )}
          {page === "privacy" && <DiskUsage />}
          {page === "privacy" && (
            <section className="settings-section">
              <h3>Vos données, sur votre ordinateur</h3>
              <p>
                Les rapports de calibrage sont enregistrés dans le dossier local{" "}
                <code>{status.data_directory}/hardware-reports</code>.
              </p>
              <button
                className="secondary"
                onClick={() => act(() => api("open-hardware-reports", {}))}
              >
                Ouvrir le dossier des diagnostics
              </button>
              <p>
                Conversations, profil et calibrage sont enregistrés localement.
                Pas de compte, de télémétrie ni de synchronisation distante. Les
                téléchargements initiaux nécessitent Internet.
              </p>
              <div className="row-actions">
                <button
                  className="secondary"
                  disabled={!canExport || busy}
                  onClick={exportChat}
                >
                  Exporter la discussion ouverte
                </button>
                <button
                  className="secondary"
                  onClick={() => onNavigate("diagnostics")}
                >
                  Journaux des générations
                </button>
              </div>
              <p>
                Les journaux techniques ont leur propre activation et durée de
                conservation. Ils peuvent contenir des mesures matérielles et
                des diagnostics ; consultez-les avant partage.
              </p>
              <label className="field-label">Dossier de données</label>
              <code className="path">{status.data_directory}</code>
              {status.organization_undo && (
                <button
                  className="text-button"
                  onClick={() => act(() => api("undo-organization", {}))}
                >
                  Annuler le dernier classement des discussions
                </button>
              )}
            </section>
          )}
          {page === "advanced" && (
            <section className="settings-section">
              <h3>API locale pour vos outils</h3>
              <p>
                Une API compatible OpenAI, protégée par clé et désactivée par
                défaut. L’exposition au réseau local se configure explicitement.
              </p>
              <button
                className="secondary"
                onClick={() => onNavigate("developer")}
              >
                Configurer l’API
              </button>
              <p className="safety-note">
                NOMA Developer est prévu dans la feuille de route. Aucun
                terminal ni agent de modification des fichiers n’est activé dans
                cette version.
              </p>
            </section>
          )}
          {page === "about" && (
            <section className="settings-section">
              <div className="about">
                <BrandMark />
                <div>
                  <strong>NOMA {status.version}</strong>
                  <small>Neural Orchestration, Machine Adaptation</small>
                </div>
              </div>
              <p>
                Un assistant local qui adapte ses modèles aux ressources
                disponibles.
              </p>
              <p>
                <a
                  href="https://github.com/Alper-YLMZ/NOMA"
                  target="_blank"
                  rel="noreferrer"
                >
                  Dépôt GitHub <ArrowSquareOut size={14} />
                </a>
              </p>
              <p>
                React, llama.cpp, KaTeX, Python et les familles de modèles sont
                crédités dans THIRD_PARTY_NOTICES.md, fourni avec les sources.
                Les licences du runtime sont incluses dans la distribution.
              </p>
              <p className="safety-note">
                Exécutables non signés Authenticode. Aucun pilote matériel n’est
                installé automatiquement.
              </p>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => act(() => api("quit", {}))}
              >
                Quitter NOMA
              </button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
