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
    return Promise.reject(new Error("Choisissez une image de moins de 8 Mo."));
  const extension = file.name.split(".").pop().toLowerCase();
  const mime = TYPES[extension] || file.type;
  if (!Object.values(TYPES).includes(mime))
    return Promise.reject(new Error("Utilisez une image JPEG, PNG ou WebP."));
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () =>
      reject(
        new Error(
          "La lecture du fichier a échoué. Vérifiez qu’il est disponible sur cet ordinateur.",
        ),
      );
    reader.onabort = () =>
      reject(new Error("La lecture de l’image a été interrompue."));
    reader.onload = () => {
      const image = new Image();
      image.onerror = () =>
        reject(
          new Error(
            "Ce fichier ne contient pas une image PNG, JPEG ou WebP lisible. Essayez de l’exporter à nouveau.",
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
              "Cette image est trop grande. Choisissez une version de moins de 40 mégapixels.",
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
              "La préparation de l’image n’est pas disponible dans cette fenêtre.",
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
