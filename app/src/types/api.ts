interface Product {
  ID: number;
  Title: string;
  Price: string;
  Category: string;
  Fabric?: string;
  Images: string[];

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
