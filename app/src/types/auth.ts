export interface User {
  uid: number;
  name: string;
  email: string;
  pic: string;
  age: number;
  gender: string;
  pref: Record<string, unknown>;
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
}
