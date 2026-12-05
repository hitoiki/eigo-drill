// 英語ドリルの Service Worker：一度読んだファイルを端末に保存し、2回目からはオフラインでも動かす。
// - ページ・単語 JSON など（SHELL）：ネット優先。つながらなければ保存した版を使う（更新がすぐ反映される）
// - 音声モデル・辞書・外部ライブラリなど：保存した版を優先（大きく、版も固定なので取り直さない）
// SHELL を変えたら VERSION を上げる。音声などの保存（FILES）は VERSION を上げても消えない
const VERSION = "v1";
const SHELL_CACHE = `shell-${VERSION}`;
const FILES_CACHE = "files-1";
const SHELL = [
  "./", "index.html", "manifest.webmanifest", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
  "app/jisei.html", "app/eigo_drill_wake_lock.html", "app/verb.html",
  "app/jisei_verbs.json", "app/eigo_adjectives.json", "app/verb_flashcards.json",
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(SHELL_CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith("shell-") && k !== SHELL_CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const isShell = url => url.origin === location.origin && !url.pathname.includes("/voice/") && !url.pathname.includes("/icons/");

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || req.headers.has("range")) return;
  const url = new URL(req.url);
  if (!/^https?:$/.test(url.protocol)) return;
  e.respondWith(isShell(url) ? networkFirst(req) : cacheFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(SHELL_CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(req, res.clone());
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(FILES_CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") cache.put(req, res.clone()).catch(() => {}); // 容量不足などで保存できなくても動作は続ける
  return res;
}
