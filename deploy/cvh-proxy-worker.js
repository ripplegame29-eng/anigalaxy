// Cloudflare Worker: прокси к CVH (CdnVideoHub) для серверов, которым их
// API/CDN отдаёт 403 (блокировка по IP). Воркер запрашивает upstream со
// своего IP (Cloudflare edge), а не с IP сервера.
//
// Секрет PROXY_KEY (Settings → Variables → Secret) защищает прокси от чужих.
// В .env.production: CVH_PROXY_BASE=https://<имя>.<аккаунт>.workers.dev/<PROXY_KEY>
//
// Используется и для API-вызовов (plapi.cdnvideohub.com), и для master m3u8
// (okcdn.ru/vkuser.net) — src/lib/cvh.ts сам решает, когда идти через прокси.
const HOSTS = [
  "cdnvideohub.com",
  "plapi.cdnvideohub.com",
  "vkuser.net",
  "okcdn.ru",
  "mycdn.me",
  "userapi.com",
  "ok.ru",
];

function allowedHost(hostname) {
  const host = hostname.toLowerCase();
  return HOSTS.some((item) => host === item || host.endsWith(`.${item}`));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const [, key] = url.pathname.split("/");
    if (!env.PROXY_KEY || key !== env.PROXY_KEY) return new Response("Not found", { status: 404 });

    const target = url.searchParams.get("url");
    if (!target) return new Response("Missing url", { status: 400 });

    let targetUrl;
    try {
      targetUrl = new URL(target);
    } catch {
      return new Response("Bad url", { status: 400 });
    }
    if (!allowedHost(targetUrl.hostname)) return new Response("Host not allowed", { status: 403 });

    const referer = url.searchParams.get("ref") || `${targetUrl.origin}/`;
    const headers = new Headers({
      "user-agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      accept: request.headers.get("accept") || "*/*",
      referer,
    });
    const range = request.headers.get("range");
    if (range) headers.set("range", range);

    const upstream = await fetch(targetUrl, { headers, redirect: "follow" });

    const respHeaders = new Headers(upstream.headers);
    respHeaders.set("access-control-allow-origin", "*");
    return new Response(upstream.body, { status: upstream.status, headers: respHeaders });
  },
};
