export interface StoreFlag {
  text: string;
  color: string;
}

export interface Store {
  ID: number;
  Domain: string;
  Name: string;
  Logo: string;
  Description: string;
  Reputation: number;
  Flags: (StoreFlag | string)[];
  PolicyCheckedAt?: string | null;
}

export interface Product {
  ID: string;
  Title: string;
  Brand?: string;
  Price: number;
  Currency: string;
  Color?: string;
  Fabric?: string;
  Fit?: string;
  Gender?: string;
  Category: string;
  Desc?: string;
  Caption?: string;
  Tags?: string[];
  Images?: string[];
  Available: boolean;
  URL: string;
  FetchAt: string;
  CreatedAt?: string;
  UpdatedAt?: string;
  DeletedAt?: string | null;
  Store?: Store;
}

export interface SearchProduct {
  ID: string;
  Title: string;
  Brand: string;
  Price: string;
  Currency: string;
  Category: string;
  Image: string;
  StoreName?: string;
  StoreDomain?: string;
}

export interface Comment {
  ID: number;
  UserID: number;
  ProductID: string;
  Text: string;
  CreatedAt: string;
  IsReported?: boolean;
  User: {
    ID: number;
    Name: string;
    Avatar?: string;
  };
}

export interface WardrobeItem {
  ID: number;
  UserID: number;
  Image: string;
  Title: string;
  Category: string;
  CreatedAt: string;
}

export interface Region {
  ID: number;
  Code: string;
  Name: string;
  CountryCode: string;
}

export interface PriceHistory {
  ID: number;
  ProductID: string;
  Price: number;
  SeenAt: string;
}

export interface PriceAlert {
  ID: number;
  UserID: number;
  ProductID: string;
  TargetPrice: number;
  IsActive: boolean;
}

export type AnyError =
  | { type: "unauthorized" }
  | { type: "forbidden" }
  | { type: "not_found" }
  | { type: "network" }
  | { type: "timeout" }
  | { type: "server"; message: string };

export type UploadResponse = { path: string };
export type UploadError = { type: "server"; message: string } | { type: "network" };

export interface Feature {
  ID: number;
  Key: string;
  Name: string;
  Description: string;
  CostPerUse: number;
  Active: boolean;
}

export interface Pack {
  ID: number;
  Name: string;
  Credits: number;
  Price: number;
  Currency: string;
  AppleID?: string;
  GoogleID?: string;
  Active: boolean;
}

export interface CreditTransaction {
  ID: number;
  Delta: number;
  Kind: "purchase" | "spend" | "spend_tokens" | "refund" | "grant";
  Ref: string;
  Metadata?: {
    tokens?: number;
    model?: string;
  };
  CreatedAt: string;
}

export interface CreditsResponse {
  balance: number;
  transactions: CreditTransaction[];
  total_spent: number;
  total_energy: number;
  has_next: boolean;
}
