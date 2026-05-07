export interface SharedProduct {
  id: number;
  title: string;
  price: string;
  category: string;
  image?: string;
  fabric?: string;
  details?: Record<string, unknown>;
}

export interface Product {
  id: number;
  url: string;
  title: string;
  brand: string;
  price: number;
  currency: string;
  category?: string;
  color?: string;
  fabric?: string;
  fit?: string;
  images?: string;
}

export type ContentBlock =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string } }
  | { type: "product_list"; products: Product[]; source: "search" | "deep_search" }
  | {
      type: "deep_search";
      runId: string;
      stage: "pick" | "attribute" | "similar";
      round: number;
      products: Product[];
    }
  | { type: "shared_product"; product: SharedProduct };

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: ContentBlock[];
  createdAt?: string;
}

export interface DeepSearchState {
  msgId: string;
  runId: string;
}
