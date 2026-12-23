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
        <ArrowLeft size={17} /> Retour au chat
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
        <p role="status">Lecture du profil matériel…</p>
      ) : (
        <>
          <div className="images-grid">
            <section>
              <h2>
                {state.ready
                  ? "Décrire une scène"
                  : "Préparer le générateur local"}
              </h2>
              <p>
                {state.model} · 512 × 512 pixels · {state.backend.toUpperCase()}
              </p>
              {!ready || !state.eligible ? (
                <p>
                  Le générateur demande un calibrage terminé et au moins 16 Go
                  de RAM installée.
                </p>
              ) : state.ready ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit("generate");
                  }}
                >
                  <label htmlFor="image-description">
                    Description de l’image
                  </label>
                  <textarea
                    id="image-description"
                    rows={5}
                    maxLength={1200}
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    placeholder="Une tasse en céramique violette près d’une fenêtre, lumière du matin"
                  />
                  <label className="image-adapt">
                    <input
                      type="checkbox"
                      checked={adapt}
                      onChange={(e) => setAdapt(e.target.checked)}
                    />
                    <span>
                      Adapter la description au générateur
                      <small>Traduction en anglais avec le modèle local</small>
                    </span>
                  </label>
                  <small>
                    {(state.available_bytes / 1024 ** 3).toFixed(1)} Gio de RAM
                    libre · 9 Gio requis au démarrage
                  </small>
                  <button
                    className="primary"
                    disabled={blocked || !prompt.trim()}
                  >
                    Générer sur cet ordinateur
                  </button>
                </form>
              ) : (
                <>
                  <p>
                    Cette préparation facultative télécharge environ{" "}
                    {(state.download_bytes / 1e9).toFixed(2)} Go depuis les
                    dépôts des modèles et du moteur. Le chat et l’API restent
                    disponibles pendant le téléchargement. Les descriptions et
                    les images restent sur votre ordinateur.
                  </p>
                  <button
                    className="primary"
                    disabled={blocked}
                    onClick={() => submit("prepare")}
                  >
                    Télécharger et préparer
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
                        aria-label="Fichier image en cours"
                        value={state.job.progress}
                        max={100}
                      />
                    )}
                  {state.job.seconds ? state.job.seconds + " s" : ""}
                </p>
              )}
              {state.job.adapted && chosen === state.job.image_id && (
                <details className="image-caption">
                  <summary>Description transmise au moteur local</summary>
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
                  Interrompre
                </button>
              )}
            </section>
            {image && (
              <figure>
                <img src={image} alt="Résultat de la génération locale" />
                <figcaption>
                  <a
                    className="secondary"
                    href={image}
                    download={"NOMA-" + chosen.slice(0, 8) + ".png"}
                  >
                    <DownloadSimple size={17} /> Enregistrer le PNG
                  </a>
                  <button
                    className="text-button"
                    onClick={async () => {
                      if (
                        !window.confirm(
                          "Supprimer cette image de la galerie locale ?",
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
                    Supprimer de la galerie
                  </button>
                </figcaption>
              </figure>
            )}
          </div>
          {state.gallery.length > 1 && (
            <label>
              Images récentes{" "}
              <select
                value={chosen}
                onChange={(e) => setSelected(e.target.value)}
              >
                {state.gallery.map((id, i) => (
                  <option value={id} key={id}>
                    {i === 0
                      ? "Dernière image"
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
