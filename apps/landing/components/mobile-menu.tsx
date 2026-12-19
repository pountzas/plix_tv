"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { createPortal } from "react-dom";
import { NAV_LINKS } from "./constants";
import { PlixLogo } from "./plix-logo";

export function MobileMenu() {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const close = useCallback(() => {
    setOpen(false);
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
      }
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [close, open]);

  const overlay = open ? (
      <div className="fixed inset-0 z-50 flex flex-col bg-landing-bg/95 md:hidden">
        <div className="flex h-16 items-center justify-between border-b border-landing-border px-5">
          <div className="flex items-center gap-2 font-semibold">
            <PlixLogo />
            <span>Plix TV</span>
          </div>
          <button
            type="button"
            className="flex h-11 w-11 items-center justify-center rounded-lg border border-landing-border"
            aria-expanded
            aria-controls={panelId}
            onClick={close}
          >
            <span className="sr-only">Close menu</span>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
              <path
                d="M5 5l10 10M15 5L5 15"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            </svg>
          </button>
        </div>
        <nav id={panelId} className="flex flex-1 flex-col px-5 pt-2">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="flex h-14 items-center border-b border-landing-border text-base font-medium"
              {...(link.external
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
              onClick={close}
            >
              {link.label}
            </a>
          ))}
          <a
            href="#downloads"
            className="landing-cta mt-6 w-full text-center"
            onClick={close}
          >
            Download apps
          </a>
        </nav>
      </div>
    ) : null;

  return (
    <div className="flex items-center md:hidden">
      <button
        type="button"
        className="flex h-11 w-11 items-center justify-center rounded-lg border border-landing-border text-landing-text"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => {
          setOpen((value) => !value);
        }}
      >
        <span className="sr-only">{open ? "Close menu" : "Open menu"}</span>
        {open ? (
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
            <path
              d="M5 5l10 10M15 5L5 15"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        ) : (
          <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden>
            <path
              d="M3 5h14M3 10h14M3 15h14"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
          </svg>
        )}
      </button>

      {overlay && typeof document !== "undefined"
        ? createPortal(overlay, document.body)
        : null}
    </div>
  );
}