export interface Product {
  ID: number;
  Title: string;
  Price: string;
  Category: string;
  Fabric?: string;
  Image?: string;
  Images?: string[];

  Details?: Record<string, any>;
  Offers?: any[];

  URL?: string;
  CreatedAt?: string;
}

export interface FeedResponse {
  next: boolean;
  page: number;
  products: Product[];
}

export interface Comment {
  ID: number;
  Text: string;
  CreatedAt: string;
  ParentID?: number;
  User: {
    ID: number;
    Name: string;
  };
  Replies?: Comment[];
}

export interface ProductComment {
  id: number;
  user: string;
  text: string;
  timestamp: string;
}

export interface CommentsResponse {
  comments: Comment[];
  page: number;
  next: boolean;
  total: number;
}

export interface ProductDetailsResponse {
  product: Product;
  user_action: string;
  is_bookmarked: boolean;
}
