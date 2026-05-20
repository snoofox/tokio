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
}

export interface FeedProduct {
  ID: string;
  Title: string;
  Brand: string;
  Currency: string;
  Price: string;
  Category: string;
  Fabric?: string;
  Image?: string;
}

export interface FeedResponse {
  next: boolean;
  page: number;
  products: FeedProduct[];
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

export interface CommentsResponse {
  comments: Comment[];
  page: number;
  next: boolean;
  total: number;
}

export interface ProductDetailsResponse {
  product: Product;
  user_action: string | null;
  is_bookmarked: boolean;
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

export type QueryError = { type: "network" } | { type: "server"; message: string };
