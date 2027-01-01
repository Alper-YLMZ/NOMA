import { tr } from "../lib/i18n.js";
import { useEffect, useId, useRef, useState } from "react";
import { CaretDown, Check } from "@phosphor-icons/react";
import { BrandMark } from "./BrandMark.jsx";

export function SpaceSwitcher({ studio = false, disabled = false, onSelect }) {
  const spaces = [
    ["chat", "NOMA", tr("Assistant personnel", "Personal assistant")],
    ["studio", "NOMA Studio", tr("Création et code", "Build and code")],
  ];

  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const fromPointer = useRef(false);
  const options = useRef([]);
  const menuId = useId();
  const selected = studio ? 1 : 0;
  useEffect(() => {
    if (!open) return;
    if (disabled) {
      setOpen(false);
      return;
    }
    if (!fromPointer.current)
      options.current[selected]?.focus({ preventScroll: true });
    fromPointer.current = false;
    function outside(e) {
      if (!root.current?.contains(e.target)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open, selected, disabled]);

  function navigate(e) {
    if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
      trigger.current.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    if (!open) return setOpen(true);
    const focused = options.current.indexOf(document.activeElement);
    const pos = focused < 0 ? selected : focused;
    const next =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? spaces.length - 1
          : (pos + (e.key === "ArrowUp" ? -1 : 1) + spaces.length) %
            spaces.length;
    options.current[next]?.focus();
  }

  return (
    <div
      className="space-switcher"
      ref={root}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={navigate}
    >
      <button
        className="brand"
        type="button"
        ref={trigger}
        disabled={disabled}
        aria-label={tr("Changer d’espace", "Switch workspace")}
        title={
          spaces[selected][1] + tr(" · Changer d’espace", " · Switch workspace")
        }
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        aria-expanded={open}
        onClick={(event) => {
          fromPointer.current = !open && event.detail > 0;
          setOpen(!open);
        }}
      >
        <BrandMark studio={studio} />
        <span>{spaces[selected][1]}</span>
        <CaretDown className="space-chevron" size={14} weight="bold" />
      </button>
      {open && (
        <div
          className="space-options"
          id={menuId}
          role="menu"
          aria-label={tr("Espaces", "Workspaces")}
        >
          {spaces.map(([key, label, description], index) => (
            <button
              type="button"
              role="menuitemradio"
              tabIndex={index === selected ? 0 : -1}
              ref={(node) => {
                options.current[index] = node;
              }}
              key={key}
              aria-checked={index === selected}
              aria-label={label}
              onClick={() => {
                setOpen(false);
                trigger.current.focus();
                if (index !== selected) onSelect(key);
              }}
            >
              <BrandMark studio={key === "studio"} />
              <span>
                <strong>{label}</strong>
                <small>{description}</small>
              </span>
              {index === selected && <Check size={16} weight="bold" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
