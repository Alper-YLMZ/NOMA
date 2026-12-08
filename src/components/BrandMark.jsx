import { useId } from "react";
import artwork from "../../public/assets/noma-mark.svg?raw";

// Keep the app, favicon and Windows exports on the same vector geometry.
const mark = new DOMParser().parseFromString(
  artwork,
  "image/svg+xml",
).documentElement;
const gradients = [...mark.querySelectorAll("linearGradient")].map(
  (gradient) => ({
    name: gradient.id,
    coordinates: Object.fromEntries(
      ["x1", "x2", "y1", "y2"].map((key) => [key, gradient.getAttribute(key)]),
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

export function BrandMark({ className = "", title = "" }) {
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
                style={{ stopColor: `var(--logo-${name}-${index}, ${color})` }}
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
