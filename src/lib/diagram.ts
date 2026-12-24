import { z } from "zod";

/**
 * Diagrams are small JSON specs drawn by <Diagram/> as SVG. They appear on lesson cards,
 * solved examples and question solutions, and the AI tutor can return them too.
 *
 *  venn   – syllogisms / sets. Circles on a 320×200 canvas; dashed = "possibility" case.
 *  circle – circular seating. Seats listed clockwise starting from the top.
 *  row    – linear seating, left → right as the reader sees it.
 *  path   – direction & distance. Steps walked from the start point.
 *  family – blood relations. People, couples and children.
 *  order  – ranking / inequality / sequence, first → last.
 *  grid   – puzzle solution table, or a DI data table.
 *  bar    – DI bar chart (grouped), categories × up to 4 series.
 *  line   – DI line graph, same data shape as bar.
 *  pie    – DI pie chart (values or percentages).
 *  geo    – geometry / mensuration / trigonometry figure: points, sides, circles, angles on a 320×220 canvas.
 *  figures – non-verbal reasoning: up to 6 small 100×100 panels of shapes; a panel can be flipped (mirror / water image).
 *  timeline – history: dated events in order.
 */
const title = z.string().nullish();
const note = z.string().nullish();

export const VennSchema = z.object({
  type: z.literal("venn"),
  title,
  note,
  circles: z
    .array(
      z.object({
        label: z.string(),
        cx: z.number().min(0).max(320),
        cy: z.number().min(0).max(200),
        r: z.number().min(10).max(160),
        dashed: z.boolean().nullish(),
      }),
    )
    .min(1)
    .max(5),
});
export const CircleSchema = z.object({
  type: z.literal("circle"),
  title,
  note,
  seats: z.array(z.string()).min(3).max(12),
  facing: z.union([z.enum(["center", "outside"]), z.array(z.enum(["center", "outside"]))]).nullish(),
});
export const RowSchema = z.object({
  type: z.literal("row"),
  title,
  note,
  seats: z.array(z.string()).min(2).max(12),
  facing: z.union([z.enum(["north", "south"]), z.array(z.enum(["north", "south"]))]).nullish(),
});
export const PathSchema = z.object({
  type: z.literal("path"),
  title,
  note,
  start: z.string(),
  end: z.string().nullish(),
  steps: z
    .array(z.object({ dir: z.enum(["N", "S", "E", "W", "NE", "NW", "SE", "SW"]), dist: z.number().positive() }))
    .min(1)
    .max(10),
});
export const FamilySchema = z.object({
  type: z.literal("family"),
  title,
  note,
  people: z.array(z.object({ id: z.string(), label: z.string(), gender: z.enum(["m", "f"]).nullish() })).min(2).max(14),
  couples: z.array(z.tuple([z.string(), z.string()])).nullish(),
  children: z.array(z.object({ parents: z.array(z.string()).min(1).max(2), child: z.string() })).nullish(),
  highlight: z.array(z.string()).nullish(),
});
export const OrderSchema = z.object({
  type: z.literal("order"),
  title,
  note,
  items: z.array(z.string()).min(2).max(12),
  axis: z.string().nullish(),
});
export const GridSchema = z.object({
  type: z.literal("grid"),
  title,
  note,
  headers: z.array(z.string()).min(1).max(8),
  rows: z.array(z.array(z.string())).min(1).max(14),
});
const chartSeries = z.array(z.object({ name: z.string(), values: z.array(z.number()).min(2).max(12) })).min(1).max(4);
export const BarSchema = z.object({
  type: z.literal("bar"),
  title,
  note,
  categories: z.array(z.string()).min(2).max(12),
  series: chartSeries,
  unit: z.string().nullish(),
});
export const LineSchema = z.object({
  type: z.literal("line"),
  title,
  note,
  categories: z.array(z.string()).min(2).max(12),
  series: chartSeries,
  unit: z.string().nullish(),
});
export const PieSchema = z.object({
  type: z.literal("pie"),
  title,
  note,
  slices: z.array(z.object({ label: z.string(), value: z.number().positive() })).min(2).max(8),
  unit: z.string().nullish(),
});

const c320 = z.number().min(0).max(320);
const c220 = z.number().min(0).max(220);
export const GeoSchema = z.object({
  type: z.literal("geo"),
  title,
  note,
  points: z.array(z.object({ id: z.string().min(1).max(4), x: c320, y: c220, label: z.string().max(14).nullish(), hide: z.boolean().nullish() })).min(1).max(14),
  segments: z.array(z.object({ from: z.string(), to: z.string(), label: z.string().max(14).nullish(), dashed: z.boolean().nullish() })).max(24).nullish(),
  circles: z.array(z.object({ cx: c320, cy: c220, r: z.number().min(4).max(160), label: z.string().max(14).nullish(), dashed: z.boolean().nullish() })).max(4).nullish(),
  ellipses: z.array(z.object({ cx: c320, cy: c220, rx: z.number().min(2).max(160), ry: z.number().min(1).max(110), dashed: z.boolean().nullish() })).max(4).nullish(),
  angles: z.array(z.object({ at: z.string(), from: z.string(), to: z.string(), label: z.string().max(10).nullish(), right: z.boolean().nullish() })).max(8).nullish(),
  shade: z.array(z.string()).min(3).max(10).nullish(),
});
const c100 = z.number().min(0).max(100);
const fill = z.enum(["solid", "shade"]).nullish();
const Prim = z.discriminatedUnion("k", [
  z.object({ k: z.literal("line"), x1: c100, y1: c100, x2: c100, y2: c100, dashed: z.boolean().nullish() }),
  z.object({ k: z.literal("arrow"), x1: c100, y1: c100, x2: c100, y2: c100 }),
  z.object({ k: z.literal("circle"), cx: c100, cy: c100, r: z.number().min(1).max(50), fill }),
  z.object({ k: z.literal("rect"), x: c100, y: c100, w: z.number().min(1).max(100), h: z.number().min(1).max(100), fill }),
  z.object({ k: z.literal("poly"), points: z.array(z.tuple([c100, c100])).min(2).max(14), closed: z.boolean().nullish(), fill }),
  z.object({ k: z.literal("text"), x: c100, y: c100, t: z.string().min(1).max(12), size: z.number().min(6).max(40).nullish() }),
]);
export const FiguresSchema = z.object({
  type: z.literal("figures"),
  title,
  note,
  panels: z
    .array(z.object({ label: z.string().max(18).nullish(), items: z.array(Prim).max(24), flip: z.enum(["h", "v"]).nullish(), question: z.boolean().nullish() }))
    .min(1)
    .max(6),
});
export const TimelineSchema = z.object({
  type: z.literal("timeline"),
  title,
  note,
  events: z.array(z.object({ when: z.string().min(1).max(24), label: z.string().min(1).max(140) })).min(2).max(10),
});

export const DiagramSchema = z
  .discriminatedUnion("type", [VennSchema, CircleSchema, RowSchema, PathSchema, FamilySchema, OrderSchema, GridSchema, BarSchema, LineSchema, PieSchema, GeoSchema, FiguresSchema, TimelineSchema])
  .refine((d) => !("series" in d) || d.series.every((s) => s.values.length === d.categories.length), "each series needs one value per category");
export type Diagram = z.infer<typeof DiagramSchema>;

/** Returns a valid diagram or null, so a bad spec never breaks a page. */
/**
 * Diagrams only where a picture genuinely helps someone understand.
 * Everything else (English, arithmetic, simplification, coding-decoding, series, inequality…) stays text-only.
 */
export const DIAGRAM_TOPICS: Record<string, Diagram["type"][]> = {
  syllogism: ["venn"], // All / Some / No as circles inside, overlapping or apart
  "seating-arrangement": ["row", "circle"], // who sits where
  puzzles: ["grid"], // the table you would draw on rough paper
  "direction-distance": ["path"], // the walk on a compass
  "blood-relations": ["family"], // the family tree
  "order-ranking": ["order"], // tallest → shortest line
  // Mains
  "advanced-puzzles": ["grid"],
  "advanced-seating": ["row", "circle", "grid"],
  // Ladakh SSB
  "lsb-syllogism": ["venn"],
  "lsb-venn-diagrams": ["venn"],
  "lsb-seating-arrangement": ["row", "circle"],
  "lsb-direction-distance": ["path"],
  "lsb-blood-relations": ["family"],
  "lsb-order-ranking": ["order"],
  "lsb-non-verbal-reasoning": ["figures"], // mirror/water images, paper folding, figure series, counting figures
  "lsb-geometry": ["geo"], // triangles, circles, angles drawn and labelled
  "lsb-mensuration": ["geo"], // shapes and solids with their measurements
  "lsb-trigonometry": ["geo"], // right triangles, heights and distances
  "lsb-percentage": ["pie", "bar"], // a part of the whole, before and after
  "lsb-ratio-average": ["bar", "pie"], // shares side by side
  "lsb-speed-distance": ["path"], // who travels where
  "lsb-ladakh-history": ["timeline"],
  "lsb-indian-history": ["timeline"],
  "lsb-indian-polity": ["order", "grid"], // chains of office, comparison tables
  "lsb-ladakh-geography": ["grid"], // rivers, passes, places side by side
  "lsb-ladakh-administration": ["order", "grid"],
};

/**
 * Figures are part of the QUESTION (shown while answering), unlike diagrams which explain a solution.
 * Data-interpretation sets carry their chart or table this way.
 */
export const FIGURE_TOPICS: Record<string, Diagram["type"][]> = {
  "data-interpretation": ["grid", "bar", "line", "pie"],
  "table-di": ["grid"],
  "bar-line-di": ["bar", "line"],
  "pie-di": ["pie"],
  "missing-di": ["grid"],
  "lsb-data-interpretation": ["grid", "bar", "line", "pie"],
  // Non-verbal reasoning questions are pictures, and geometry questions often need their figure.
  "lsb-non-verbal-reasoning": ["figures"],
  "lsb-geometry": ["geo"],
  "lsb-mensuration": ["geo"],
  "lsb-trigonometry": ["geo"],
};

/** A question figure is kept only if its topic allows that kind of chart. */
/** RBI Grade A topics ("rga-percentage") reuse the pictures allowed for the bank topic they were copied from. */
const baseSlug = (slug: string) => slug.replace(/^rga-/, "");

/** Picture types a question in this topic may show while it is being answered. */
export function figureTypesFor(topicSlug: string | null | undefined): Diagram["type"][] {
  return (topicSlug && (FIGURE_TOPICS[topicSlug] ?? FIGURE_TOPICS[baseSlug(topicSlug)])) || [];
}

export function figureFor(topicSlug: string | null | undefined, value: unknown): Diagram | null {
  const d = asDiagram(value);
  return d && figureTypesFor(topicSlug).includes(d.type) ? d : null;
}

export function diagramTypesFor(topicSlug: string | null | undefined): Diagram["type"][] {
  return (topicSlug && (DIAGRAM_TOPICS[topicSlug] ?? DIAGRAM_TOPICS[baseSlug(topicSlug)])) || [];
}

/** A diagram is kept only if its topic allows that kind of picture. */
export function diagramFor(topicSlug: string | null | undefined, value: unknown): Diagram | null {
  const d = asDiagram(value);
  return d && diagramTypesFor(topicSlug).includes(d.type) ? d : null;
}

export function asDiagram(value: unknown): Diagram | null {
  if (!value) return null;
  const parsed = DiagramSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
