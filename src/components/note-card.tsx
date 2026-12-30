"use client";
import { useState } from "react";
import { AlertTriangle, Brain, ChevronDown, Lightbulb, Zap } from "lucide-react";
import { Diagram } from "@/components/diagram";
import type { Diagram as Spec } from "@/lib/diagram";

export type NoteData = {
  concepts: { title: string; body: string; example?: string; diagram: Spec | null }[];
  shortcuts: { title: string; trick: string; why?: string; example?: string; diagram: Spec | null }[];
  remember: string[];
  traps: string[];
};

type Tab = "shortcuts" | "remember" | "concepts" | "traps";

/**
 * One topic's revision card, split into small tabs so only one kind of note is on screen at a time.
 * Every panel stays in the page (hidden), so printing shows the whole card.
 */
export function NoteCard({ data, expanded = false }: { data: NoteData; expanded?: boolean }) {
  const tabs = (
    [
      { key: "shortcuts", label: "Shortcuts", icon: Zap, n: data.shortcuts.length },
      { key: "remember", label: "Remember", icon: Brain, n: data.remember.length },
      { key: "concepts", label: "Key ideas", icon: Lightbulb, n: data.concepts.length },
      { key: "traps", label: "Traps", icon: AlertTriangle, n: data.traps.length },
    ] as const
  ).filter((t) => t.n > 0);
  const [tab, setTab] = useState<Tab>(tabs[0]?.key ?? "shortcuts");
  const [open, setOpen] = useState(0);
  const show = (k: Tab) => `pn-nc-panel${expanded || tab === k ? "" : " is-hidden"}`;

  return (
    <div className="pn-nc">
      {!expanded && (
        <div className="pn-nc-tabs pn-no-print" role="tablist">
          {tabs.map((t) => (
            <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`${tab === t.key ? "on" : ""} ${t.key}`} onClick={() => setTab(t.key)}>
              <t.icon size={15} /> {t.label} <span>{t.n}</span>
            </button>
          ))}
        </div>
      )}

      {data.shortcuts.length > 0 && (
        <section className={show("shortcuts")}>
          <h4 className="pn-nc-print-title"><Zap size={15} /> Shortcuts</h4>
          <div className="pn-nc-tricks">
            {data.shortcuts.map((s, i) => (
              <article key={i} className="pn-nc-trick">
                <b>{s.title}</b>
                <p>{s.trick}</p>
                {s.why && (
                  <p className="pn-nc-why">
                    <b>Why:</b> {s.why}
                  </p>
                )}
                {s.example && <small>e.g. {s.example}</small>}
                {s.diagram && <Diagram spec={s.diagram} compact />}
              </article>
            ))}
          </div>
        </section>
      )}

      {data.remember.length > 0 && (
        <section className={show("remember")}>
          <h4 className="pn-nc-print-title"><Brain size={15} /> Remember</h4>
          <ol className="pn-nc-remember">
            {data.remember.map((r, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                <p>{r}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {data.concepts.length > 0 && (
        <section className={show("concepts")}>
          <h4 className="pn-nc-print-title"><Lightbulb size={15} /> Key ideas</h4>
          <div className="pn-nc-ideas">
            {data.concepts.map((c, i) => {
              const isOpen = expanded || open === i;
              return (
                <div key={i} className={`pn-nc-idea${isOpen ? " open" : ""}`}>
                  <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen}>
                    <span>{c.title}</span>
                    <ChevronDown size={16} className="pn-no-print" />
                  </button>
                  <div className={`pn-nc-idea-body${isOpen ? "" : " is-hidden"}`}>
                    <p>{c.body}</p>
                    {c.example && <small>e.g. {c.example}</small>}
                    {c.diagram && <Diagram spec={c.diagram} compact />}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {data.traps.length > 0 && (
        <section className={show("traps")}>
          <h4 className="pn-nc-print-title"><AlertTriangle size={15} /> Avoid these traps</h4>
          <ul className="pn-nc-traps">
            {data.traps.map((t, i) => (
              <li key={i}>
                <AlertTriangle size={15} />
                <p>{t}</p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
