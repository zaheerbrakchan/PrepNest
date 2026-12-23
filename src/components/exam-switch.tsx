"use client";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Check, ChevronDown, GraduationCap } from "lucide-react";

type Family = { key: string; short: string; tracks: { key: string; label: string }[] };

/**
 * The exam menu at the top right. Every learner can prepare for every exam; the choice
 * only decides what the app focuses on (home, learn, mocks, revision, results).
 */
export function ExamSwitch({ exam, families }: { exam: string; families: Family[] }) {
  const router = useRouter();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);
  const family = families.find((f) => f.tracks.some((t) => t.key === exam)) ?? families[0];
  const track = family.tracks.find((t) => t.key === exam) ?? family.tracks[0];

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  function pick(key: string) {
    setOpen(false);
    if (key === exam) return;
    start(async () => {
      await fetch("/api/exam", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ exam: key }) });
      // Pages that belong to one particular topic or test go back to the overview of the new exam.
      if (/^\/(chapters|quiz|practice|write|history\/)/.test(path) || /^\/subjects\/.+/.test(path)) router.push("/dashboard");
      router.refresh();
    });
  }

  return (
    <div className={`pn-exam-menu ${pending ? "busy" : ""}`} ref={box}>
      <button type="button" className="pn-exam-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <GraduationCap size={18} />
        <span>
          <small>Preparing for</small>
          <b>
            {family.short} · {track.label}
          </b>
        </span>
        <ChevronDown size={16} className="chev" />
      </button>
      {open && (
        <div className="pn-exam-list" role="menu">
          {families.map((f) => (
            <div key={f.key} className="pn-exam-group">
              <p>{f.short}</p>
              {f.tracks.map((t) => (
                <button key={t.key} type="button" role="menuitemradio" aria-checked={t.key === exam} className={t.key === exam ? "on" : ""} onClick={() => pick(t.key)}>
                  <span>{t.label}</span>
                  {t.key === exam && <Check size={16} />}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
