import { tr } from "./i18n.js";
const TYPES = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
};

export function isImageFile(file) {
  return (
    file.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(file.name)
  );
}

export function prepareImage(file) {
  if (file.size > 8 * 1024 * 1024)
    return Promise.reject(
      new Error(
        tr(
          "Choisissez une image de moins de 8 Mo.",
          "Choose an image smaller than 8 MB.",
        ),
      ),
    );
  const extension = file.name.split(".").pop().toLowerCase();
  const mime = TYPES[extension] || file.type;
  if (!Object.values(TYPES).includes(mime))
    return Promise.reject(
      new Error(
        tr(
          "Utilisez une image JPEG, PNG ou WebP.",
          "Use a JPEG, PNG or WebP image.",
        ),
      ),
    );
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(
        new Error(
          tr(
            "La lecture du fichier a échoué. Vérifiez qu’il est disponible sur cet ordinateur.",
            "Couldn’t read this file. Check that it is available on this computer.",
          ),
        ),
      );
    reader.onabort = () =>
      reject(
        new Error(
          tr(
            "La lecture de l’image a été interrompue.",
            "Image reading was interrupted.",
          ),
        ),
      );
    reader.onload = () => {
      const image = new Image();
      image.onerror = () =>
        reject(
          new Error(
            tr(
              "Ce fichier ne contient pas une image PNG, JPEG ou WebP lisible. Essayez de l’exporter à nouveau.",
              "This file does not contain a readable PNG, JPEG or WebP image. Try exporting it again.",
            ),
          ),
        );
      image.onload = () => {
        try {
          if (
            !image.naturalWidth ||
            !image.naturalHeight ||
            image.naturalWidth * image.naturalHeight > 40_000_000
          )
            throw new Error(
              tr(
                "Cette image est trop grande. Choisissez une version de moins de 40 mégapixels.",
                "This image is too large. Choose one under 40 megapixels.",
              ),
            );
          const ratio = Math.min(
            1,
            768 / Math.max(image.naturalWidth, image.naturalHeight),
          );
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
          canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
          const context = canvas.getContext("2d");
          if (!context)
            throw new Error(
              tr(
                "La préparation de l’image n’est pas disponible dans cette fenêtre.",
                "Image processing is unavailable in this window.",
              ),
            );
          // JPEG has no alpha channel: preserve transparent PNGs against paper white.
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          resolve({
            kind: "image",
            name: file.name,
            url: canvas.toDataURL("image/jpeg", 0.82),
          });
        } catch (error) {
          reject(error);
        }
      };
      // data: images are permitted by NOMA's CSP; blob: URLs deliberately are not.
      image.src = `data:${mime};base64,${String(reader.result).split(",")[1]}`;
    };
    reader.readAsDataURL(file);
  });
}
