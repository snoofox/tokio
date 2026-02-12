export interface User {
  ID: number;
  Name: string;
  Email: string;
  Pics: string[] | string;
  Age: number;
  Gender: string;
  Region: string;
  Pref: string[];
  stats?: {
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
}
