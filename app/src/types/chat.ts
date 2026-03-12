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

export interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  images?: string[];
  products?: Product[];
  sharedProduct?: SharedProduct;
  deepSearchId?: string;
  deepSearchRunId?: string;
}
