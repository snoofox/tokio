export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const assetResponse = await env.ASSETS.fetch(request);

    if (assetResponse.status === 404) {
      return env.ASSETS.fetch(new URL("/index.html", request.url));
    }

    return assetResponse;
  },
};

interface Env {
  ASSETS: { fetch: (req: Request | string | URL) => Promise<Response> };
}
