// Generates src/app/pn-dark.css: the dark theme, derived from the light design in src/app/pn.css.
// Usage: node scripts/gen-dark-css.mjs   (run again after changing colours in pn.css)
//
// Every colour in pn.css is mapped for a dark background, keeping its hue:
//   light backgrounds/tints → dark surfaces, dark text → light text, light borders → dark lines.
// Saturated accent colours (buttons, badges, chart colours) stay as they are.
// Theme variables (--pn-bg, --pn-ink …) are set by hand in BASE below.
import { readFileSync, writeFileSync } from "node:fs";
import postcss from "postcss";

const SRC = new URL("../src/app/pn.css", import.meta.url);
const OUT = new URL("../src/app/pn-dark.css", import.meta.url);
const D = '[data-theme="dark"]';

const BASE = `${D}{color-scheme:dark;--pn-primary:#7468f5;--pn-primary-dark:#c4beff;--pn-primary-soft:#272450;--pn-bg:#0f1119;--pn-card:#171a25;--pn-ink:#e7e9f3;--pn-muted:#9aa0b8;--pn-line:#2a2e3e;--pn-track:#252a3a;--pn-green:#34d277;--pn-green-soft:#11291c;--pn-amber:#fbbf24;--pn-amber-soft:#2e2510;--pn-coral:#f87171;--pn-coral-soft:#341b1d;--pn-shadow:0 1px 2px rgba(0,0,0,.35),0 4px 16px rgba(0,0,0,.3)}
${D} body{background:var(--pn-bg);color:var(--pn-ink)}
${D} .dg-svg{background:#f4f4fa;border-radius:12px;padding:6px}
${D} img{opacity:.92}
`;

// SVG diagram text sits on the light diagram panel, and the sign-in story panel is purple in both themes: both keep their colours.
const SKIP_SELECTOR = /\.dg-(seat|muted|tiny|label|compass)\b|\.pn-auth/;

function hexToRgb(h) {
  h = h.slice(1);
  if (h.length === 3) h = [...h].map((c) => c + c).join("");
  const n = parseInt(h.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hslToHex(h, s, l) {
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return "#" + [f(0), f(8), f(4)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

/** Maps one colour for its role: "bg" (surfaces), "text", or "line" (borders). Returns null to keep it. */
function mapColor(hex, role) {
  const [h, s, l] = rgbToHsl(hexToRgb(hex));
  const low = hex.toLowerCase();
  if (role === "bg") {
    if (low === "#fff" || low === "#ffffff") return "var(--pn-card)";
    if (l >= 0.9) return hslToHex(h, Math.min(s, 0.45), 0.12 + (1 - l) * 0.9); // tints → dark tinted surfaces
    if (l >= 0.75) return hslToHex(h, Math.min(s, 0.5), 0.2 + (1 - l) * 0.3); // soft badges → deeper tints
    return null; // accents stay
  }
  if (role === "text") {
    if (low === "#fff" || low === "#ffffff") return null;
    if (l <= 0.3) return hslToHex(h, Math.min(s, 0.3), 0.88 - l * 0.4); // dark ink → light ink
    if (l <= 0.56) return hslToHex(h, Math.min(s, 0.85), 0.72); // deep accent text → brighter
    if (l >= 0.9) return null;
    return null;
  }
  // lines
  if (l >= 0.75) return hslToHex(h, Math.min(s, 0.4), 0.2 + (1 - l) * 0.35);
  if (l <= 0.3) return hslToHex(h, Math.min(s, 0.3), 0.75);
  return null;
}

function roleOf(prop) {
  if (prop.startsWith("--")) return /soft|bg|tint/.test(prop) ? "bg" : /ink|text/.test(prop) ? "text" : null;
  if (prop === "background" || prop === "background-color" || prop === "background-image" || prop === "fill") return "bg";
  if (prop === "color" || prop === "-webkit-text-fill-color") return "text";
  if (prop.startsWith("border") || prop.startsWith("outline") || prop === "stroke" || prop === "text-decoration-color" || prop === "column-rule") return "line";
  return null;
}

const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g;
const HAS_HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/;
const root = postcss.parse(readFileSync(SRC, "utf8"));
const out = [];
let changed = 0;

// A property set again by a later rule with the same selector (in the same @media) is overridden in the light
// theme, so the dark theme must not bring the earlier value back.
const context = (rule) => {
  let c = "";
  for (let p = rule.parent; p && p.type === "atrule"; p = p.parent) c = `@${p.name} ${p.params}|${c}`;
  return c;
};
const lastDecl = new Map();
root.walkRules((rule) => {
  const ctx = context(rule);
  for (const sel of rule.selector.split(",").map((x) => x.trim()))
    rule.walkDecls((d) => lastDecl.set(`${ctx}${sel}|${d.prop}`, d));
});
const isLast = (rule, d) => rule.selector.split(",").map((x) => x.trim()).every((sel) => lastDecl.get(`${context(rule)}${sel}|${d.prop}`) === d);

function prefix(selector) {
  return selector
    .split(",")
    .map((s) => s.trim())
    .map((s) => (s.startsWith(":root") ? s.replace(":root", D) : s === "html" || s === "body" ? `${D} ${s}` : `${D} ${s}`))
    .join(",");
}

root.walkRules((rule) => {
  // Skip print styles, keyframes and diagram text.
  for (let p = rule.parent; p; p = p.parent) {
    if (p.type === "atrule" && (p.name === "keyframes" || /print/.test(p.params))) return;
  }
  if (rule.selector.startsWith(":root") || SKIP_SELECTOR.test(rule.selector)) return;
  const decls = [];
  rule.walkDecls((d) => {
    const role = roleOf(d.prop);
    if (!role || !HAS_HEX.test(d.value) || !isLast(rule, d)) return;
    HEX.lastIndex = 0;
    let any = false;
    const value = d.value.replace(HEX, (m) => {
      const r = mapColor(m, role);
      if (r) any = true;
      return r ?? m;
    });
    if (any) decls.push(`${d.prop}:${value}${d.important ? "!important" : ""}`);
  });
  if (!decls.length) return;
  changed += decls.length;
  let css = `${prefix(rule.selector)}{${decls.join(";")}}`;
  for (let p = rule.parent; p && p.type === "atrule"; p = p.parent) css = `@${p.name} ${p.params}{${css}}`;
  out.push(css);
});

writeFileSync(OUT, `/* Generated by scripts/gen-dark-css.mjs from pn.css — do not edit by hand. */\n${BASE}${out.join("\n")}\n`);
console.log(`pn-dark.css written: ${out.length} rules, ${changed} colours mapped.`);
