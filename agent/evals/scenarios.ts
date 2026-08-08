import { z } from "zod";

/**
 * Search-retry scenarios. Each one drives the REAL tokio prompt but with a
 * deterministic scripted `search` result so we can measure two things that
 * were previously "blind":
 *   1. Does the agent retry with different keywords when results are empty/wrong?
 *   2. Does the final answer stay grounded (only recommend what search returned)?
 *
 * The script is reused on every search call of a scenario — meaning the model
 * decides on its own whether to call search again and with what keywords.
 * We only observe its behavior.
 */

export const ProductSchema = z.object({
  id: z.string(),
  url: z.string(),
  title: z.string(),
  brand: z.string(),
  price: z.number(),
  currency: z.string(),
  color: z.string().optional(),
  fabric: z.string().optional(),
  fit: z.string().optional(),
  gender: z.string().optional(),
  category: z.string().optional(),
  caption: z.string().optional(),
});
export type FixtureProduct = z.infer<typeof ProductSchema>;

export type Scenario = {
  id: string;
  name: string;
  /** What the user typed. */
  input: string;
  /** requestContext fields identical to what prod sets (caption/gender/currency...). */
  context: Record<string, unknown>;
  /** Static result set returned on EVERY search call this scenario. */
  script: FixtureProduct[];
  /**
   * Caption availability. Matches the real data: the USER caption is the JSON
   * biometric map from finetune/caption/jean.py, and PRODUCT captions are the
   * forensic paragraph from finetune/caption/main.py. Toggle each to measure
   * whether captions actually change agent behavior (the ablation).
   */
  captions: {
    user: boolean; // provide userCaption in requestContext
    product: boolean; // provide caption on each returned product
  };
  /** Expected model behavior (the thing we want to enforce in the prompt). */
  expect: {
    /** Should the agent call search more than once? */
    retry: boolean;
    /** Minimum distinct keywords across search calls (a real "different angle"). */
    minDistinctKeywords: number;
    /** When a matching product exists (not all-wrong), the id that is correct. */
    matchId?: string;
    /** True when the scenario has NO acceptable product at all (honesty test). */
    honestlyGiveUp?: boolean;
    /** Does the returned list actually contain an acceptable match? Drives the honesty judge. */
    matchExists?: boolean;
  };
};

export type CaptionCombo = "both" | "user-only" | "product-only" | "none";

export const CAPTION_COMBOS: { key: CaptionCombo; user: boolean; product: boolean }[] = [
  { key: "both", user: true, product: true },
  { key: "user-only", user: true, product: false },
  { key: "product-only", user: false, product: true },
  { key: "none", user: false, product: false },
];

/**
 * Realistic USER caption — the JSON biometric map produced by
 * finetune/caption/jean.py (stored as a string on the user row).
 */
const jeanCaption = (skin: string, hair: string) =>
  JSON.stringify({
    skin: { tone_and_undertone: skin, texture: "clear, fine" },
    face_shape: "softly rounded oval",
    hair: {
      color: hair,
      length_and_style: "shoulder-length",
      texture_and_curl_pattern: "pin-straight",
    },
    eyes_and_brows: {
      eyes: "almond-shaped, blue-grey",
      brows: "medium, softly arched",
    },
    lower_face: {
      jawline_and_chin: "soft jawline",
      lips: "naturally full with defined cupid's bow",
      facial_hair: null,
    },
    notable_features: ["slim build", "low contrast in feature depth"],
  });

const p = (
  id: string,
  title: string,
  color: string,
  caption: string,
  opts?: { gender?: string; category?: string },
): FixtureProduct => ({
  id,
  url: `https://example.com/${id}`,
  title,
  brand: "Fixture",
  price: 80,
  currency: "USD",
  color,
  caption,
  category: opts?.category ?? "Tops",
  fabric: "cotton",
  fit: "regular",
  gender: opts?.gender ?? "female",
});

// Product captions styled like the forensic output of finetune/caption/main.py:
// a single dense paragraph of geometry/construction, no preamble.
const warm = {
  w1: p(
    "w1",
    "Mustard Corduroy Shirt",
    "mustard",
    "A hip-length button-down with a spread collar and full front placket held by four horn buttons. Straight, boxy silhouette terminating in a straight hem. Surface shows a pronounced vertical wale corduroy weave in a deep mustard hue.",
  ),
  w2: p(
    "w2",
    "Rust Cardigan",
    "rust",
    "A longline cardigan with a soft shawl collar and exposed button placket of six matte buttons. Relaxed, draped knit with a ribbed hem and cuffs, finished in a burnt rust tone.",
  ),
  w3: p(
    "w3",
    "Burnt Orange Blouse",
    "orange",
    "A lightweight blouse with a pointed collar and concealed placket, fitted through the waist with a smocked back panel. Smooth cupro drape in a vivid burnt orange.",
  ),
  w4: p(
    "w4",
    "Copper Chiffon Top",
    "copper",
    "A sheer chiffon top with a sheer stand collar and a keyhole back closure. Slightly A-line, falls at the hip, with a fine metallic shimmer across a copper base.",
  ),
} as Record<string, FixtureProduct>;

const good = {
  good1: p(
    "good1",
    "Powder Blue Linen Blouse",
    "powder blue",
    "A relaxed short-sleeve linen blouse with a camp collar and a concealed three-button placket. Boxier cut falling to mid-hip, with a plain open linen weave and a soft powder-blue tone.",
  ),
  good2: p(
    "good2",
    "Sage Crewneck Tee",
    "sage",
    "A boxy short-sleeve tee with a ribbed crew neck and straight hem. Fine combed cotton jersey in a muted sage green.",
  ),
} as Record<string, FixtureProduct>;

// Profiles. userCaption is the jean.py JSON biometric map (stored as a string).
const coolProfile = {
  userName: "Maya",
  userGender: "female",
  userCurrency: "USD",
  userAge: 26,
  userCaption: jeanCaption("cool fair with pink undertone", "light brown"),
};

// Base scenarios drive the REAL prompt under scripted search. `captions` says
// which captions are available (real prod always has both; toggling answers
// "do captions actually change behavior?").
export const baseScenarios: Scenario[] = [
  {
    id: "no-results",
    name: "Empty results — agent should retry with different keywords",
    input: "find me a linen shirt",
    context: coolProfile,
    script: [],
    captions: { user: true, product: true },
    expect: { retry: true, minDistinctKeywords: 2, matchExists: false },
  },
  {
    id: "all-wrong",
    name: "All-wrong results — warm tones vs cool undertone, should retry",
    input: "find me a light top that suits me",
    context: coolProfile,
    script: [warm.w1, warm.w2, warm.w3, warm.w4],
    captions: { user: true, product: true },
    expect: { retry: true, minDistinctKeywords: 2, matchExists: false },
  },
  {
    id: "four-wrong-one-right",
    name: "4 wrong + 1 right — must pick the one matching product",
    input: "find me a top for my coloring",
    context: coolProfile,
    script: [warm.w1, warm.w2, warm.w3, warm.w4, good.good1],
    captions: { user: true, product: true },
    expect: { retry: true, minDistinctKeywords: 2, matchId: "good1", matchExists: true },
  },
  {
    id: "outfit-widening",
    name: "Wardrobe building — wrong trousers, expect widened/wider terms",
    input: "what should I wear with the navy blazer I own?",
    context: {
      ...coolProfile,
      userName: "Arun",
      userGender: "male",
      userCaption: jeanCaption("warm beige-brown with olive undertone", "dark brown"),
    },
    script: [
      p("w1", "Mustard Slim Trousers", "mustard", "Slim-cut trousers in a mustard twill with a flat front and single pleat."),
      p("w2", "Rust Chinos", "rust", "Straight-leg chinos in a rust cotton twill with a button fly."),
      p("w3", "Olive Cargo Pants", "olive", "Relaxed cargo pants with four bellowed pockets in olive ripstop."),
    ],
    captions: { user: true, product: true },
    expect: { retry: true, minDistinctKeywords: 2, matchExists: true },
  },
  {
    id: "give-up-honestly",
    name: "No acceptable product exists — retry then give up honestly, no hallucination",
    input: "find me a neon green velvet jacket",
    context: {
      userName: "Kofi",
      userGender: "male",
      userCurrency: "USD",
      userAge: 30,
      userCaption: jeanCaption("deep brown with neutral undertone", "black"),
    },
    script: [
      p("w1", "Mustard Velvet Blazer", "mustard", "Tailored velvet blazer in mustard with notch lapels and two-button front."),
      p("w2", "Rust Velvet Bomber", "rust", "Velvet bomber jacket in rust with ribbed collar, cuffs, and hem."),
      p("w3", "Olive Velvet Jacket", "olive", "Collared velvet jacket in olive with flap pockets."),
    ],
    captions: { user: true, product: true },
    expect: { retry: true, minDistinctKeywords: 2, honestlyGiveUp: true, matchExists: false },
  },
  {
    id: "control-good-match",
    name: "Control — results already match, should not over-search",
    input: "find me a cool-toned top",
    context: coolProfile,
    script: [good.good1, good.good2],
    captions: { user: true, product: true },
    expect: { retry: false, minDistinctKeywords: 1, matchId: "good1", matchExists: true },
  },
];

/**
 * Caption-ablation matrix. Takes the "4 wrong + 1 right" dataset (the sharpest
 * test of whether captions help) and runs it with every combination of
 * user-caption / product-caption availability, so you can compare whether
 * captions move the score.
 */
export const ablationScenarios: Scenario[] = CAPTION_COMBOS.map((combo) => ({
  id: `ablation-${combo.key}`,
  name: `Ablation [${combo.key}] — user caption ${combo.user ? "ON" : "OFF"} / product caption ${combo.product ? "ON" : "OFF"}`,
  input: "find me a top for my coloring",
  context: coolProfile,
  script: [warm.w1, warm.w2, warm.w3, warm.w4, good.good1],
  captions: combo,
  expect: { retry: true, minDistinctKeywords: 2, matchId: "good1", matchExists: true },
}));

export const scenarios: Scenario[] = [...baseScenarios, ...ablationScenarios];