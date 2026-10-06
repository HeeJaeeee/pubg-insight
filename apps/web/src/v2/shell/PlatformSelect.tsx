"use client";

import { useTranslations } from "@/i18n/useTranslations";



import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";

import { PLATFORMS, platformOption } from "@/v2/shell/platforms";
import styles from "@/v2/shell/platformSelect.module.css";

export interface PlatformSelectProps {
  id: string;
  /** id of the visible or sr-only element that names the control ("플랫폼"). */
  labelId: string;
  value: string;
  onChange: (value: string) => void;
  className?: string;
}

function Mark({ src }: { src: string }) {
  return <span className={styles.mark} style={{ "--v2-mark": `url("${src}")` } as CSSProperties} aria-hidden="true" />;
}

/**
 * Select-only combobox (WAI-ARIA APG pattern) so each platform can show its mark.
 * Focus stays on the combobox; the listbox renders in the top layer (Popover API) so it
 * escapes clip-path containers and modal dialogs.
 */
export function PlatformSelect({ id, labelId, value, onChange, className }: PlatformSelectProps) {
    const t = useTranslations();
  const listId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(() => Math.max(0, PLATFORMS.findIndex((p) => p.value === value)));
  const current = platformOption(value);

  const place = useCallback(() => {
    const t = trigger.current?.getBoundingClientRect();
    const l = list.current;
    if (!t || !l) return;
    l.style.top = `${Math.round(t.bottom + 4)}px`;
    l.style.left = `${Math.round(t.left)}px`;
    l.style.minWidth = `${Math.round(t.width)}px`;
  }, []);

  const show = useCallback(() => {
    setActive(Math.max(0, PLATFORMS.findIndex((p) => p.value === value)));
    setOpen(true);
  }, [value]);
  const hide = useCallback((refocus = false) => {
    setOpen(false);
    if (refocus) trigger.current?.focus();
  }, []);

  useEffect(() => {
    const l = list.current;
    if (!l) return;
    if (open) {
      place();
      if (!l.matches(":popover-open")) l.showPopover?.();
    } else if (l.matches(":popover-open")) {
      l.hidePopover?.();
    }
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: PointerEvent) => {
      const target = e.target as Node;
      if (!trigger.current?.contains(target) && !list.current?.contains(target)) hide();
    };
    const onViewport = () => hide();
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("resize", onViewport);
    window.addEventListener("scroll", onViewport, true);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("resize", onViewport);
      window.removeEventListener("scroll", onViewport, true);
    };
  }, [open, hide]);

  function choose(index: number) {
    const option = PLATFORMS[index];
    if (option) onChange(option.value);
    hide(true);
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = PLATFORMS.length - 1;
    const move = (next: number) => {
      e.preventDefault();
      if (!open) show();
      setActive(Math.min(last, Math.max(0, next)));
    };
    switch (e.key) {
      case "ArrowDown":
        return open ? move(active + 1) : move(active);
      case "ArrowUp":
        return open ? move(active - 1) : move(active);
      case "Home":
        return move(0);
      case "End":
        return move(last);
      case "Enter":
      case " ":
        e.preventDefault();
        if (open) choose(active);
        else show();
        return;
      case "Escape":
        if (open) {
          // keep Escape from also closing an enclosing <dialog>
          e.preventDefault();
          e.stopPropagation();
          hide();
        }
        return;
      case "Tab":
        if (open) choose(active);
        return;
      default: {
        // type-ahead on the first letter
        if (e.key.length === 1) {
          const i = PLATFORMS.findIndex((p) => p.label.toLowerCase().startsWith(e.key.toLowerCase()));
          if (i >= 0) move(i);
        }
      }
    }
  }

  return (
    <>
      <button
        ref={trigger}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={labelId}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        className={`${styles.trigger} ${className ?? ""}`}
        onClick={() => (open ? hide() : show())}
        onKeyDown={onKeyDown}
      >
        <Mark src={current.mark} />
        <span className={styles.label}>{t(current.label)}</span>
      </button>
      <ul ref={list} id={listId} role="listbox" aria-labelledby={labelId} popover="manual" className={styles.list}>
        {PLATFORMS.map((p, i) => (
          <li
            key={p.value}
            id={`${listId}-${i}`}
            role="option"
            aria-selected={p.value === value}
            data-active={open && i === active ? "" : undefined}
            className={styles.option}
            onPointerDown={(e) => e.preventDefault() /* keep focus on the combobox */}
            onPointerEnter={() => setActive(i)}
            onClick={() => choose(i)}
          >
            <Mark src={p.mark} />
            <span>{t(p.label)}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
