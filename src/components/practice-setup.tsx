"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";

type Counts = { easy: number; medium: number; hard: number; ai: number };

const PRESETS = [
  { key: "learn", emoji: "🐢", label: "Learning pace", detail: "90 sec per question", secs: 90 },
  { key: "speed", emoji: "🏃", label: "Speed builder", detail: "60 sec per question", secs: 60 },
  { key: "exam", emoji: "⚡", label: "Exam pace", detail: "35 sec per question", secs: 35 },
];

function Chips<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="pn-chips">
      {options.map((o) => (
        <button type="button" key={String(o.v)} className={`pn-chip ${value === o.v ? "on" : ""}`} onClick={() => onChange(o.v)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function PracticeSetup({ chapterId, title, counts }: { chapterId: string; title: string; counts: Counts }) {
  const router = useRouter();
  const [count, setCount] = useState(10);
  const [preset, setPreset] = useState("learn");
  const [minutes, setMinutes] = useState(15);
  const [difficulty, setDifficulty] = useState("mixed");
  const [source, setSource] = useState("mixed");
  const [penalty, setPenalty] = useState(0.25);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const total = counts.easy + counts.medium + counts.hard;
  const available = difficulty === "mixed" ? total : counts[difficulty as "easy" | "medium" | "hard"];

  function choosePreset(key: string, n = count) {
    setPreset(key);
    const p = PRESETS.find((x) => x.key === key);
    if (p) setMinutes(Math.max(1, Math.ceil((p.secs * n) / 60)));
  }

  async function start() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/quiz/start", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          chapter_ids: [chapterId],
          settings: { title: `${title} · Practice`, question_count: count, time_limit_minutes: minutes, difficulty, source_type: source, negative_marking: penalty },
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Could not start practice");
      router.push(`/quiz/${result.id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not start practice");
      setBusy(false);
    }
  }

  return (
    <div className="pn-setup">
      <header>
        <p className="pn-kicker">Set up your practice</p>
        <h1>{title}</h1>
        <p className="pn-sub">
          {total} questions in the bank · {counts.easy} easy · {counts.medium} medium · {counts.hard} hard
        </p>
      </header>

      <div className="pn-card">
        <h3>1. Pick your pace</h3>
        <div className="pn-modes">
          {PRESETS.map((p) => (
            <button type="button" key={p.key} className={`pn-mode ${preset === p.key ? "selected" : ""}`} onClick={() => choosePreset(p.key)}>
              <span>{p.emoji}</span>
              <b>{p.label}</b>
              <small>{p.detail}</small>
            </button>
          ))}
        </div>
        <div className="pn-setting">
          <span>Timer</span>
          <Chips
            value={minutes}
            options={[3, 5, 6, 10, 15, 20, 30].map((m) => ({ v: m, label: `${m} min` }))}
            onChange={(m) => {
              setMinutes(m);
              setPreset("custom");
            }}
          />
        </div>
      </div>

      <div className="pn-card">
        <h3>2. Choose questions</h3>
        <div className="pn-setting">
          <span>How many</span>
          <Chips
            value={count}
            options={[5, 10, 15, 20].map((n) => ({ v: n, label: `${n}` }))}
            onChange={(n) => {
              setCount(n);
              if (preset !== "custom") choosePreset(preset, n);
            }}
          />
        </div>
        <div className="pn-setting">
          <span>Difficulty</span>
          <Chips
            value={difficulty}
            options={[
              { v: "mixed", label: "Mixed" },
              { v: "easy", label: "🟢 Easy" },
              { v: "medium", label: "🟡 Medium" },
              { v: "hard", label: "🔴 Hard" },
            ]}
            onChange={setDifficulty}
          />
        </div>
        <div className="pn-setting">
          <span>Questions from</span>
          <Chips
            value={source}
            options={[
              { v: "mixed", label: "Everything" },
              { v: "practice", label: "Core set" },
              { v: "pyq", label: "Previous years" },
            ]}
            onChange={setSource}
          />
        </div>
        <div className="pn-setting">
          <span>Negative marking</span>
          <Chips
            value={penalty}
            options={[
              { v: 0, label: "Off" },
              { v: 0.25, label: "−0.25 (exam style)" },
            ]}
            onChange={setPenalty}
          />
        </div>
        {available < count && (
          <p className="pn-note">
            Only {available} questions match. You&apos;ll get {available}. Get fresh questions from the topic page.
          </p>
        )}
      </div>

      <div className="pn-start-bar">
        <span>
          <b>{Math.min(count, available)} questions</b> · {minutes} min · {difficulty} · {penalty ? "−0.25 per wrong" : "no negative"}
        </span>
        <button type="button" className="pn-btn pn-btn-primary pn-btn-lg" disabled={busy || !available} onClick={() => void start()}>
          <Play size={17} /> {busy ? "Starting…" : "Start practice"}
        </button>
      </div>
      {error && <p className="pn-error">{error}</p>}
    </div>
  );
}
