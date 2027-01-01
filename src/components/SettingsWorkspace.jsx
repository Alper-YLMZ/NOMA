import { tr } from "../lib/i18n.js";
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
import { LanguagePicker } from "./LanguagePicker.jsx";
import { ThemeGallery } from "./ThemeGallery.jsx";
import { appearance, paintAppearance } from "../lib/appearance.js";
import { Markdown } from "./Markdown.jsx";
import { DiskUsage } from "./DiskUsage.jsx";
import { ModelDetails } from "./ModelDetails.jsx";
import { PerformancePanel } from "./PerformancePanel.jsx";
import { MachinePanel } from "./MachinePanel.jsx";
import { ResourceMonitorView } from "./ResourceMonitorView.jsx";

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
          [
            "density_percent",
            tr("Espacement de l’interface", "Interface spacing"),
            0,
            100,
            "%",
          ],
          [
            "response_px",
            tr("Taille du texte des réponses", "Response text size"),
            14,
            24,
            "px",
          ],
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
            <option value="system">{tr("Normales", "Full")}</option>
            <option value="reduced">{tr("Réduites", "Reduced")}</option>
            <option value="off">{tr("Désactivées", "Off")}</option>
          </select>
        </label>
      </div>
      <div className="appearance-preview">
        <span className="message-name">
          <BrandMark /> NOMA
        </span>
        <Markdown
          text={tr(
            "Le chemin le plus court mesure **12 km**. À vélo, à 16 km/h, comptez **45 minutes**.",
            "The shortest route is **12 km**. At a cycling speed of 16 km/h, it will take **45 minutes**.",
          )}
        />
      </div>
    </section>
  );
}

function ProfileEditor({ status, act }) {
  const [profile, setProfile] = useState(status.user_profile || {});
  const [saved, setSaved] = useState(false);
  const fields = [
    ["name", tr("Nom ou pseudonyme", "Name or nickname"), 60],
    ["age", tr("Âge", "Age"), 3],
    ["occupation", tr("Profession ou études", "Work or studies"), 160],
    ["interests", tr("Centres d’intérêt", "Interests"), 400],
    ["goals", tr("Projets et objectifs", "Projects and goals"), 400],
    [
      "expertise",
      tr(
        "Connaissances et niveau technique",
        "Knowledge and technical experience",
      ),
      200,
    ],
    [
      "communication",
      tr("Style et longueur des réponses", "Response style and length"),
      200,
    ],
    [
      "context",
      tr("Autres informations utiles", "Other useful information"),
      400,
    ],
    [
      "instructions",
      tr("Instructions personnelles", "Custom instructions"),
      2000,
    ],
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
      <h3>{tr("Ce que NOMA sait de vous", "What NOMA knows about you")}</h3>
      <p>
        {tr(
          "Tout est facultatif. Ces informations restent ici et sont ajoutées au contexte des modèles locaux uniquement lorsque la personnalisation est activée.",
          "All fields are optional. Your details stay here. Local models use them only when personalization is on.",
        )}
      </p>
      <label className="toggle-row">
        <input
          type="checkbox"
          checked={profile.enabled !== false}
          onChange={(e) => update("enabled", e.target.checked)}
        />{" "}
        {tr(
          "Utiliser ces informations dans mes conversations",
          "Use this information in my chats",
        )}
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
        <button className="primary">{tr("Enregistrer", "Save")}</button>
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
          {tr("Effacer mon profil", "Clear profile")}
        </button>
        {saved && (
          <span role="status">
            {tr("Enregistré sur cet appareil", "Saved on this device")}
          </span>
        )}
      </div>
    </form>
  );
}

export function SettingsWorkspace({
  languageControl,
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
  const PAGES = [
    [
      "general",
      tr("Général", "General"),
      tr(
        "raccourcis langue démarrage version",
        "shortcuts language startup version",
      ),
    ],
    [
      "appearance",
      tr("Apparence", "Appearance"),
      tr(
        "thème sombre clair système densité texte animation accessibilité",
        "theme dark light system density text animation accessibility",
      ),
    ],
    [
      "profile",
      tr("Personnalisation", "Personalization"),
      tr(
        "nom âge métier études intérêts instructions profil mémoire",
        "name age occupation education interests instructions profile memory",
      ),
    ],
    [
      "models",
      tr("Modèles", "Models"),
      tr(
        "modèle catalogue choix niveaux téléchargement stockage recommandations",
        "model catalog selection levels download storage recommendations",
      ),
    ],
    [
      "resources",
      tr("Moniteur de ressources", "Resource monitor"),
      tr(
        "CPU GPU RAM mémoire température courbes historique batterie",
        "CPU GPU RAM memory temperature graphs history battery",
      ),
    ],
    [
      "performance",
      tr("Performances", "Performance"),
      tr(
        "moteur accélération limites température cadence énergie",
        "engine acceleration limits temperature speed energy",
      ),
    ],
    [
      "benchmarks",
      tr("Calibrage et essais", "Calibration and tests"),
      tr(
        "benchmark qualité comparaison vitesse résultats export",
        "benchmark quality comparison speed results export",
      ),
    ],
    [
      "tools",
      tr("Outils et capacités", "Tools and features"),
      tr(
        "photos images vision web documents calcul",
        "photos images vision web documents calculation",
      ),
    ],
    [
      "privacy",
      tr("Données et confidentialité", "Data and privacy"),
      tr(
        "conversations exporter supprimer journaux diagnostic stockage espace disque nettoyage caches",
        "chats export delete logs diagnostics storage disk space cleanup caches",
      ),
    ],
    [
      "advanced",
      tr("Avancé", "Advanced"),
      tr(
        "API développeur réseau local réglages techniques",
        "developer API local network technical settings",
      ),
    ],
    [
      "about",
      tr("À propos", "About"),
      tr(
        "version licences github documentation open source",
        "version licenses github documentation open source",
      ),
    ],
  ];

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
          <ArrowLeft size={18} />
          {tr(" Revenir au chat", " Back to chat")}
        </button>
        <h1>{tr("Réglages", "Settings")}</h1>
      </header>
      <div className="settings-layout">
        <nav
          className="settings-nav"
          aria-label={tr("Catégories des paramètres", "Settings categories")}
        >
          <label className="settings-search">
            <MagnifyingGlass size={18} />
            <input
              placeholder={tr("Rechercher un réglage", "Find a setting")}
              aria-label={tr(
                "Rechercher dans les paramètres",
                "Search settings",
              )}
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
          {!visible.length && (
            <p className="muted">
              {tr("Aucun réglage trouvé.", "No settings found.")}
            </p>
          )}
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
              <h3>{tr("Simple, dès l’ouverture", "Startup and memory")}</h3>
              <p>
                {tr(
                  "Le moteur libère sa mémoire après cinq minutes sans utilisation.",
                  "The engine releases memory after five minutes of inactivity.",
                )}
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
                {tr(
                  "Préparer le modèle rapide au démarrage lorsque les ressources le permettent",
                  "Preload the fast model at startup when resources allow",
                )}
              </label>
              <dl className="settings-facts">
                <div>
                  <dt>{tr("Langue de l’interface", "Interface language")}</dt>
                  <dd>
                    <LanguagePicker {...languageControl} />
                  </dd>
                </div>
                <div>
                  <dt>{tr("Envoyer un message", "Send a message")}</dt>
                  <dd>{tr("Entrée", "Enter")}</dd>
                </div>
                <div>
                  <dt>{tr("Passer à la ligne", "Insert a line break")}</dt>
                  <dd>{tr("Maj + Entrée", "Shift + Enter")}</dd>
                </div>
                <div>
                  <dt>{tr("Nouvelle discussion", "New chat")}</dt>
                  <dd>{tr("Ctrl + Maj + O", "Ctrl + Shift + O")}</dd>
                </div>
                <div>
                  <dt>{tr("Mises à jour", "Updates")}</dt>
                  <dd>
                    {tr(
                      "Installation manuelle · vos données sont conservées",
                      "Manual installation · your data is kept",
                    )}
                  </dd>
                </div>
              </dl>
              <button
                className="secondary"
                disabled={busy || status.job.active}
                onClick={() => act(() => api("unload", {}))}
              >
                {tr("Libérer la mémoire du modèle", "Unload model")}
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
                <summary>
                  {tr(
                    "Profil de cet ordinateur et recalibrage",
                    "Computer profile and recalibration",
                  )}
                </summary>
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
              <h3>
                {tr(
                  "Des capacités à ajouter selon vos besoins",
                  "Choose the features you need",
                )}
              </h3>
              <div className="capability-row">
                <div>
                  <strong>{tr("Analyse d’images", "Image analysis")}</strong>
                  <p>
                    {status.vision_ready
                      ? tr(
                          "Prête · analyse locale des PNG, JPEG et WebP.",
                          "Ready · analyze PNG, JPEG and WebP files locally.",
                        )
                      : tr(
                          "Un complément visuel adapté à votre matériel est nécessaire.",
                          "You need a vision add-on compatible with your hardware.",
                        )}
                  </p>
                </div>
                <button
                  className="secondary"
                  onClick={() => onNavigate("photos")}
                >
                  {status.vision_ready
                    ? tr("Gérer", "Manage")
                    : tr("Configurer", "Set up")}
                </button>
              </div>
              <div className="capability-row">
                <div>
                  <strong>{tr("Recherche Web", "Web search")}</strong>
                  <p>
                    {tr(
                      "Optionnelle, à activer dans le champ de saisie. Votre recherche est alors envoyée au moteur de recherche. Le modèle reste local.",
                      "Optional. Turn it on in the message box to send your query to a search engine. The model stays on your computer.",
                    )}
                  </p>
                </div>
              </div>
              <div className="capability-row">
                <div>
                  <strong>{tr("Calcul exact", "Exact arithmetic")}</strong>
                  <p>
                    {tr(
                      "En mode Automatique, une expression arithmétique seule est calculée par un outil rationnel local. Aucun modèle n’est chargé pour ce calcul et aucun code n’est exécuté.",
                      "In Automatic mode, a local tool uses rational arithmetic to evaluate standalone expressions. It does not load a model or execute code.",
                    )}
                  </p>
                </div>
              </div>
              <div className="capability-row">
                <div>
                  <strong>{tr("PDF et Word", "PDF and Word")}</strong>
                  <p>
                    {tr(
                      "Dans le chat et dans Documents, ouvrez un PDF avec du texte sélectionnable ou un fichier DOCX de 16 Mo maximum. NOMA lit localement jusqu’à 7 000 caractères et, pour les PDF, les 20 premières pages. Les scans nécessitent une reconnaissance de texte préalable.",
                      "In chat or Documents, open a PDF with selectable text or a DOCX file up to 16 MB. NOMA reads up to 7,000 characters locally, scanning at most the first 20 PDF pages. Scanned documents need text recognition first.",
                    )}
                  </p>
                </div>
              </div>
              <div className="capability-row">
                <div>
                  <strong>{tr("Fichiers texte", "Text files")}</strong>
                  <p>
                    {tr(
                      "Joignez un extrait TXT, Markdown, code ou CSV de 20 Ko maximum.",
                      "Attach a TXT, Markdown, code or CSV excerpt up to 20 KB.",
                    )}
                  </p>
                </div>
              </div>
            </section>
          )}
          {page === "privacy" && <DiskUsage />}
          {page === "privacy" && (
            <section className="settings-section">
              <h3>
                {tr(
                  "Vos données, sur votre ordinateur",
                  "Your data stays on your computer",
                )}
              </h3>
              <p>
                {tr(
                  "Les rapports de calibrage sont enregistrés dans le dossier local",
                  "Calibration reports are saved in the local folder",
                )}{" "}
                <code>{status.data_directory}/hardware-reports</code>.
              </p>
              <button
                className="secondary"
                onClick={() => act(() => api("open-hardware-reports", {}))}
              >
                {tr(
                  "Ouvrir le dossier des diagnostics",
                  "Open diagnostics folder",
                )}
              </button>
              <p>
                {tr(
                  "Conversations, profil et calibrage sont enregistrés localement. Pas de compte, de télémétrie ni de synchronisation distante. Les téléchargements initiaux nécessitent Internet.",
                  "Chats, your profile and calibration are stored locally. No account, telemetry or remote sync. Initial downloads require internet.",
                )}
              </p>
              <div className="row-actions">
                <button
                  className="secondary"
                  disabled={!canExport || busy}
                  onClick={exportChat}
                >
                  {tr("Exporter la discussion ouverte", "Export current chat")}
                </button>
                <button
                  className="secondary"
                  onClick={() => onNavigate("diagnostics")}
                >
                  {tr("Journaux des générations", "Response logs")}
                </button>
              </div>
              <p>
                {tr(
                  "Les journaux techniques ont leur propre activation et durée de conservation. Ils peuvent contenir des mesures matérielles et des diagnostics ; consultez-les avant partage.",
                  "You can turn technical logging on or off and set a retention period. Logs may contain hardware readings and diagnostics. Review them before sharing.",
                )}
              </p>
              <label className="field-label">
                {tr("Dossier de données", "Data folder")}
              </label>
              <code className="path">{status.data_directory}</code>
              {status.organization_undo && (
                <button
                  className="text-button"
                  onClick={() => act(() => api("undo-organization", {}))}
                >
                  {tr(
                    "Annuler le dernier classement des discussions",
                    "Undo the last chat organization",
                  )}
                </button>
              )}
            </section>
          )}
          {page === "advanced" && (
            <section className="settings-section">
              <h3>
                {tr("API locale pour vos outils", "Local API for your tools")}
              </h3>
              <p>
                {tr(
                  "Une API compatible OpenAI, protégée par clé et désactivée par défaut. L’exposition au réseau local se configure explicitement.",
                  "An OpenAI-compatible API protected by a key and off by default. Local network access requires explicit setup.",
                )}
              </p>
              <button
                className="secondary"
                onClick={() => onNavigate("developer")}
              >
                {tr("Configurer l’API", "Set up API")}
              </button>
              <p className="safety-note">
                {tr(
                  "L’API ne donne pas accès au terminal de Studio ni aux fichiers de vos projets.",
                  "The API does not provide access to the Studio terminal or your project files.",
                )}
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
                {tr(
                  "Un assistant local qui adapte ses modèles aux ressources disponibles.",
                  "A local assistant that adapts its models to available resources.",
                )}
              </p>
              <p>
                <a
                  href="https://github.com/Alper-YLMZ/NOMA"
                  target="_blank"
                  rel="noreferrer"
                >
                  {tr("Dépôt GitHub ", "GitHub repository ")}
                  <ArrowSquareOut size={14} />
                </a>
              </p>
              <p>
                {tr(
                  "React, llama.cpp, KaTeX, Python et les familles de modèles sont crédités dans THIRD_PARTY_NOTICES.md, fourni avec les sources. Les licences du runtime sont incluses dans la distribution.",
                  "Credits for React, llama.cpp, KaTeX, Python and the model families are in THIRD_PARTY_NOTICES.md in the source package. Runtime licenses are included with the app.",
                )}
              </p>
              <p className="safety-note">
                {tr(
                  "Exécutables non signés Authenticode. Aucun pilote matériel n’est installé automatiquement.",
                  "Executables have no Authenticode signature. No hardware drivers are installed automatically.",
                )}
              </p>
              <button
                className="text-button"
                disabled={busy}
                onClick={() => act(() => api("quit", {}))}
              >
                {tr("Quitter NOMA", "Quit NOMA")}
              </button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
