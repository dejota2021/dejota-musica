/* dejota-musica — service worker offline (25 dic 2026).
   - Página y datos: red primero (siempre lo vivo), última copia buena
     si no hay conexión: la web abre en modo avión con su biblioteca.
   - Audio: solo la canción COMPLETA guardada por offline.js tras
     escucharla; los rangos se recortan de esa copia (seek y avance
     sin conexión). Si no está guardada, el respaldo va directo a
     GitHub/CDN: cero bytes de audio por Vercel. */
var SHELL = "mood-shell-v15"; // v15: listas sin cortar + autoplay entre álbumes con reintento (28 dic 2026)
var DATA = "mood-data-v6";
var AUDIO = "mood-audio-v1"; // no renombrar: aquí vive la música guardada
var SCOPE = self.registration.scope;
var SHELL_URLS = ["", "index.html", "espacio.html", "sony-camps.html",
  "404.html", "data.js", "shim.js", "offline.js", "faceid.js", "manifest.webmanifest",
  "favicon.ico", "assets/portada.jpg", "assets/favicon-32.png",
  "assets/apple-touch-icon.png", "assets/icon-192.png",
  "assets/icon-512.png"].map(function (p) { return new URL(p, SCOPE).href; });

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(SHELL)
    .then(function (c) {
      return Promise.allSettled(SHELL_URLS.map(function (u) { return c.add(u); }));
    })
    .then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys()
    .then(function (keys) {
      return Promise.all(keys
        .filter(function (k) { return [SHELL, DATA, AUDIO].indexOf(k) === -1; })
        .map(function (k) { return caches.delete(k); }));
    })
    .then(function () { return self.clients.claim(); }));
});

function audioKey(url) {
  return new URL("api/audio?id=" +
    encodeURIComponent(url.searchParams.get("id") || "") + "&v=" +
    encodeURIComponent(url.searchParams.get("v") || "") + "&q=" +
    encodeURIComponent(url.searchParams.get("q") || "aac192"), SCOPE).href;
}

async function serveAudio(req, url) {
  var cache = await caches.open(AUDIO);
  var hit = await cache.match(audioKey(url));
  if (!hit) {
    /* No guardada: directo a GitHub/CDN, nunca bytes por Vercel. */
    var id = encodeURIComponent(url.searchParams.get("id") || "");
    var vq = url.searchParams.get("v")
      ? "?v=" + encodeURIComponent(url.searchParams.get("v")) : "";
    var fuentes = [
      "https://dejota2021.github.io/dejota-musica/audio/" + id + ".m4a" + vq,
      "https://cdn.jsdelivr.net/gh/dejota2021/dejota-musica@main/audio/" + id + ".m4a" + vq,
      "https://raw.githubusercontent.com/dejota2021/dejota-musica/main/audio/" + id + ".m4a" + vq];
    var headers = {};
    if (req.headers.get("range")) headers.Range = req.headers.get("range");
    var ultimo = null;
    for (var i = 0; i < fuentes.length; i++) {
      try {
        var r = await fetch(fuentes[i], { headers: headers, mode: "cors" });
        if (r.ok || r.status === 206) return r;
        ultimo = r;
      } catch (e) { ultimo = e; }
    }
    if (ultimo instanceof Response) return ultimo;
    throw ultimo || new Error("audio sin fuente");
  }
  var buf = await hit.arrayBuffer();
  var type = hit.headers.get("Content-Type") || "audio/mp4";
  var base = { "Content-Type": type, "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "X-Audio-Source": "offline-cache" };
  var range = req.headers.get("range");
  var m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === "" && m[2] === "")) {
    base["Content-Length"] = String(buf.byteLength);
    return new Response(buf, { status: 200, headers: base });
  }
  var start, end;
  if (m[1] === "") {
    var n = Math.min(Number(m[2]), buf.byteLength);
    start = buf.byteLength - n; end = buf.byteLength - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? buf.byteLength - 1
      : Math.min(Number(m[2]), buf.byteLength - 1);
  }
  if (start > end || start >= buf.byteLength) {
    base["Content-Range"] = "bytes */" + buf.byteLength;
    return new Response(null, { status: 416, headers: base });
  }
  var slice = buf.slice(start, end + 1);
  base["Content-Length"] = String(slice.byteLength);
  base["Content-Range"] = "bytes " + start + "-" + end + "/" + buf.byteLength;
  return new Response(slice, { status: 206, headers: base });
}

async function networkFirst(req, cacheName, fallbackUrls, storeUrl) {
  var cache = await caches.open(cacheName);
  try {
    var res = await fetch(req);
    if (res.ok) cache.put(storeUrl || req, res.clone()).catch(function () {});
    return res;
  } catch (e) {
    var hit = await cache.match(storeUrl || req, { ignoreSearch: true });
    if (!hit && fallbackUrls) {
      for (var i = 0; i < fallbackUrls.length && !hit; i++)
        hit = await cache.match(fallbackUrls[i]);
    }
    if (!hit) throw e;
    var headers = new Headers(hit.headers);
    headers.set("X-From-Cache", "1");
    return new Response(await hit.arrayBuffer(),
      { status: hit.status, statusText: hit.statusText, headers: headers });
  }
}

function relUrl(pathname) {
  var scopePath = new URL(SCOPE).pathname;
  var rel = pathname.indexOf(scopePath) === 0
    ? pathname.slice(scopePath.length) : pathname.replace(/^\//, "");
  return new URL(rel || "index.html", SCOPE).href;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);

  if (/\/api\/cover$/.test(url.pathname)) {
    /* Portadas de álbumes (también cross-origin desde el backend):
       red primero, copia offline guardada por offline.js si no hay
       conexión. Todos los álbumes y los futuros. */
    e.respondWith(networkFirst(req, DATA)); return;
  }
  if (url.origin !== self.location.origin) {
    if (/fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) ||
        url.hostname === "drive.google.com") {
      e.respondWith(caches.open(SHELL).then(async function (cache) {
        var hit = await cache.match(req);
        if (hit) return hit;
        var res = await fetch(req);
        if (res.ok || res.type === "opaque")
          cache.put(req, res.clone()).catch(function () {});
        return res;
      }));
    }
    return;
  }

  if (/\/api\/audio$/.test(url.pathname)) {
    e.respondWith(serveAudio(req, url)); return;
  }
  if (/\/api\/(album|lyrics|cover|espacio|notas)$/.test(url.pathname)) {
    e.respondWith(networkFirst(req, DATA)); return;
  }
  if (req.mode === "navigate") {
    var fallbacks = /espacio/.test(url.pathname)
      ? [new URL("espacio.html", SCOPE).href]
      : /sony-camps/.test(url.pathname)
        ? [new URL("sony-camps.html", SCOPE).href]
        : [new URL("index.html", SCOPE).href, SCOPE];
    e.respondWith(networkFirst(req, SHELL, fallbacks,
      relUrl(url.pathname)));
    return;
  }
  if (/\.(js|css|webmanifest|ico|png|jpg|jpeg|webp|svg)$/.test(url.pathname)) {
    var clean = relUrl(url.pathname);
    e.respondWith(networkFirst(req, SHELL, [clean], clean));
  }
});
