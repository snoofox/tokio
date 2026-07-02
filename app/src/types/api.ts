export interface Store {
  ID: number;
  Domain: string;
  Name: string;
  Logo: string;
  Description: string;
  Reputation: number;
  Flags: string[];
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
  CompareAtPrice?: number;
  Available: boolean;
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
  ResetInterval: string;
  Active: boolean;
}

export interface PlanLimit {
  ID: number;
  PlanID: number;
  FeatureID: number;
  Feature: Feature;
  IsEnabled: boolean;
  Limit: number;
}

export interface Plan {
  ID: number;
  Name: string;
  AppleID?: string;
  GoogleID?: string;
  Price: number;
  Currency: string;
  Interval: string;
  Description: string;
  IsDefault: boolean;
  Active: boolean;
  Limits: PlanLimit[];
}

export interface UserPlanResponse {
  subscribed: boolean;
  subscription?: {
    ID: number;
    PlanID: number;
    Status: string;
    CurrentPeriodEnd: string;
    Plan: Plan;
  };
}
