// Cloudflare Workers: isti sajt kada se postavlja kao Worker umesto kao Pages projekat.
import { onRequest } from './api.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return onRequest({ request, env, params: { p: url.pathname.slice(5).split('/').filter(Boolean) } });
    }
    return env.ASSETS.fetch(request);
  },
};
