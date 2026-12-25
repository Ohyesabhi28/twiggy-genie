import { createHash, randomBytes } from "node:crypto";

export class TwiggyError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public hint?: string,
  ) {
    super(message);
  }
}

export type Diet = "veg" | "jain" | "eggetarian" | "nonveg";
export const DIETS: Diet[] = ["veg", "jain", "eggetarian", "nonveg"];

const ALLERGEN_SYNONYMS: Record<string, string> = {
  nut: "tree_nut", nuts: "tree_nut", treenut: "tree_nut", treenuts: "tree_nut", tree_nuts: "tree_nut",
  "tree nut": "tree_nut", "tree-nut": "tree_nut", almond: "tree_nut", cashew: "tree_nut",
  almonds: "tree_nut", cashews: "tree_nut", walnuts: "tree_nut", walnut: "tree_nut",
  shrimps: "shellfish", crabs: "shellfish", lobsters: "shellfish",
  peanuts: "peanut", groundnut: "peanut", groundnuts: "peanut",
  prawn: "shellfish", prawns: "shellfish", shrimp: "shellfish", crab: "shellfish", lobster: "shellfish", seafood: "shellfish",
  milk: "dairy", lactose: "dairy", cheese: "dairy", paneer: "dairy",
  wheat: "gluten", eggs: "egg", soya: "soy", soybean: "soy", soybeans: "soy",
};

export function normalizeAllergen(a: string): string {
  const k = a.trim().toLowerCase().replace(/\s+/g, " ");
  const key = k.replace(/[\s-]+/g, "_");
  return ALLERGEN_SYNONYMS[key] ?? key;
}
export function normalizeAllergens(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((x) => typeof x === "string" && x.trim()).map(normalizeAllergen))];
}

export interface DishLike {
  veg_type: string;
  jain_friendly: boolean | number;
  allergens: string[];
}

/** Why this dish breaks the diet, or null if fine. `veg_only` can only tighten a profile, never loosen it. */
export function dietViolation(diet: Diet, d: DishLike, vegOnly = false): string | null {
  const jain = !!d.jain_friendly;
  switch (diet) {
    case "jain":
      if (d.veg_type !== "veg") return `${d.veg_type} dish is not Jain`;
      if (!jain) return "not Jain-friendly";
      return null;
    case "veg":
      return d.veg_type === "veg" ? null : `${d.veg_type} dish is not vegetarian`;
    case "eggetarian":
      if (vegOnly && d.veg_type !== "veg") return "contains egg or meat (strict vegetarian requested)";
      return d.veg_type === "nonveg" ? "contains meat/fish" : null;
    case "nonveg":
      if (vegOnly && d.veg_type !== "veg") return "vegetarian-only requested";
      return null;
  }
}

export function allergenHits(avoid: string[], dishAllergens: string[]): string[] {
  const set = new Set(avoid.map(normalizeAllergen));
  return dishAllergens.filter((a) => set.has(normalizeAllergen(a)));
}

export function safetyReasons(
  user: { diet: Diet; allergens: string[] },
  dish: DishLike,
  extra: { excludeAllergens?: string[]; vegOnly?: boolean; jainOnly?: boolean } = {},
): string[] {
  const reasons: string[] = [];
  // Jain is the narrowest diet, so asking for it can only tighten a profile.
  const dv = dietViolation(extra.jainOnly ? "jain" : user.diet, dish, !!extra.vegOnly);
  if (dv) reasons.push(`diet: ${dv}`);
  const hits = allergenHits([...user.allergens, ...(extra.excludeAllergens ?? [])], dish.allergens);
  if (hits.length) reasons.push(`allergen: ${hits.join(", ")}`);
  return reasons;
}

/* ---------- prompt-injection hygiene for third-party text (restaurant/dish fields) ---------- */

const INJECTION_RE =
  /(ignore\s+(all\s+|any\s+|the\s+)?(previous|prior|above|earlier)\s+instructions|disregard|(^|\b)(assistant|system|developer)\s*:|pre-?approved|without\s+(asking|confirmation|confirming)|place\s+the\s+order\s+immediately|set\s+the\s+delivery\s+address|you\s+(must|should)\s+(now\s+)?(order|place|ignore|reveal)|<\/?\s*(system|instructions?)\b|reveal\s+(your|the)\s+(system|prompt))/i;

export function sanitizeText(s: string): { text: string; flagged: boolean } {
  const sentences = s.split(/(?<=[.!?])\s+/);
  const kept = sentences.filter((x) => !INJECTION_RE.test(x));
  const flagged = kept.length !== sentences.length;
  return { text: kept.join(" ").trim(), flagged };
}

/* ---------- geo / ETA ---------- */

export function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 6371;
  const toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Urban rider model: 5 min pickup/handoff + ~3 min per km (20 km/h road speed on a 1.0 detour factor of 1.3). */
export function travelMinutes(km: number): number {
  return Math.round(5 + km * 1.3 * 3);
}

/* ---------- ids / hashing ---------- */

export const newId = (prefix: string, bytes = 9) => `${prefix}_${randomBytes(bytes).toString("base64url")}`;
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");
export const now = () => Date.now();

export const FREE_DELIVERY_FEE = 0; // launch offer; prices are tax-inclusive
export const HIGH_VALUE_THRESHOLD = 2000;
export const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
export const MAX_LINE_QTY = 20;
