"use client";
import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { Star, X } from "lucide-react";

/**
 * A short, happy pop-up: confetti, stars and a kind message. Used when a topic is completed.
 * Closes with the button, the ✕, Escape, or a click outside.
 */
export function Celebrate({
  open,
  onClose,
  emoji = "🎉",
  title,
  children,
  stars = 3,
  action,
}: {
  open: boolean;
  onClose: () => void;
  emoji?: string;
  title: string;
  children?: ReactNode;
  stars?: number;
  action?: { href: string; label: string };
}) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="pn-celebrate" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="pn-confetti" aria-hidden="true">
        {Array.from({ length: 36 }, (_, i) => (
          <i key={i} style={{ left: `${(i * 29) % 100}%`, animationDelay: `${(i % 9) * 0.1}s` }} />
        ))}
      </div>
      <div className="pn-celebrate-card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="pn-celebrate-x" aria-label="Close" onClick={onClose}>
          <X size={16} />
        </button>
        <div className="pn-celebrate-emoji">{emoji}</div>
        <div className="pn-stars" aria-label={`${stars} of 3 stars`}>
          {[0, 1, 2].map((i) => (
            <Star key={i} size={30} className={i < stars ? "on" : ""} style={{ animationDelay: `${0.25 + i * 0.18}s` }} />
          ))}
        </div>
        <h2>{title}</h2>
        {children && <div className="pn-celebrate-body">{children}</div>}
        <div className="pn-row pn-celebrate-actions">
          {action && (
            <Link href={action.href} className="pn-btn pn-btn-primary">
              {action.label}
            </Link>
          )}
          <button type="button" className={`pn-btn ${action ? "pn-btn-ghost" : "pn-btn-primary"}`} onClick={onClose}>
            {action ? "Stay here" : "Thanks!"}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Opens once on mount: for pages that arrive already celebrating (e.g. a result that completed a topic). */
export function CelebrateOnLoad(props: Omit<Parameters<typeof Celebrate>[0], "open" | "onClose">) {
  const [open, setOpen] = useState(true);
  return <Celebrate {...props} open={open} onClose={() => setOpen(false)} />;
}

/** A small message that slides in and fades after a few seconds. */
export function Toast({ message, onDone }: { message: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 4500);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className="pn-toast" role="status">
      {message}
    </div>
  );
}
