import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import { z } from "zod";
import { db } from "@/lib/db";
import { diagramFor, diagramTypesFor } from "@/lib/diagram";

// A small, low-cost model by default. Change it with OPENAI_MODEL in .env.local (e.g. gpt-5.4-nano to spend even less).
export const AI_MODEL = process.env.OPENAI_MODEL || "gpt-5.4-mini";
/** AI requests one learner may make in any 24 hours. */
export const DAILY_LIMIT = Number(process.env.PREPNEST_AI_DAILY_LIMIT || 50);
/** AI requests the whole app may make in any 24 hours, however many accounts exist: a hard ceiling on your OpenAI bill. */
const APP_DAILY_LIMIT = Number(process.env.PREPNEST_AI_APP_DAILY_LIMIT || 1000);
const LIMIT_REACHED = "Today's question-asking limit is reached. You can ask the tutor again tomorrow. Everything else in the app works as usual.";

export function aiEnabled() {
  return Boolean(process.env.OPENAI_API_KEY);
}

export class AiError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

let client: OpenAI | null = null;
function openai() {
  if (!aiEnabled()) throw new AiError("This isn't switched on yet. It will be available soon.", 503);
  client ??= new OpenAI();
  return client;
}

/**
 * Counts one AI request against the learner's and the app's daily limits, and records it, BEFORE the AI is called.
 * Checking and recording happen under one lock, so many requests sent at once cannot slip past the limit.
 * A request counts even if the AI call then fails (it may already have used tokens).
 */
export async function reserveAi(userId: string, kind: string, ref: string, request: string | null = null) {
  if (!aiEnabled()) throw new AiError("This isn't switched on yet. It will be available soon.", 503);
  const client = await db.connect();
  try {
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(hashtext('prepnest-ai-quota'))");
    const { rows } = await client.query(
      `select count(*) filter(where user_id=$1)::int mine,count(*)::int everyone
       from prepnest.ai_explanations where created_at > now() - interval '1 day'`,
      [userId],
    );
    // One plain message for both limits; learners never see the word "AI".
    if (rows[0].mine >= DAILY_LIMIT || rows[0].everyone >= APP_DAILY_LIMIT) throw new AiError(LIMIT_REACHED, 429);
    const { rows: saved } = await client.query(
      "insert into prepnest.ai_explanations(user_id,kind,ref,request,response,model) values($1,$2,$3,$4,null,$5) returning id",
      [userId, kind, ref, request, AI_MODEL],
    );
    await client.query("commit");
    return saved[0].id as string;
  } catch (e) {
    await client.query("rollback").catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/** Ladakh SSB topics ("lsb-…") use 4 options at SSC level; RBI Grade A ("rga-…") and bank topics use 5. */
function styleFor(slugs: string | string[]) {
  const list = ([] as string[]).concat(slugs);
  if (list.some((s) => s.startsWith("lsb-"))) return { n: 4, exam: "Ladakh SSB (LSSSSB) Graduate-level Paper-I, at SSC CGL Tier-1 level" };
  if (list.some((s) => s.startsWith("rga-"))) return { n: 5, exam: "RBI Grade A (General) Phase I Paper I, at RBI Grade B Phase I level" };
  return { n: 5, exam: "J&K Bank PO / IBPS PO prelims" };
}
const wellFormed = (q: { prompt: string; options: string[]; answer: string }, n: number) =>
  q.prompt.trim() && q.options.length === n && new Set(q.options.map((o) => o.trim().toLowerCase())).size === n && "ABCDE".indexOf(q.answer) < n;

const TUTOR = `You are a warm, patient tutor in PrepNest, helping Indian learners prepare for competitive exams: the J&K Bank PO (IBPS PO pattern), the RBI Grade A (General) officer exam (Phase I: reasoning, quantitative aptitude and data interpretation, English, banking and economy awareness; Paper II: essays and précis) and the Ladakh SSB Graduate-level Paper-I (reasoning, general awareness, maths and English).
Learners may find maths or reasoning hard. Explain like a kind friend:
- Use very simple words and short sentences. Explain any term you use.
- Prefer a worked, practical example over theory. Show every calculation step.
- Where it helps, give an everyday analogy and an exam shortcut.
- Use ₹ for money.
Format with light Markdown only: short paragraphs, "## " headings, "- " bullets, "1. " numbered steps and **bold** for key words. No tables, no LaTeX.`;

// The app draws these diagram types itself (see src/lib/diagram.ts). The model returns one as a JSON string, or "".
const DIAGRAM_FORMATS: Record<string, string> = {
  venn: `Syllogism/sets: {"type":"venn","circles":[{"label":"Cats","cx":110,"cy":110,"r":60},{"label":"Animals","cx":150,"cy":100,"r":95}]} on a 320x200 canvas. "All A are B" = A fully inside B; "Some" = overlapping; "No" = separate; "dashed":true = possibility.`,
  circle: `Circular seating: {"type":"circle","seats":["A","B","C","D"],"facing":"center"} (seats clockwise from the top).`,
  row: `Linear seating: {"type":"row","seats":["A","B","C"],"facing":"north"} (left to right).`,
  path: `Directions: {"type":"path","start":"A","end":"B","steps":[{"dir":"N","dist":5},{"dir":"E","dist":3}]}.`,
  family: `Blood relations: {"type":"family","people":[{"id":"A","label":"A","gender":"m"}],"couples":[["A","B"]],"children":[{"parents":["A","B"],"child":"C"}]}.`,
  order: `Ranking/order: {"type":"order","items":["P","Q","R"],"axis":"Tallest → Shortest"}.`,
  grid: `Puzzle table: {"type":"grid","headers":["Floor","Person"],"rows":[["3","A"],["2","B"]]}.`,
  geo: `Geometry figure on a 320×220 canvas (y grows downward): {"type":"geo","points":[{"id":"A","x":60,"y":180},{"id":"B","x":260,"y":180},{"id":"C","x":60,"y":40}],"segments":[{"from":"A","to":"B","label":"8 cm"},{"from":"B","to":"C"},{"from":"C","to":"A","label":"6 cm"}],"angles":[{"at":"A","from":"B","to":"C","right":true}]}. Optional circles [{cx,cy,r,label}], ellipses for solids, shade [point ids].`,
  pie: `Part of a whole: {"type":"pie","slices":[{"label":"Spent","value":60},{"label":"Saved","value":40}],"unit":"%"}.`,
  bar: `Comparison: {"type":"bar","categories":["A","B"],"series":[{"name":"Share","values":[3,5]}]}.`,
  timeline: `Dated events: {"type":"timeline","events":[{"when":"1834","label":"Zorawar Singh enters Ladakh"}]}.`,
  figures: `Shape panels (each 100×100): {"type":"figures","panels":[{"label":"Figure","items":[{"k":"text","x":50,"y":50,"t":"R"}]},{"label":"Mirror image","flip":"h","items":[{"k":"text","x":50,"y":50,"t":"R"}]}]}. Items: line, arrow, circle, rect, poly, text; flip h = mirror, v = water image.`,
};

/** Diagram instructions for one topic. Topics where a picture doesn't help get none. */
function diagramGuide(topicSlugs: string | string[]) {
  const types = [...new Set([topicSlugs].flat().flatMap((slug) => diagramTypesFor(slug)))];
  if (!types.length) return `Always return "" in "diagram_json". This topic is explained in words and numbers only, never with a diagram.`;
  return `Only if a picture really makes it clearer, also return ONE diagram as a JSON string in "diagram_json"; otherwise return "". Never draw a diagram just for decoration.
Allowed format${types.length > 1 ? "s" : ""}:
${types.map((t) => `- ${DIAGRAM_FORMATS[t]}`).join("\n")}
Any diagram may add "title" and a one-line "note". It must match the correct answer exactly.`;
}

const ExplainReply = z.object({
  explanation: z.string().describe("The simpler explanation, in light Markdown"),
  diagram_json: z.string().describe("A diagram spec as a JSON string, or empty string"),
});

function parseDiagram(topicSlug: string, raw: string) {
  if (!raw?.trim()) return null;
  try {
    return diagramFor(topicSlug, JSON.parse(raw));
  } catch {
    return null;
  }
}

function friendly(e: unknown): never {
  if (e instanceof AiError) throw e;
  if (e instanceof OpenAI.AuthenticationError) throw new AiError("This service isn't available right now. Please tell the admin.", 503);
  if (e instanceof OpenAI.RateLimitError) throw new AiError("The service is busy right now. Please try again later.", 429);
  if (e instanceof OpenAI.NotFoundError) throw new AiError("This service isn't available right now. Please tell the admin.", 503);
  if (e instanceof OpenAI.APIError) throw new AiError(`Something went wrong (${e.status}). Please try again.`, 502);
  throw new AiError("Couldn't connect. Check the internet connection.", 502);
}

export async function explainSimpler(context: string, request: string, topicSlug: string) {
  try {
    const completion = await openai().chat.completions.parse({
      model: AI_MODEL,
      max_completion_tokens: 6000,
      response_format: zodResponseFormat(ExplainReply, "simpler_explanation"),
      messages: [
        { role: "system", content: `${TUTOR}\n\n${diagramGuide(topicSlug)}` },
        {
          role: "user",
          content: `${context}\n\nThe learner says: "${request || "I don't understand this. Please explain it in a much simpler way."}"\n\nExplain again, simpler than before, with a practical example. Keep it under 300 words.`,
        },
      ],
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new AiError("Couldn't answer that. Try asking it a different way.");
    const text = message?.parsed?.explanation?.trim();
    if (!text) throw new AiError("Got an empty answer. Please try again.");
    return { text, diagram: parseDiagram(topicSlug, message?.parsed?.diagram_json ?? "") };
  } catch (e) {
    friendly(e);
  }
}

const GeneratedQuestions = z.object({
  questions: z.array(
    z.object({
      passage: z.string().describe("Shared passage/data/arrangement text, or empty string if not needed"),
      prompt: z.string(),
      options: z.array(z.string()).describe("Exactly the number of distinct options asked for"),
      answer: z.enum(["A", "B", "C", "D", "E"]),
      explanation: z.string(),
      steps: z.array(z.string()),
      shortcut: z.string().describe("Exam shortcut, or empty string"),
      difficulty: z.enum(["easy", "medium", "hard"]),
      diagram_json: z.string().describe("Diagram of the solved state as a JSON string, or empty string"),
    }),
  ),
});
export type GeneratedQuestion = z.infer<typeof GeneratedQuestions>["questions"][number];

export async function generateQuestions(topic: { subject: string; title: string; slug: string; summary: string }, difficulty: string, count: number, avoid: string[]) {
  const mix = difficulty === "mixed" ? "a mix of easy, medium and hard" : `all ${difficulty}`;
  const style = styleFor(topic.slug);
  try {
    const completion = await openai().chat.completions.parse({
      model: AI_MODEL,
      max_completion_tokens: 16000,
      response_format: zodResponseFormat(GeneratedQuestions, "practice_questions"),
      messages: [
        {
          role: "system",
          content: `${TUTOR}\n\n${diagramGuide(topic.slug)}\n\nYou write original, exam-style multiple choice questions with exactly ${style.n} options (answers A–${"ABCDE"[style.n - 1]}). Correctness is critical: solve each question yourself, check that exactly one option is correct, and make sure the steps reach that answer.`,
        },
        {
          role: "user",
          content: `Write ${count} new practice questions (${mix}) for the topic "${topic.title}" in ${topic.subject}.
Topic notes: ${topic.summary}
Match the real ${style.exam} level. Vary the position of the correct option.
Do not repeat these existing questions:\n${avoid.slice(0, 40).map((q) => `- ${q}`).join("\n")}`,
        },
      ],
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new AiError("Couldn't create questions for this topic. Try again.");
    const parsed = message?.parsed;
    if (!parsed) throw new AiError("Something went wrong. Please try again.");
    // Keep only well-formed questions.
    return parsed.questions
      .filter((q) => wellFormed(q, style.n) && q.steps.length > 0)
      .map((q) => ({ ...q, diagram: parseDiagram(topic.slug, q.diagram_json) }));
  } catch (e) {
    friendly(e);
  }
}

const MockQuestions = z.object({
  questions: z.array(
    z.object({
      topic: z.string().describe("The topic slug this question belongs to"),
      passage: z.string().describe("Shared passage/data for a set (first question of the set only), otherwise empty string"),
      prompt: z.string(),
      options: z.array(z.string()).describe("Exactly the number of distinct options asked for"),
      answer: z.enum(["A", "B", "C", "D", "E"]),
      explanation: z.string(),
      steps: z.array(z.string()),
      shortcut: z.string().describe("Exam shortcut, or empty string"),
      difficulty: z.enum(["easy", "medium", "hard"]),
      diagram_json: z.string().describe("Diagram of the solved state as a JSON string, or empty string"),
    }),
  ),
});

export type MockTopicAsk = { slug: string; title: string; notes: string; count: number };

/**
 * Writes one block of a mock paper (a few topics, or one passage-based set).
 * These questions are used only inside the learner's attempt; they are never added to the question bank.
 */
export async function generateMockQuestions(section: string, topics: MockTopicAsk[], set: boolean) {
  const total = topics.reduce((n, t) => n + t.count, 0);
  const slugs = topics.map((t) => t.slug);
  const style = styleFor(slugs);
  try {
    const completion = await openai().chat.completions.parse({
      model: AI_MODEL,
      max_completion_tokens: 16000,
      response_format: zodResponseFormat(MockQuestions, "mock_questions"),
      messages: [
        {
          role: "system",
          content: `${TUTOR}\n\n${diagramGuide(slugs)}\n\nYou write original questions for a full ${style.exam} mock test, at real exam level, with exactly ${style.n} options each (answers A–${"ABCDE"[style.n - 1]}). Correctness is critical: solve every question yourself, make sure exactly one option is correct, and that the steps reach that answer. Keep explanations short and simple.`,
        },
        {
          role: "user",
          content: `Section: ${section}. Write exactly ${total} questions:
${topics.map((t) => `- ${t.count} on "${t.title}" (set topic to "${t.slug}"). Notes: ${t.notes}`).join("\n")}
Difficulty: roughly a quarter easy, half medium, a quarter hard. Vary the position of the correct option.
${set ? "These questions form ONE set built on a single shared passage/data/arrangement. Put the full passage in the FIRST question's passage field and leave passage empty for the others." : "Each question stands alone: leave passage empty."}`,
        },
      ],
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new AiError("Couldn't write this part of the mock.");
    const parsed = message?.parsed;
    if (!parsed) throw new AiError("Something went wrong.");
    let shared = "";
    return parsed.questions
      .filter((q) => slugs.includes(q.topic) && wellFormed(q, style.n))
      .map((q) => {
        if (set) shared = q.passage.trim() || shared;
        return { ...q, passage: set ? shared : q.passage.trim(), diagram: diagramFor(q.topic, safeJson(q.diagram_json)) };
      })
      .filter((q) => !set || q.passage);
  } catch (e) {
    friendly(e);
  }
}

function safeJson(raw: string) {
  try {
    return raw?.trim() ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

/**
 * The AI coach: reads the learner's mock results and mistakes and tells them, simply, where they lose marks
 * and what to do next. The advice is shown once and not stored.
 */
export async function coachAdvice(summary: string) {
  try {
    const completion = await openai().chat.completions.create({
      model: AI_MODEL,
      max_completion_tokens: 4000,
      messages: [
        {
          role: "system",
          content: `${TUTOR}

You are now the learner's personal exam coach. From their mock test results and sample mistakes:
1. "## Where you lose marks": name their 3–4 weakest topics and, for each, the exact kind of mistake in plain words (for example "you pick the answer before checking the last condition", "you skip DI because it looks long").
2. "## How to fix it": one concrete method or shortcut per topic, with a tiny worked example.
3. "## Your next 3 days": a short day-by-day plan using PrepNest: revise the lesson, practise that topic, then the revision test, then the next mock.
Be warm and encouraging. Keep it short and practical.`,
        },
        { role: "user", content: summary },
      ],
    });
    const text = completion.choices[0]?.message?.content?.trim();
    if (!text) throw new AiError("Got an empty answer. Please try again.");
    return text;
  } catch (e) {
    friendly(e);
  }
}

const WritingFeedback = z.object({
  score: z.number().describe("Marks awarded, from 0 to the maximum"),
  verdict: z.string().describe("One encouraging sentence summing up the answer"),
  strengths: z.array(z.string()).describe("2-3 things done well"),
  improvements: z.array(z.string()).describe("2-4 specific, practical fixes"),
  missed_points: z.array(z.string()).describe("Key points from the list that the answer missed"),
  corrected_lines: z.array(z.object({ original: z.string(), better: z.string() })).describe("Up to 3 of the learner's own sentences, rewritten correctly"),
});
export type WritingFeedback = z.infer<typeof WritingFeedback>;

/** Marks a descriptive answer like a bank-exam examiner and explains how to improve. The feedback is shown, not stored. */
export async function gradeWriting(task: { kind: string; prompt: string; passage: string | null; word_limit: number; marks: number; points: string[] }, answer: string) {
  try {
    const completion = await openai().chat.completions.parse({
      model: AI_MODEL,
      max_completion_tokens: 4000,
      response_format: zodResponseFormat(WritingFeedback, "writing_feedback"),
      messages: [
        {
          role: "system",
          content: `${TUTOR}

You are marking a descriptive English paper of a bank officer exam (the J&K Bank PO mains or RBI Grade A Paper II) like a fair, strict examiner. Judge: relevance to the task, coverage of the key points, structure (intro–body–conclusion for essays; own words and accuracy for comprehension; for a précis: about one third of the passage, all main ideas, own words, no new opinions or examples, a fitting title), grammar and clarity, and keeping near the word limit (much shorter or far longer loses marks). Score out of the maximum marks given; use halves if needed. Be encouraging but honest, and keep every point short and practical.`,
        },
        {
          role: "user",
          content: `Task type: ${task.kind}. Maximum marks: ${task.marks}. Word limit: about ${task.word_limit} words.
Task: ${task.prompt}
${task.passage ? `Passage:\n${task.passage}\n` : ""}Key points a good answer covers:\n${task.points.map((p) => `- ${p}`).join("\n")}

The learner's answer (${answer.trim().split(/\s+/).length} words):
"""
${answer}
"""`,
        },
      ],
    });
    const message = completion.choices[0]?.message;
    if (message?.refusal) throw new AiError("This answer couldn't be marked.");
    const parsed = message?.parsed;
    if (!parsed) throw new AiError("Something went wrong. Please try again.");
    return { ...parsed, score: Math.max(0, Math.min(task.marks, Math.round(parsed.score * 2) / 2)) };
  } catch (e) {
    friendly(e);
  }
}
