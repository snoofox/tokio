export interface User {
  ID: number;
  Name: string;
  Email: string;
  Avatar: string;
  Pics: string[] | string;
  Age: number;
  Gender: string;
  Region: string;
  Notify: boolean;
  Verified: boolean;
  Stats?: {
    likes: number;
    comments: number;
    saved: number;
  };
}

export interface JwtPayload {
  exp: number;
}

export interface TokenPair {
  access: string;
  refresh: string;
}

export interface AuthResult {
  ok: boolean;
  error?: string;
  status?: number;
  retryAfter?: number;
}
