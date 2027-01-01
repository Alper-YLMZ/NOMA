import { tr } from "../lib/i18n.js";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { CaretDown, CheckCircle } from "@phosphor-icons/react";
import { MODES } from "../lib/reasoningModes.js";

export function ReasoningPicker({ value, disabled, onChange }) {
  const id = useId();
  const root = useRef(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const items = useRef([]);
  const [open, setOpen] = useState(false);
  const selected = Math.max(
    0,
    MODES.findIndex((item) => item.id === value),
  );
  const { name, icon: Icon } = MODES[selected];

  useLayoutEffect(() => {
    if (!open) return;
    if (disabled) {
      setOpen(false);
      return;
    }
    const panel = menu.current;
    const button = trigger.current;
    const composer = button.closest(".composer");
    function place() {
      const box = button.getBoundingClientRect();
      const margin = 10;
      const gap = 8;
      // Leave the entire draft readable whenever there is room above it.
      const draftTop = composer?.getBoundingClientRect().top;
      const above =
        draftTop >= panel.scrollHeight + margin + gap + 2 ? draftTop : box.top;
      const below = window.innerHeight - box.bottom;
      const up = above >= below;
      const room = Math.max(0, (up ? above : below) - margin - gap);
      panel.dataset.side = up ? "above" : "below";
      panel.style.maxHeight = room + "px";
      panel.style.left =
        Math.max(
          margin,
          Math.min(box.left, window.innerWidth - panel.offsetWidth - margin),
        ) + "px";
      panel.style.top = up ? "auto" : box.bottom + gap + "px";
      panel.style.bottom = up
        ? window.innerHeight - above + gap + "px"
        : "auto";
    }
    function outside(event) {
      if (!root.current?.contains(event.target)) setOpen(false);
    }
    place();
    items.current[selected]?.focus({ preventScroll: true });
    if (panel.scrollHeight > panel.clientHeight)
      items.current[selected]?.scrollIntoView({ block: "nearest" });
    const observer = new ResizeObserver(place);
    observer.observe(composer || button);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", outside);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", outside);
    };
  }, [open, selected, disabled]);

  function close() {
    setOpen(false);
    trigger.current?.focus({ preventScroll: true });
  }

  function navigate(event) {
    const { key } = event;
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (open && key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (open && key === "Tab") {
      close();
      return;
    }
    const direction = key === "ArrowUp" ? -1 : key === "ArrowDown" ? 1 : 0;
    if (!open) {
      if (direction) {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    const current = items.current.indexOf(document.activeElement);
    let next;
    if (direction) next = (current + direction + MODES.length) % MODES.length;
    else if (key === "Home") next = 0;
    else if (key === "End") next = MODES.length - 1;
    else if (/^[a-z]$/i.test(key)) {
      for (let i = 1; i <= MODES.length; i++) {
        const pos = (current + i) % MODES.length;
        if (MODES[pos].name.toLowerCase().startsWith(key.toLowerCase())) {
          next = pos;
          break;
        }
      }
    }
    if (next !== undefined) {
      event.preventDefault();
      items.current[next]?.focus();
    }
  }

  return (
    <div
      className="mode-select"
      ref={root}
      onKeyDown={navigate}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={trigger}
        type="button"
        className="reasoning-trigger"
        aria-label={`${tr("Niveau de réflexion", "Reasoning level")}, ${name}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        disabled={disabled}
        onClick={() => setOpen(!open)}
      >
        <Icon weight="duotone" aria-hidden="true" />
        <span>{name}</span>
        <CaretDown
          className="reasoning-caret"
          weight="bold"
          aria-hidden="true"
        />
      </button>
      {open && (
        <div
          className="reasoning-menu"
          id={id}
          role="menu"
          aria-label={tr("Niveau de réflexion", "Reasoning level")}
          ref={menu}
        >
          <div className="reasoning-heading" aria-hidden="true">
            {tr("Niveau de réflexion", "Reasoning level")}
          </div>
          {MODES.map(({ id: key, name, detail, icon: Glyph }, index) => (
            <button
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              className="reasoning-choice"
              key={key}
              data-mode={key}
              aria-checked={index === selected}
              aria-label={name}
              aria-describedby={id + "-" + key}
              ref={(node) => {
                items.current[index] = node;
              }}
              onClick={() => {
                if (index !== selected) onChange(key);
                close();
              }}
            >
              <span className="reasoning-glyph" aria-hidden="true">
                <Glyph weight="duotone" />
              </span>
              <span className="reasoning-copy">
                <strong>{name}</strong>
                <small id={id + "-" + key}>{detail}</small>
              </span>
              {index === selected && (
                <CheckCircle
                  weight="fill"
                  className="reasoning-check"
                  aria-hidden="true"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
