interface TokenPair {
  access: string;
  refresh: string;
}

export const authStorage = {
  async getTokens(): Promise<TokenPair | null> {
    const access = localStorage.getItem("access_token");
    const refresh = localStorage.getItem("refresh_token");
    if (!access || !refresh) return null;
    return { access, refresh };
  },
  async setTokens(tokens: TokenPair): Promise<void> {
    localStorage.setItem("access_token", tokens.access);
    localStorage.setItem("refresh_token", tokens.refresh);
  },
  async clear(): Promise<void> {
    localStorage.removeItem("access_token");
    localStorage.removeItem("refresh_token");
  },
};
