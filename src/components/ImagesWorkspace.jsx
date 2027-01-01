import { tr } from "../lib/i18n.js";
import { useState, useEffect } from "react";
import { ArrowLeft, DownloadSimple, ImageSquare } from "@phosphor-icons/react";
import { api } from "../lib/api.js";

export function ImagesWorkspace({ ready, busy, onClose }) {
  const [state, setState] = useState(null),
    [prompt, setPrompt] = useState(""),
    [adapt, setAdapt] = useState(true),
    [selected, setSelected] = useState("");
  const [image, setImage] = useState(""),
    [error, setError] = useState(""),
    [submitting, setSubmitting] = useState(false);
  useEffect(() => {
    let live = true,
      timer;
    async function refresh() {
      try {
        const value = await api("image-generator");
        if (live) {
          setState(value);
          timer = setTimeout(refresh, value.job.active ? 700 : 3000);
        }
      } catch (e) {
        if (live) {
          setError(e.message);
          timer = setTimeout(refresh, 3000);
        }
      }
    }
    refresh();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, []);
  const latest = state?.gallery?.[0] || "";
  const chosen = selected || latest;
  useEffect(() => {
    let live = true;
    setImage("");
    if (chosen)
      api("image-result?id=" + encodeURIComponent(chosen))
        .then((r) => {
          if (live) setImage(r.url);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    return () => {
      live = false;
    };
  }, [chosen]);
  async function submit(action) {
    setError("");
    setSubmitting(true);
    try {
      await api("image-generator", {
        action,
        confirmed: action === "prepare",
        prompt,
        adapt,
      });
      setSelected("");
      setState(await api("image-generator"));
    } catch (e) {
      setError(e.message);
    } finally {
      setSubmitting(false);
    }
  }
  const blocked =
    submitting || busy || state?.job.active || !ready || !state?.eligible;
  return (
    <main className="images-workspace">
      <button className="text-button" onClick={onClose}>
        <ArrowLeft size={17} />
        {tr(" Retour au chat", " Back to chat")}
      </button>
      <header>
        <ImageSquare size={30} />
        <h1>Images</h1>
      </header>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {!state ? (
        <p role="status">
          {tr("Lecture du profil matériel…", "Reading your hardware profile…")}
        </p>
      ) : (
        <>
          <div className="images-grid">
            <section>
              <h2>
                {state.ready
                  ? tr("Décrire une scène", "Describe a scene")
                  : tr(
                      "Préparer le générateur local",
                      "Set up local image generation",
                    )}
              </h2>
              <p>
                {state.model} · 512 × 512 pixels · {state.backend.toUpperCase()}
              </p>
              {!ready || !state.eligible ? (
                <p>
                  {tr(
                    "Le générateur demande un calibrage terminé et au moins 16 Go de RAM installée.",
                    "Image generation requires completed calibration and at least 16 GB of installed RAM.",
                  )}
                </p>
              ) : state.ready ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit("generate");
                  }}
                >
                  <label htmlFor="image-description">
                    {tr("Description de l’image", "Image description")}
                  </label>
                  <textarea
                    id="image-description"
                    rows={5}
                    maxLength={1200}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder={tr(
                      "Une tasse en céramique violette près d’une fenêtre, lumière du matin",
                      "A purple ceramic cup by a window in the morning light",
                    )}
                  />
                  <label className="image-adapt">
                    <input
                      type="checkbox"
                      checked={adapt}
                      onChange={(e) => setAdapt(e.target.checked)}
                    />
                    <span>
                      {tr(
                        "Adapter la description au générateur",
                        "Adapt the prompt for the generator",
                      )}
                      <small>
                        {tr(
                          "Traduction en anglais avec le modèle local",
                          "Translate into English using the local model",
                        )}
                      </small>
                    </span>
                  </label>
                  <small>
                    {(state.available_bytes / 1024 ** 3).toFixed(1)}
                    {tr(
                      " Gio de RAM libre · 9 Gio requis au démarrage",
                      " GiB of RAM free · 9 GiB needed to start",
                    )}
                  </small>
                  <button
                    className="primary"
                    disabled={blocked || !prompt.trim()}
                  >
                    {tr(
                      "Générer sur cet ordinateur",
                      "Generate on this computer",
                    )}
                  </button>
                </form>
              ) : (
                <>
                  <p>
                    {tr(
                      "Cette préparation facultative télécharge environ",
                      "This optional setup downloads about",
                    )}{" "}
                    {(state.download_bytes / 1e9).toFixed(2)}
                    {tr(
                      " Go depuis les dépôts des modèles et du moteur. Le chat et l’API restent disponibles pendant le téléchargement. Les descriptions et les images restent sur votre ordinateur.",
                      " GB from the model and engine repositories. Chat and the API stay available during the download. Your prompts and images stay on your computer.",
                    )}
                  </p>
                  <button
                    className="primary"
                    disabled={blocked}
                    onClick={() => submit("prepare")}
                  >
                    {tr("Télécharger et préparer", "Download and set up")}
                  </button>
                </>
              )}
              {state.job.message && (
                <p role="status" className={state.job.error ? "error" : ""}>
                  {state.job.message}{" "}
                  {state.job.active &&
                    state.job.action === "prepare" &&
                    state.job.progress != null && (
                      <progress
                        aria-label={tr(
                          "Fichier image en cours",
                          "Image in progress",
                        )}
                        value={state.job.progress}
                        max={100}
                      />
                    )}
                  {state.job.seconds ? state.job.seconds + " s" : ""}
                </p>
              )}
              {state.job.adapted && chosen === state.job.image_id && (
                <details className="image-caption">
                  <summary>
                    {tr(
                      "Description transmise au moteur local",
                      "Prompt sent to the local engine",
                    )}
                  </summary>
                  <p lang="en">{state.job.adapted}</p>
                </details>
              )}
              {state.job.active && (
                <button
                  className="secondary"
                  onClick={() =>
                    api("image-generator", { action: "cancel" }).catch((e) =>
                      setError(e.message),
                    )
                  }
                >
                  {tr("Interrompre", "Stop")}
                </button>
              )}
            </section>
            {image && (
              <figure>
                <img
                  src={image}
                  alt={tr(
                    "Résultat de la génération locale",
                    "Locally generated image",
                  )}
                />
                <figcaption>
                  <a
                    className="secondary"
                    href={image}
                    download={"NOMA-" + chosen.slice(0, 8) + ".png"}
                  >
                    <DownloadSimple size={17} />
                    {tr(" Enregistrer le PNG", " Save PNG")}
                  </a>
                  <button
                    className="text-button"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          tr(
                            "Supprimer cette image de la galerie locale ?",
                            "Delete this image from the local gallery?",
                          ),
                        )
                      )
                        return;
                      try {
                        await api("image-generator", {
                          action: "delete",
                          id: chosen,
                          confirmed: true,
                        });
                        setImage("");
                        setSelected("");
                        setState(await api("image-generator"));
                      } catch (e) {
                        setError(e.message);
                      }
                    }}
                  >
                    {tr("Supprimer de la galerie", "Delete from gallery")}
                  </button>
                </figcaption>
              </figure>
            )}
          </div>
          {state.gallery.length > 1 && (
            <label>
              {tr("Images récentes", "Recent images")}{" "}
              <select
                value={chosen}
                onChange={(e) => setSelected(e.target.value)}
              >
                {state.gallery.map((id, i) => (
                  <option value={id} key={id}>
                    {i === 0
                      ? tr("Dernière image", "Latest image")
                      : "Image " + (state.gallery.length - i)}{" "}
                    · {id.slice(0, 8)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      )}
    </main>
  );
}
