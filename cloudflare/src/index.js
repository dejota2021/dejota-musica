// dejota-store — almacén interno en Cloudflare (gratis, sin cuota de egreso).
//
// Replica el contrato de api/_store.js (Vercel) detrás de una API HTTP
// interna y segura, para salir de Supabase/Firestore:
//
//   GET    /health            público, sin datos (solo estado de bindings)
//   GET    /store/<path>      bytes (con Range real -> 206) o ?meta=1
//   HEAD   /store/<path>      solo cabeceras/meta
//   PUT    /store/<path>      escribe; si el hash no cambió, no gasta escritura
//   DELETE /store/<path>      borra objeto + meta (idempotente)
//
// Todo /store/* exige `Authorization: Bearer <STORE_SECRET>` (secreto de
// Worker: `wrangler secret put STORE_SECRET`, nunca en el repo). Sin
// secreto configurado el Worker falla cerrado (503), nunca abierto.
//
// Reparto de almacenamiento:
//   - JSON y binarios -> R2 binding AUDIO (26 dic 2026, KV al 90%:
//     biblioteca/notas/actividad ya no viven en KV). La meta vive en el
//     customMetadata del objeto R2; KV `meta:<path>` queda solo como
//     puntero de versión/respaldo y la copia JSON vieja en KV se conserva
//     como respaldo hasta verificar la migración (nunca se borra aquí).
//   - GET /store/* se sirve de Cache API 60 s tras autorizar: lecturas
//     repetidas no tocan KV ni R2; PUT/DELETE invalidan la entrada.
//   - Meta siempre: { path, size, hash (sha256 hex), contentType,
//     storage: "kv"|"r2", updatedAt }.
//
// Las rutas son las mismas de siempre (album.json, cover.jpg,
// parts/<id>-<size>/<i>.bin, pending/<id>.wav...), así el cliente en
// Vercel solo cambia de transporte, no de nombres.

const JSON_MAX_BYTES = 24 * 1024 * 1024; // tope prudente también en R2
const DEFAULT_MAX_BYTES = 95 * 1024 * 1024; // el PUT se bufferiza para hashear

const EXT_TYPES = {
  json: "application/json",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  opus: "audio/opus",
  flac: "audio/flac",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
  txt: "text/plain; charset=utf-8",
  bin: "application/octet-stream",
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      if (request.method === "OPTIONS") return preflight(env);
      if (url.pathname === "/health" || url.pathname === "/") {
        if (request.method !== "GET" && request.method !== "HEAD")
          return json(env, 405, { ok: false, error: "method_not_allowed" });
        return health(request, env);
      }
      if (url.pathname.startsWith("/audio/")) {
        // Reproducción pública solo audio/ligera/portada versionados:
        // bytes directos de R2, cero Vercel y cero egress cobrado.
        if (request.method !== "GET" && request.method !== "HEAD")
          return json(env, 405, { ok: false, error: "method_not_allowed" });
        const path = parsePath(url.pathname.slice("/audio/".length));
        if (!path || !/^(audio|light)\/[A-Za-z0-9_-]+\.(mp3|m4a|wav)$/.test(path) &&
            !/^(cover(-[A-Za-z0-9_-]+)?|mute-foto-\d+)\.jpg$/.test(path))
          return json(env, 400, { ok: false, error: "bad_path" });
        if (!env.AUDIO || !env.DATA)
          return json(env, 503, { ok: false, error: "bindings_not_configured" });
        return handleGet(request, env, url, path, true);
      }
      if (url.pathname.startsWith("/store/")) {
        const auth = await authorize(request, env);
        if (auth) return auth; // respuesta de error ya construida
        const path = parsePath(url.pathname.slice("/store/".length));
        if (!path) return json(env, 400, { ok: false, error: "bad_path" });
        switch (request.method) {
          case "GET":
          case "HEAD":
            return handleGet(request, env, url, path);
          case "PUT":
            return handlePut(request, env, path);
          case "DELETE":
            return handleDelete(env, path);
          default:
            return json(env, 405, { ok: false, error: "method_not_allowed" });
        }
      }
      return json(env, 404, { ok: false, error: "not_found" });
    } catch (err) {
      console.error("dejota-store", request.method, url.pathname,
        String((err && err.message) || err).slice(0, 200));
      return json(env, 500, { ok: false, error: "internal" });
    }
  },
};

/* ---------------- salud / CORS / respuestas ---------------- */

function health(request, env) {
  const body = {
    ok: true,
    service: "dejota-store",
    bindings: { AUDIO: !!env.AUDIO, DATA: !!env.DATA },
    secretConfigured: !!env.STORE_SECRET,
  };
  if (request.method === "HEAD") {
    return new Response(null, { status: 200, headers: corsHeaders(env) });
  }
  return json(env, 200, body);
}

function corsOrigin(env) {
  return (env.CORS_ORIGIN || "*").trim() || "*";
}

function corsHeaders(env) {
  return {
    "Access-Control-Allow-Origin": corsOrigin(env),
    "Access-Control-Allow-Methods": "GET, HEAD, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers":
      "Authorization, Content-Type, Range, If-None-Match, X-Content-Sha256",
    "Access-Control-Expose-Headers":
      "Content-Range, Accept-Ranges, Content-Length, Content-Type, ETag, " +
      "X-Store-Hash, X-Store-Size, X-Store-Storage, X-Store-Updated-At",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin, Authorization, Range",
  };
}

function preflight(env) {
  return new Response(null, { status: 204, headers: corsHeaders(env) });
}

function json(env, status, obj, extraHeaders) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      ...corsHeaders(env),
      "Content-Type": "application/json",
      "Cache-Control": "private, no-store",
      ...(extraHeaders || {}),
    },
  });
}

/* ---------------- autenticación ---------------- */

// Comparación en tiempo constante sobre los digests: ni la longitud ni el
// contenido del secreto se filtran por timing.
async function authorize(request, env) {
  if (!env.STORE_SECRET)
    return json(env, 503, { ok: false, error: "secret_not_configured" });
  if (!env.AUDIO || !env.DATA)
    return json(env, 503, { ok: false, error: "bindings_not_configured" });
  const header = request.headers.get("Authorization") || "";
  const presented = header.startsWith("Bearer ") ? header.slice(7) : "";
  const [a, b] = await Promise.all([
    sha256Bytes(presented),
    sha256Bytes(env.STORE_SECRET),
  ]);
  let diff = presented.length === 0 ? 1 : 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  if (diff !== 0)
    return json(env, 401, { ok: false, error: "unauthorized" },
      { "WWW-Authenticate": "Bearer" });
  return null;
}

/* ---------------- rutas y meta ---------------- */

// Ruta lógica del almacén: segmentos separados por "/", sin "..", sin
// vacíos, sin backslash ni controles. Se decodifica segmento a segmento
// para que un %2F no cuele un separador extra.
function parsePath(raw) {
  if (!raw || raw.length > 512) return null;
  const segments = [];
  for (const part of raw.split("/")) {
    let seg;
    try { seg = decodeURIComponent(part); } catch { return null; }
    if (!seg || seg === "." || seg === "..") return null;
    if (/[\\\u0000-\u001f\u007f]/.test(seg)) return null;
    segments.push(seg);
  }
  return segments.join("/");
}

function inferContentType(path, headerType) {
  const given = (headerType || "").split(";")[0].trim().toLowerCase();
  if (given && given !== "application/octet-stream") return given;
  const ext = (path.split(".").pop() || "").toLowerCase();
  return EXT_TYPES[ext] || given || "application/octet-stream";
}

function isJsonPath(path, contentType) {
  return path.toLowerCase().endsWith(".json") ||
    contentType === "application/json";
}

const kvDataKey = (path) => "data:" + path;
const kvMetaKey = (path) => "meta:" + path;

async function readKvMeta(env, path) {
  const raw = await env.DATA.get(kvMetaKey(path));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

// Meta vigente venga de donde venga: KV (binarios), metadata KV (JSON) o
// customMetadata de R2 (respaldo). null si el objeto no existe.
async function resolveMeta(env, path) {
  // R2 primero: cero operaciones KV en la lectura normal.
  const head = await env.AUDIO.head(path);
  if (head) return metaFromR2(path, head);
  const meta = await readKvMeta(env, path);
  if (meta) return meta;
  const kv = await env.DATA.getWithMetadata(kvDataKey(path), "arrayBuffer");
  if (kv && kv.value !== null && kv.metadata) return kv.metadata;
  if (kv && kv.value !== null) {
    return {
      path, size: kv.value.byteLength, hash: null,
      contentType: inferContentType(path, null), storage: "kv",
      updatedAt: null,
    };
  }
  return null;
}

function metaFromR2(path, obj) {
  const cm = obj.customMetadata || {};
  return {
    path,
    size: obj.size,
    hash: cm.hash || null,
    contentType:
      (obj.httpMetadata && obj.httpMetadata.contentType) ||
      cm.contentType || inferContentType(path, null),
    storage: "r2",
    updatedAt: cm.updatedAt || null,
  };
}

function metaHeaders(meta) {
  const h = {
    "Content-Type": meta.contentType || "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "X-Store-Size": String(meta.size),
    "X-Store-Storage": meta.storage,
  };
  if (meta.hash) {
    h["X-Store-Hash"] = meta.hash;
    h.ETag = '"' + meta.hash + '"';
  }
  if (meta.updatedAt) h["X-Store-Updated-At"] = meta.updatedAt;
  return h;
}

/* ---------------- GET / HEAD ---------------- */

const storeCacheKey = (path, metaOnly) =>
  new Request("https://dejota-store.cache/store/" +
    encodeURIComponent(path) + (metaOnly ? "?meta=1" : ""));
async function invalidateStoreCache(path) {
  try {
    const cache = caches.default;
    await Promise.all([
      cache.delete(storeCacheKey(path, false)),
      cache.delete(storeCacheKey(path, true)),
    ]);
  } catch {}
}
async function handleGet(request, env, url, path, publicAudio) {
  const cacheable = !publicAudio && request.method === "GET" &&
    !request.headers.get("Range") &&
    !request.headers.get("If-None-Match");
  if (cacheable) {
    try {
      const hit = await caches.default.match(
        storeCacheKey(path, url.searchParams.get("meta") === "1"));
      if (hit) return hit;
    } catch {}
  }
  const res = await handleGetOrigin(request, env, url, path, publicAudio);
  if (cacheable && res.status === 200) {
    try {
      const copy = new Response(res.clone().body, res);
      copy.headers.set("Cache-Control", "private, max-age=60");
      await caches.default.put(
        storeCacheKey(path, url.searchParams.get("meta") === "1"), copy);
    } catch {}
  }
  return res;
}
async function handleGetOrigin(request, env, url, path, publicAudio) {
  const meta = await resolveMeta(env, path);
  if (!meta) return json(env, 404, { ok: false, error: "not_found", path });

  if (url.searchParams.get("meta") === "1") {
    return json(env, 200, { ok: true, ...meta });
  }

  const total = meta.size;
  const range = parseRange(request.headers.get("Range"), total);
  if (range && range.unsatisfiable) {
    return json(env, 416,
      { ok: false, error: "range_not_satisfiable", path, size: total },
      { "Content-Range": "bytes */" + total, "Accept-Ranges": "bytes" });
  }

  const ifNoneMatch = request.headers.get("If-None-Match");
  if (!range && meta.hash && ifNoneMatch &&
      (ifNoneMatch.trim() === "*" ||
       ifNoneMatch.split(",").map((s) => s.trim())
         .includes('"' + meta.hash + '"'))) {
    return new Response(null, {
      status: 304,
      headers: { ...corsHeaders(env), ...metaHeaders(meta) },
    });
  }

  const start = range ? range.start : 0;
  const end = range ? range.end : total - 1;
  const length = total === 0 ? 0 : end - start + 1;
  const headers = {
    ...corsHeaders(env),
    ...metaHeaders(meta),
    "Content-Length": String(length),
  };
  if (range) headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
  if (publicAudio) headers["Cache-Control"] = "public, max-age=31536000, immutable";
  if (url.searchParams.get("download") === "1") {
    const name = path.split("/").pop().replace(/["\r\n]/g, "_");
    headers["Content-Disposition"] = `attachment; filename="${name}"`;
  }
  const status = range ? 206 : 200;
  if (request.method === "HEAD" || length === 0) {
    return new Response(null, { status, headers });
  }

  // Bytes: de donde diga la meta; si ese lado falta (migración a medias),
  // se prueba el otro antes de dar 404. En R2 el Range baja nativo: solo
  // viajan los bytes pedidos, igual que el getRaw de _store.js.
  let body = null;
  if (meta.storage === "kv") {
    body = await readKvSlice(env, path, start, end);
    if (!body) body = await readR2Slice(env, path, start, length);
  } else {
    body = await readR2Slice(env, path, start, length);
    if (!body) body = await readKvSlice(env, path, start, end);
  }
  if (!body) return json(env, 404, { ok: false, error: "not_found", path });
  return new Response(body, { status, headers });
}

async function readKvSlice(env, path, start, end) {
  const buf = await env.DATA.get(kvDataKey(path), "arrayBuffer");
  if (!buf) return null;
  return buf.slice(start, end + 1);
}

async function readR2Slice(env, path, start, length) {
  const obj = await env.AUDIO.get(path, {
    range: { offset: start, length },
  });
  return obj ? obj.body : null;
}

// Un solo rango (lo que pide un reproductor). Malformado o multi-rango se
// ignora y se sirve completo, como manda RFC 9110; bien formado pero
// fuera del objeto -> 416.
function parseRange(header, total) {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (!m[1] && !m[2])) return null;
  if (total === 0) return { unsatisfiable: true };
  let start, end;
  if (!m[1]) {
    const suffix = Number(m[2]);
    if (suffix === 0) return { unsatisfiable: true };
    start = Math.max(0, total - suffix);
    end = total - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Number(m[2]) : total - 1;
    if (start >= total || start > end) return { unsatisfiable: true };
    end = Math.min(end, total - 1);
  }
  return { start, end };
}

/* ---------------- PUT ---------------- */

async function handlePut(request, env, path) {
  const maxBytes = Math.min(
    Number(env.MAX_BYTES) || DEFAULT_MAX_BYTES, DEFAULT_MAX_BYTES);
  const declared = Number(request.headers.get("Content-Length") || 0);
  if (declared > maxBytes)
    return json(env, 413, { ok: false, error: "too_large", maxBytes });

  const buf = await request.arrayBuffer();
  if (buf.byteLength > maxBytes)
    return json(env, 413, { ok: false, error: "too_large", maxBytes });

  const contentType = inferContentType(
    path, request.headers.get("Content-Type"));
  const storage = "r2"; // JSON también a R2 (KV solo puntero)
  if (storage === "kv" && buf.byteLength > JSON_MAX_BYTES) {
    return json(env, 413, {
      ok: false, error: "json_too_large", maxBytes: JSON_MAX_BYTES,
    });
  }

  const hash = await sha256Hex(buf);
  const expected = (request.headers.get("X-Content-Sha256") || "")
    .trim().toLowerCase();
  if (expected && expected !== hash)
    return json(env, 400, { ok: false, error: "hash_mismatch", hash });

  // Escritura solo si cambió (regla de _store.js): re-sincronizar lo mismo
  // no gasta operaciones de KV/R2. Se verifica que el objeto siga ahí para
  // no dar por bueno un meta huérfano.
  const prev = await resolveMeta(env, path);
  if (prev && prev.hash === hash && prev.size === buf.byteLength &&
      prev.storage === storage && await objectExists(env, path, storage)) {
    return json(env, 200, { ok: true, ...prev, skipped: true });
  }

  const meta = {
    path,
    size: buf.byteLength,
    hash,
    contentType,
    storage,
    updatedAt: new Date().toISOString(),
  };

  await env.AUDIO.put(path, buf, {
    httpMetadata: { contentType },
    customMetadata: {
      hash, contentType, updatedAt: meta.updatedAt,
      size: String(meta.size),
    },
  });
  // KV solo puntero de versión. Si había JSON viejo en KV queda como
  // respaldo de migración: no se borra en este cambio.
  await env.DATA.put(kvMetaKey(path), JSON.stringify(meta));
  await invalidateStoreCache(path);

  return json(env, prev ? 200 : 201, { ok: true, ...meta, skipped: false });
}

async function objectExists(env, path, storage) {
  if (storage === "r2") return !!(await env.AUDIO.head(path));
  return (await env.DATA.get(kvDataKey(path), "arrayBuffer")) !== null;
}

/* ---------------- DELETE ---------------- */

async function handleDelete(env, path) {
  const prev = await resolveMeta(env, path);
  await Promise.all([
    env.AUDIO.delete(path),
    env.DATA.delete(kvDataKey(path)),
    env.DATA.delete(kvMetaKey(path)),
  ]);
  await invalidateStoreCache(path);
  return json(env, 200, { ok: true, path, existed: !!prev });
}

/* ---------------- hash ---------------- */

async function sha256Bytes(data) {
  const bytes = typeof data === "string"
    ? new TextEncoder().encode(data)
    : data;
  return new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
}

async function sha256Hex(data) {
  const digest = await sha256Bytes(data);
  return [...digest].map((b) => b.toString(16).padStart(2, "0")).join("");
}
