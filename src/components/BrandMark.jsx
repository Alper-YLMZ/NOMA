import { useId } from "react";
import artwork from "../../public/assets/noma-mark.svg?raw";

import studioArtwork from "../../public/assets/noma-studio-mark.svg?raw";

// Both variants use the source SVG directly and scope gradients to the React instance.
function parseArtwork(source) {
  const mark = new DOMParser().parseFromString(
    source,
    "image/svg+xml",
  ).documentElement;
  const gradients = [...mark.querySelectorAll("linearGradient")].map(
    (gradient) => ({
      name: gradient.id,
      coordinates: Object.fromEntries(
        ["x1", "x2", "y1", "y2"].map((key) => [
          key,
          gradient.getAttribute(key),
        ]),
      ),
      stops: [...gradient.querySelectorAll("stop")].map((stop) => ({
        offset: stop.getAttribute("offset"),
        color: stop.getAttribute("stop-color"),
      })),
    }),
  );
  const paths = [...mark.querySelectorAll("path")].map((path) => ({
    geometry: path.getAttribute("d"),
    gradient: path.getAttribute("fill").slice(5, -1),
  }));

  return { mark, gradients, paths };
}
const assistantLogo = parseArtwork(artwork);
const studioLogo = parseArtwork(studioArtwork);

export function BrandMark({ className = "", title = "", studio = false }) {
  const { mark, gradients, paths } = studio ? studioLogo : assistantLogo;
  const instance = useId();
  const id = (name) => `${instance}-${name}`;
  return (
    <svg
      className={`brand-mark ${className}`.trim()}
      viewBox={mark.getAttribute("viewBox")}
      width="24"
      height="17"
      role={title ? "img" : undefined}
      aria-label={title || undefined}
      aria-hidden={title ? undefined : true}
    >
      <defs>
        {gradients.map(({ name, coordinates, stops }) => (
          <linearGradient key={name} id={id(name)} {...coordinates}>
            {stops.map(({ offset, color }, index) => (
              <stop
                key={offset}
                offset={offset}
                stopColor={
                  "var(--" +
                  (studio ? "studio" : "logo") +
                  "-" +
                  name +
                  "-" +
                  index +
                  ", " +
                  color +
                  ")"
                }
              />
            ))}
          </linearGradient>
        ))}
      </defs>
      {paths.map(({ geometry, gradient }) => (
        <path key={gradient} fill={`url(#${id(gradient)})`} d={geometry} />
      ))}
    </svg>
  );
}
