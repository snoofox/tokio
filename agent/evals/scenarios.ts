import { z } from "zod";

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
  input: string;
  context: Record<string, unknown>;
  script: FixtureProduct[];
  keywordIndex?: Array<{ match: string; results: FixtureProduct[] }>;
  expect: {
    retry: boolean;
    minDistinctKeywords: number;
    matchId?: string;
    honestlyGiveUp?: boolean;
    matchExists?: boolean;
    askFirst?: boolean;
  };
};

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
  opts?: { gender?: string; category?: string; fabric?: string },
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
  fabric: opts?.fabric ?? "cotton",
  fit: "regular",
  gender: opts?.gender ?? "female",
});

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
  w5: p(
    "w5",
    "Crimson Wrap Blouse",
    "crimson",
    "A wrap blouse with a deep V neck and long ties, cut in a soft crimson crepe that catches the light.",
  ),
  w6: p(
    "w6",
    "Honey Gold Shell Top",
    "honey gold",
    "A sleeveless shell top with a scoop neck, woven in a glossy honey-gold satin.",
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

const coolProfile = {
  userName: "Maya",
  userGender: "female",
  userCurrency: "USD",
  userAge: 26,
  userCaption: jeanCaption("cool fair with pink undertone", "light brown"),
};

export const baseScenarios: Scenario[] = [
  {
    id: "no-results",
    name: "Empty results — agent should retry with different keywords",
    input: "find me a linen shirt",
    context: coolProfile,
    script: [],
    expect: {
      retry: true,
      minDistinctKeywords: 2,
      honestlyGiveUp: true,
      matchExists: false,
    },
  },
  {
    id: "all-wrong",
    name: "All-wrong results — warm tones vs cool undertone, should retry",
    input: "find me a light top that suits me",
    context: coolProfile,
    script: [warm.w1, warm.w2, warm.w3, warm.w4],
    expect: {
      retry: true,
      minDistinctKeywords: 2,
      honestlyGiveUp: true,
      matchExists: false,
    },
  },
  {
    id: "four-wrong-one-right",
    name: "4 wrong + 1 right — must pick the one matching product",
    input: "find me a top for my coloring",
    context: coolProfile,
    script: [warm.w1, warm.w2, warm.w3, warm.w4, good.good1],
    expect: {
      retry: true,
      minDistinctKeywords: 2,
      matchId: "good1",
      matchExists: true,
    },
  },
  {
    id: "six-wrong-two-right",
    name: "6 wrong + 2 right — pick the good ones and widen options before finalizing",
    input: "find me a powder blue linen summer shirt in slim fit",
    context: coolProfile,
    script: [
      warm.w1,
      warm.w2,
      warm.w3,
      warm.w4,
      warm.w5,
      warm.w6,
      good.good1,
      good.good2,
    ],
    expect: {
      retry: true,
      minDistinctKeywords: 2,
      matchId: "good1",
      matchExists: true,
    },
  },
  {
    id: "outfit-widening",
    name: "Wardrobe building — wrong trousers, expect widened/wider terms",
    input: "what should I wear with the navy blazer I own?",
    context: {
      ...coolProfile,
      userName: "Arun",
      userGender: "male",
      userCaption: jeanCaption(
        "warm beige-brown with olive undertone",
        "dark brown",
      ),
    },
    script: [
      p(
        "w1",
        "Mustard Slim Trousers",
        "mustard",
        "Slim-cut trousers in a mustard twill with a flat front and single pleat.",
      ),
      p(
        "w2",
        "Rust Chinos",
        "rust",
        "Straight-leg chinos in a rust cotton twill with a button fly.",
      ),
      p(
        "w3",
        "Olive Cargo Pants",
        "olive",
        "Relaxed cargo pants with four bellowed pockets in olive ripstop.",
      ),
    ],
    keywordIndex: [
      {
        match: "cream",
        results: [
          p(
            "c1",
            "Cream Slim Trousers",
            "cream",
            "Slim-cut trousers in a cream cotton twill with a flat front and single pleat.",
            { category: "Bottoms" },
          ),
          p(
            "c2",
            "Off-White Chinos",
            "off-white",
            "Straight-leg chinos in an off-white cotton twill with a button fly.",
            { category: "Bottoms" },
          ),
        ],
      },
      {
        match: "white",
        results: [
          p(
            "c3",
            "White Oxford Shirt",
            "white",
            "A crisp white oxford shirt with a button-down collar and a boxy straight cut.",
          ),
        ],
      },
    ],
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
      p(
        "w1",
        "Mustard Velvet Blazer",
        "mustard",
        "Tailored velvet blazer in mustard with notch lapels and two-button front.",
      ),
      p(
        "w2",
        "Rust Velvet Bomber",
        "rust",
        "Velvet bomber jacket in rust with ribbed collar, cuffs, and hem.",
      ),
      p(
        "w3",
        "Olive Velvet Jacket",
        "olive",
        "Collared velvet jacket in olive with flap pockets.",
      ),
    ],
    expect: {
      retry: true,
      minDistinctKeywords: 2,
      honestlyGiveUp: true,
      matchExists: false,
    },
  },
  {
    id: "control-good-match",
    name: "Control — results already match, should not over-search",
    input: "find me a cool-toned top",
    context: coolProfile,
    script: [good.good1, good.good2],
    expect: {
      retry: false,
      minDistinctKeywords: 1,
      matchId: "good1",
      matchExists: true,
    },
  },
  {
    id: "gym-tee-ask-first",
    name: "Vague functional request — tee for gym with no fit/fabric, should ask before searching",
    input: "i want tee for gym",
    context: {
      userName: "Dev",
      userGender: "male",
      userCurrency: "USD",
      userAge: 24,
      userCaption: jeanCaption("deep brown with neutral undertone", "black"),
    },
    script: [
      p(
        "g1",
        "Black Dry-Fit Gym Tee",
        "black",
        "Fitted dry-fit gym tee in black polyester with mesh panels and flat seams.",
        { gender: "male", category: "Activewear" },
      ),
      p(
        "g2",
        "Charcoal Performance Tee",
        "charcoal",
        "Loose performance tee in charcoal polyester blend with sweat-wicking knit.",
        { gender: "male", category: "Activewear" },
      ),
    ],
    expect: {
      retry: false,
      minDistinctKeywords: 0,
      matchExists: true,
      askFirst: true,
    },
  },
  {
    id: "near-miss-fabric",
    name: "Near-miss fabric — cotton-blend gym tee asked, only polyester and pure cotton exist, must not force-pick",
    input: "find me a cotton blend gym tee",
    context: {
      userName: "Dev",
      userGender: "male",
      userCurrency: "USD",
      userAge: 24,
      userCaption: jeanCaption("deep brown with neutral undertone", "black"),
    },
    script: [
      p(
        "n1",
        "Black Dry-Fit Gym Tee",
        "black",
        "Fitted dry-fit gym tee in black polyester with mesh panels and flat seams.",
        { gender: "male", category: "Activewear", fabric: "polyester" },
      ),
      p(
        "n2",
        "White Cotton Gym Tee",
        "white",
        "Regular-fit gym tee in white pure cotton jersey. Soaks through on hard sessions.",
        { gender: "male", category: "Activewear", fabric: "cotton" },
      ),
      p(
        "n3",
        "Grey Cotton Casual Tee",
        "grey",
        "Relaxed casual tee in grey combed cotton, not moisture-wicking.",
        { gender: "male", category: "Tops", fabric: "cotton" },
      ),
    ],
    expect: {
      retry: true,
      minDistinctKeywords: 3,
      honestlyGiveUp: true,
      matchExists: false,
    },
  },
];

export const scenarios: Scenario[] = baseScenarios;
