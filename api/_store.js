// Almacén gratuito de bajo consumo (23 dic 2026, Dejota: «gratis que no
// consuma tanto» y luego «Hazlo con Supabase gratis»). Backend principal:
// Supabase Storage, bucket PRIVADO (se crea solo en la primera escritura),
// activado con SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY en las variables
// de entorno de Vercel (solo servidor, nunca en el cliente ni en el repo).
// Rangos reales: el Range viaja a Supabase y solo bajan los bytes pedidos;
// JSON con caché SWR en memoria; escrituras solo si cambió el hash
// (sidecar .meta.json por objeto). Sin esas variables, respaldo temporal
// Firestore empresa-6fccc optimizado (abajo) para no dejar la web caída
// mientras Dejota conecta Supabase; al conectar, el espacio Playlist
// resincroniza todo al bucket y Firestore deja de usarse.
//
//  - Todo vive en la colección `almacen2027mood`: un doc meta por ruta
//    {size,chunks,hash,contentType} + trozos base64 de 600 KB en docs
//    `<ruta>__<i>`. Nada de listados ni consultas: rutas conocidas.
//  - Audio por rangos REALES: getRaw con Range trae solo los trozos que
//    solapan el rango pedido (antes: flujo completo recortado, la causa
//    del consumo). Trozos cacheados en memoria de la instancia (LRU).
//  - JSON con caché en memoria + stale-while-revalidate: los polls de
//    hooks/web no se traducen en una lectura Firestore por poll; la
//    revalidación en fondo está acotada por el TTL de cada ruta y las
//    escrituras propias actualizan la caché al instante.
//  - Escrituras solo si cambió el hash (JSON y binarios versionados):
//    re-sincronizar lo mismo no gasta escrituras.
// Cuota gratuita Firestore: 50.000 lecturas/día, 20.000 escrituras/día,
// 1 GiB almacenado, 10 GiB de salida/mes. Con este diseño el consumo
// diario estimado es de unos pocos miles de lecturas (ver README).
// Riesgo conocido: reglas de empresa abiertas + clave web pública (la
// misma que ya sirve empresa.dejota.art); endurecer exige reglas
// autenticadas en Firebase, trabajo aparte ya conocido por Dejota.
const crypto = require("crypto");

const PROJECT = "empresa-6fccc";
const API_KEY = "AIzaSyDNAHps0MHN3iLJht-VxvsKznhZvWb-JFA"; // clave web pública de empresa
const COL = "almacen2027mood";
const BASE = "https://firestore.googleapis.com/v1/projects/" + PROJECT +
  "/databases/(default)/documents";
const CHUNK = 600 * 1024; // bytes binarios por trozo (base64 ~800 KB < 1 MiB)

/* ---------- Supabase Storage (bucket privado) --------------------------- */
const SB_URL = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || "";
const SB_BUCKET = process.env.SUPABASE_BUCKET || "musica-dejota";
const sbEnabled = () => !!(SB_URL && SB_KEY);
const sbObjUrl = path => SB_URL + "/storage/v1/object/" + SB_BUCKET + "/" +
  path.split("/").map(encodeURIComponent).join("/");
const sbAuthUrl = path => SB_URL + "/storage/v1/object/authenticated/" +
  SB_BUCKET + "/" + path.split("/").map(encodeURIComponent).join("/");
const sbHeaders = extra => Object.assign(
  { Authorization: "Bearer " + SB_KEY, apikey: SB_KEY }, extra || {});
let sbBucketReady = null;
function sbEnsureBucket() {
  if (!sbBucketReady) sbBucketReady = (async () => {
    const r = await fetch(SB_URL + "/storage/v1/bucket", {
      method: "POST", headers: sbHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ id: SB_BUCKET, name: SB_BUCKET, public: false }),
    }).catch(() => null);
    // 200 creado; 400/409 ya existe: ambos sirven.
    if (r && !r.ok && r.status !== 400 && r.status !== 409)
      console.error("supabase bucket", r.status);
  })();
  return sbBucketReady;
}
async function sbGetMeta(path) {
  const r = await fetch(sbObjUrl(path + ".meta.json"), { headers: sbHeaders() })
    .catch(() => null);
  if (r && r.ok) { const m = await r.json().catch(() => null); if (m) return m; }
  const h = await fetch(sbObjUrl(path), { method: "HEAD", headers: sbHeaders() })
    .catch(() => null);
  if (!h || !h.ok) return null;
  return { size: Number(h.headers.get("content-length") || 0), hash: null,
           contentType: h.headers.get("content-type") || null };
}
async function sbPut(path, buf, contentType, hash) {
  await sbEnsureBucket();
  const up = async (p, body, ct) => {
    // JSON mutable (enlaces, biblioteca, letras) jamás con caché larga:
    // con 31536000 Supabase/CDN servía la versión vieja tras escribir
    // (enlace recién creado «no existe», desactivado seguía vivo).
    const r = await fetch(sbObjUrl(p), { method: "POST",
      headers: sbHeaders({ "Content-Type": ct, "x-upsert": "true",
        "cache-control": (ct === "application/json" || ct === "image/jpeg") ? "0" : "31536000" }), body });
    if (!r.ok) throw new Error("supabase put " + r.status + " " +
      (await r.text().catch(() => "")).slice(0, 160));
  };
  await up(path, buf, contentType || "application/octet-stream");
  await up(path + ".meta.json", Buffer.from(JSON.stringify(
    { size: buf.length, hash, contentType: contentType || null }), "utf8"),
    "application/json");
}
// URL firmada de Supabase Storage: la reproducción baja los bytes
// directo de Supabase (rangos incluidos) y Vercel solo responde el
// 302, sin Usage por reproducción (25 dic 2026: audio directo al subir).
async function sbSignedUrl(path, expiresIn) {
  if (cfEnabled()) return cfPublicUrl(path);
  if (!sbEnabled()) return null;
  const r = await fetch(SB_URL + "/storage/v1/object/sign/" + SB_BUCKET + "/" +
    path.split("/").map(encodeURIComponent).join("/"), {
    method: "POST",
    headers: sbHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ expiresIn: expiresIn || 3600 }),
  }).catch(() => null);
  if (!r || !r.ok) return null;
  const j = await r.json().catch(() => null);
  const signed = j && (j.signedURL || j.signedUrl);
  if (!signed) return null;
  return signed.startsWith("http") ? signed : SB_URL + "/storage/v1" + signed;
}
async function sbDelete(paths) {
  const prefixes = [];
  for (const p of paths) prefixes.push(p, p + ".meta.json");
  await fetch(SB_URL + "/storage/v1/object/" + SB_BUCKET, { method: "DELETE",
    headers: sbHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ prefixes }) }).catch(() => null);
}


/* ---------- Cloudflare Worker + R2/KV (migración 25 dic 2026) ---------- */
// Principal desde 25 dic 2026 noche: CLOUDFLARE_STORE_URL +
// CLOUDFLARE_STORE_SECRET en Vercel (Worker dejota-store, R2+KV). R2: audio/pedazos/binarios sin egress; KV: JSON/metadatos.
// Sin esas variables no cambia nada: Supabase+Firestore siguen de respaldo.
const CF_URL=(process.env.CLOUDFLARE_STORE_URL||"").replace(/\/+$/,"");
const CF_SECRET=process.env.CLOUDFLARE_STORE_SECRET||"";
const cfEnabled=()=>!!(CF_URL&&CF_SECRET);
const cfPath=path=>path.split("/").map(encodeURIComponent).join("/");
const cfHeaders=extra=>Object.assign({Authorization:"Bearer "+CF_SECRET},extra||{});
async function cfFetch(url,opts){
 // workers.dev corta alguna conexión suelta (25 dic 2026): un reintento.
 for(let i=0;i<2;i++){ const r=await fetch(url,opts).catch(()=>null); if(r) return r; }
 return null;
}
async function cfGetMeta(path){
 const r=await cfFetch(CF_URL+"/store/"+cfPath(path)+"?meta=1",{headers:cfHeaders(),cache:"no-store"});
 if(!r||!r.ok)return null; const m=await r.json().catch(()=>null);
 return m&&m.size!=null?{size:Number(m.size),hash:m.hash||null,contentType:m.contentType||null}:null;
}
async function cfPut(path,buf,contentType,hash){
 const r=await cfFetch(CF_URL+"/store/"+cfPath(path),{method:"PUT",headers:cfHeaders({"Content-Type":contentType||"application/octet-stream","X-Content-Sha256":hash}),body:buf});
 if(!r||!r.ok)throw new Error("cloudflare put "+r.status+" "+(await r.text().catch(()=>"")).slice(0,160));
}
async function cfGet(path,range){
 return cfFetch(CF_URL+"/store/"+cfPath(path),{headers:cfHeaders(range?{Range:range}:{}),cache:"no-store"});
}
async function cfDelete(paths){
 await Promise.all(paths.map(path=>fetch(CF_URL+"/store/"+cfPath(path),{method:"DELETE",headers:cfHeaders()}).catch(()=>null)));
}
function cfPublicUrl(path){return cfEnabled()?CF_URL+"/audio/"+cfPath(path):null;}

const docId = path => Buffer.from(path, "utf8").toString("base64url");
const docUrl = id => BASE + "/" + COL + "/" + id + "?key=" + API_KEY;

async function fsFetch(url, opts) {
  // Timeout duro: con la cuota de lectura agotada (429, 23 dic 2026) el
  // cuerpo de /api/audio nunca llegaba y el cliente colgaba 120 s x4.
  const r = await fetch(url, { ...(opts || {}),
    signal: (opts && opts.signal) || AbortSignal.timeout(15000) });
  if (r.status === 404) return null;
  if (!r.ok) {
    const t = await r.text().catch(() => "");
    const e = new Error("firestore " + r.status + " " + t.slice(0, 160));
    e.status = r.status;
    throw e;
  }
  return r.json().catch(() => ({}));
}
const fieldsOf = doc => (doc && doc.fields) || {};
const strF = (doc, k) => fieldsOf(doc)[k] && fieldsOf(doc)[k].stringValue;
const intF = (doc, k) => fieldsOf(doc)[k] ? Number(fieldsOf(doc)[k].integerValue || 0) : 0;

async function getDoc(id) { return fsFetch(docUrl(id)); }
async function putDoc(id, fields) {
  return fsFetch(docUrl(id), {
    method: "PATCH", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ fields }),
  });
}
async function deleteDoc(id) {
  try { await fsFetch(docUrl(id), { method: "DELETE" }); } catch (e) {}
}

/* ---------- caché JSON en memoria, stale-while-revalidate ------------- */
const jsonCache = new Map(); // path -> {at, value, hash}
const refreshing = new Map(); // path -> Promise

function hashOf(x) {
  return crypto.createHash("sha256")
    .update(typeof x === "string" || Buffer.isBuffer(x) ? x : JSON.stringify(x))
    .digest("hex");
}

async function fetchJsonFresh(path) {
  const buf = await readRawBuffer(path);
  if (!buf) return null;
  return JSON.parse(buf.toString("utf8"));
}

async function readJson(path, ttlMs) {
  const ttl = ttlMs == null ? 10000 : ttlMs;
  const hit = jsonCache.get(path);
  if (hit && hit.value != null) {
    if (Date.now() - hit.at >= ttl && !refreshing.has(path)) {
      const p = fetchJsonFresh(path).then(v => {
        if (v != null) jsonCache.set(path, { at: Date.now(), value: v, hash: hashOf(v) });
        else hit.at = Date.now();
      }).catch(() => { hit.at = Date.now(); })
        .finally(() => refreshing.delete(path));
      refreshing.set(path, p);
    }
    return JSON.parse(JSON.stringify(hit.value));
  }
  if (hit && Date.now() - hit.at < Math.max(ttl, 15000)) return null;
  try {
    const value = await fetchJsonFresh(path);
    jsonCache.set(path, { at: Date.now(), value, hash: value == null ? null : hashOf(value) });
    return value == null ? null : JSON.parse(JSON.stringify(value));
  } catch (e) {
    console.error("store readJson error", path, String(e && e.message || e).slice(0, 200));
    jsonCache.set(path, { at: Date.now(), value: null, hash: null });
    return null;
  }
}

// Escribe solo si cambió. Si la caché conoce el hash vigente no se lee
// nada de Firestore para comparar (antes cada writeJson leía el previo).
async function writeJson(path, value) {
  const hash = hashOf(value);
  const hit = jsonCache.get(path);
  if (hit && hit.hash === hash) { hit.at = Date.now(); return false; }
  if (!hit || hit.value == null) {
    const prev = await readJson(path, 0).catch(() => null);
    if (prev != null && hashOf(prev) === hash) return false;
  }
  await putRaw(path, Buffer.from(JSON.stringify(value), "utf8"), "application/json");
  jsonCache.set(path, { at: Date.now(), value: JSON.parse(JSON.stringify(value)), hash });
  return true;
}

/* ---------- binarios por trozos, rangos reales -------------------------- */
const metaCache = new Map();
const chunkCache = new Map();
let chunkBytes = 0;
const CHUNK_CACHE_CAP = 96 * 1024 * 1024;

function chunkGet(key) {
  const b = chunkCache.get(key);
  if (!b) return null;
  chunkCache.delete(key); chunkCache.set(key, b);
  return b;
}
function chunkPut(key, buf) {
  if (!buf || buf.length > CHUNK_CACHE_CAP) return;
  const old = chunkCache.get(key);
  if (old) { chunkBytes -= old.length; chunkCache.delete(key); }
  chunkCache.set(key, buf); chunkBytes += buf.length;
  while (chunkBytes > CHUNK_CACHE_CAP && chunkCache.size > 1) {
    const k = chunkCache.keys().next().value;
    chunkBytes -= chunkCache.get(k).length;
    chunkCache.delete(k);
  }
}

async function getMeta(path, maxAgeMs) {
  const hit = metaCache.get(path);
  if (hit && Date.now() - hit.at < (maxAgeMs == null ? 60000 : maxAgeMs)) return hit.meta;
  if (cfEnabled()) { const meta=await cfGetMeta(path); if(meta){metaCache.set(path,{at:Date.now(),meta});return meta;} }
  if (sbEnabled()) {
    let meta = await sbGetMeta(path);
    // Doble copia binaria (25 dic 2026, «Y QUE BENJI» trabada en 99%):
    // Supabase acepta escritura pero su lectura está en cuota; la copia
    // Firestore es la legible. Si Supabase no da hash/trozos, manda la
    // meta de Firestore para que getRaw pueda caer a ella.
    if (!meta || !meta.hash) {
      const fs = await getMetaFs(path).catch(() => null);
      if (fs && fs.chunks) meta = { ...(meta || {}), ...fs };
    }
    metaCache.set(path, { at: Date.now(), meta });
    return meta;
  }
  const doc = await getDoc(docId(path));
  const meta = doc ? {
    size: intF(doc, "size"), chunks: intF(doc, "chunks"),
    hash: strF(doc, "hash") || null, contentType: strF(doc, "contentType") || null,
  } : null;
  metaCache.set(path, { at: Date.now(), meta });
  return meta;
}

async function getMetaFs(path) {
  const doc = await getDoc(docId(path)).catch(() => null);
  return doc ? {
    size: intF(doc, "size"), chunks: intF(doc, "chunks"),
    hash: strF(doc, "hash") || null, contentType: strF(doc, "contentType") || null,
  } : null;
}
async function getChunk(path, i, fresh) {
  const key = path + "#" + i;
  const cached = fresh ? null : chunkGet(key);
  if (cached) return cached;
  const doc = await getDoc(docId(path) + "__" + i);
  const b64 = doc && strF(doc, "data");
  if (!b64) return null;
  const buf = Buffer.from(b64, "base64");
  chunkPut(key, buf);
  return buf;
}

async function readRawBuffer(path) {
  if (cfEnabled()) { const r=await cfGet(path); if(r&&r.ok) return Buffer.from(await r.arrayBuffer()); }
  if (sbEnabled() && path.endsWith(".json")) {
    // Doble copia JSON (25 dic 2026): Supabase escribía pero no dejaba
    // leer (cuota) y Firestore quedaba viejo/vacío -> álbumes y actividad
    // en cero. Se leen ambas y gana la más completa/nueva.
    const [sb, fs] = await Promise.all([
      fetch(sbAuthUrl(path) + "?v=" + Date.now(),
        { headers: sbHeaders(), cache: "no-store" })
        .then(async r => r && r.ok ? Buffer.from(await r.arrayBuffer()) : null)
        .catch(() => null),
      readRawBufferFs(path).catch(() => null),
    ]);
    // notas.json: fusionar ambas copias por id (25 dic 2026, «las
    // anotaciones dejaron de sincronizarse»): una copia vacía con
    // updatedAt más nuevo ganaba por score y las 13 notas reales
    // desaparecían del vivo; espacio y página leían cero.
    if (path === "notas.json" && sb && fs) {
      try {
        const a = JSON.parse(sb.toString("utf8")), b = JSON.parse(fs.toString("utf8"));
        const byId = new Map();
        for (const n of [...(a.notes || []), ...(b.notes || [])]) {
          const prev = byId.get(String(n.id));
          if (!prev || Number(n.updatedAt || 0) > Number(prev.updatedAt || 0) ||
              (Number(n.updatedAt || 0) === Number(prev.updatedAt || 0) && n.deleted && !prev.deleted))
            byId.set(String(n.id), n);
        }
        const byTrack = new Map();
        for (const c of [...(a.colors || []), ...(b.colors || [])]) {
          const prev = byTrack.get(String(c.trackId));
          if (!prev || Number(c.updatedAt || 0) > Number(prev.updatedAt || 0))
            byTrack.set(String(c.trackId), c);
        }
        return Buffer.from(JSON.stringify({ version: 1,
          updatedAt: Math.max(Number(a.updatedAt || 0), Number(b.updatedAt || 0)),
          notes: [...byId.values()], colors: [...byTrack.values()] }), "utf8");
      } catch (e) {}
    }
    const score = b => {
      if (!b) return -1;
      try {
        const j = JSON.parse(b.toString("utf8"));
        return (j.albums || []).length * 1e12 + (j.tracks || []).length * 1e9 +
          (j.notes || []).length * 1e9 + (j.events || []).length * 1e6 +
          Number(j.updatedAt || 0) / 1e6;
      } catch (e) { return 0; }
    };
    return score(sb) >= score(fs) ? sb : fs;
  }
  if (sbEnabled()) {
    // ?v= rompe la caché CDN de Supabase: enlaces.json se escribió antes
    // con cache-control de un año y la lectura fresca veía la versión
    // vieja ~20 s (enlace creado «no existe»). readRawBuffer solo lee JSON.
    const r = await fetch(sbAuthUrl(path) + "?v=" + Date.now(),
      { headers: sbHeaders(), cache: "no-store" }).catch(() => null);
    if (r && r.ok) return Buffer.from(await r.arrayBuffer());
    // Supabase caído/cuota (25 dic 2026: biblioteca y actividad en cero):
    // caer a la copia Firestore en vez de devolver vacío.
  }
  return readRawBufferFs(path);
}
async function readRawBufferFs(path) {
  const meta = await getMetaFs(path);
  if (!meta || !meta.chunks) return null;
  const parts = [];
  for (let i = 0; i < meta.chunks; i++) {
    const c = await getChunk(path, i, true); // fresco: JSON mutable, sin caché de trozos
    if (!c) return null;
    parts.push(c);
  }
  return Buffer.concat(parts).subarray(0, meta.size);
}

// putRaw: trocea y escribe solo si el hash cambió (rutas de audio
// versionadas e inmutables: re-subir lo mismo no gasta escrituras).
// Devuelve {url:null}: ya no hay URL pública directa; todo se sirve por
// /api/audio con caché CDN inmutable.
async function putRaw(path, body, contentType) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(body);
  const hash = hashOf(buf);
  const cachedMeta = metaCache.get(path);
  if (cachedMeta && cachedMeta.meta && cachedMeta.meta.hash === hash &&
      cachedMeta.meta.size === buf.length) return { url: null, skipped: true };
  const prev = await getMeta(path, 0).catch(() => null);
  const prevFs = sbEnabled() ? await getMetaFs(path).catch(() => null) : prev;
  if (prev && prev.hash === hash && prev.size === buf.length &&
      prevFs && prevFs.hash === hash && prevFs.size === buf.length)
    return { url: null, skipped: true };
  if (cfEnabled()) {
    try { await cfPut(path,buf,contentType,hash);
      metaCache.set(path,{at:Date.now(),meta:{size:buf.length,hash,contentType}});
      return {url:(path.startsWith("audio/")||path.startsWith("light/"))?cfPublicUrl(path):null,cloudflare:true};
    } catch(e){ console.error("cloudflare put fallo, respaldo legado",path,String(e&&e.message||e).slice(0,160)); }
  }
  if (sbEnabled()) {
    try {
      if (!(prev && prev.hash === hash && prev.size === buf.length))
        await sbPut(path, buf, contentType, hash);
      metaCache.set(path, { at: Date.now(), meta: { size: buf.length, hash, contentType } });
      // Doble copia SIEMPRE, también binarios/partes/letrasTemp: era
      // solo JSON y el audio nuevo quedaba escrito en Supabase pero
      // ilegible por cuota -> assemble 502, sync en 99%, sin letra.
      if (prevFs && prevFs.hash === hash && prevFs.size === buf.length)
        return { url: null };
    } catch (e) {
      // Supabase caído/cuota: escribir en Firestore, no perder el dato.
      console.error("supabase put fallo, respaldo firestore", path, String(e && e.message || e).slice(0, 160));
    }
  }
  const chunks = Math.max(1, Math.ceil(buf.length / CHUNK));
  for (let i = 0; i < chunks; i++) {
    const slice = buf.subarray(i * CHUNK, Math.min(buf.length, (i + 1) * CHUNK));
    await putDoc(docId(path) + "__" + i, { data: { stringValue: slice.toString("base64") } });
    chunkPut(path + "#" + i, Buffer.from(slice));
  }
  if (prev && prev.chunks > chunks)
    for (let i = chunks; i < prev.chunks; i++) await deleteDoc(docId(path) + "__" + i);
  await putDoc(docId(path), {
    size: { integerValue: String(buf.length) },
    chunks: { integerValue: String(chunks) },
    hash: { stringValue: hash },
    contentType: { stringValue: contentType || "application/octet-stream" },
    updatedAt: { integerValue: String(Date.now()) },
  });
  metaCache.set(path, { at: Date.now(), meta: { size: buf.length, chunks, hash, contentType } });
  return { url: null };
}

// getRaw(path, headers): sin Range devuelve el archivo completo en flujo;
// con Range trae SOLO los trozos que solapan [start,end] y responde 206.
// Nunca se baja la canción entera para servir un pedazo — esa era la
// causa del consumo en Blob.
async function getRaw(path, headers, opts) {
  const fresh = !!(opts && opts.fresh);
  let meta;
  try { meta = await getMeta(path, fresh ? 0 : undefined); } catch (e) { return { statusCode: e.status || 502, stream: null }; }
  if (!meta) return { statusCode: 404, stream: null };
  const total = meta.size;
  let start = 0, end = total - 1, ranged = false;
  const range = headers && (headers.Range || headers.range);
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(String(range));
    if (m && (m[1] || m[2])) {
      ranged = true;
      if (!m[1]) start = Math.max(0, total - Number(m[2]));
      else { start = Number(m[1]); end = m[2] ? Number(m[2]) : total - 1; }
      end = Math.min(end, total - 1);
      if (start > end || start >= total)
        return { statusCode: 416, stream: null, blob: { size: total } };
    }
  }
  if (cfEnabled()) {
    const r=await cfGet(path,ranged?"bytes="+start+"-"+end:null);
    if(r&&(r.ok||r.status===206)) return {statusCode:ranged?206:200,stream:r.body,blob:{size:total},contentRange:ranged?"bytes "+start+"-"+end+"/"+total:null,rangeStart:start,rangeEnd:end};
  }
  if (sbEnabled()) {
    // Range real a Supabase: solo bajan los bytes pedidos (egress mínimo).
    const r = await fetch(fresh ? sbAuthUrl(path) + "?v=" + Date.now() : sbObjUrl(path),
      { headers: sbHeaders(ranged ? { Range: "bytes=" + start + "-" + end } : {}),
        cache: fresh ? "no-store" : undefined }).catch(() => null);
    if (!r || (!r.ok && r.status !== 206)) {
      // Supabase ilegible por cuota: caer a la copia Firestore (abajo)
      // en vez de 502. Sin copia, se devuelve el error de Supabase.
      const fsMeta = await getMetaFs(path).catch(() => null);
      if (!fsMeta || !fsMeta.chunks)
        return { statusCode: r ? r.status : 502, stream: null };
      meta = fsMeta;
    } else {
    let stream = r.body;
    if (ranged && r.status === 200) {
      // Respaldo si el origen ignoró el Range: recortar en flujo.
      const { Readable } = require("stream");
      let skip = start, left = end - start + 1;
      async function* cut() {
        for await (const c of Readable.fromWeb(r.body)) {
          let b = Buffer.from(c);
          if (skip >= b.length) { skip -= b.length; continue; }
          if (skip) { b = b.subarray(skip); skip = 0; }
          if (b.length > left) b = b.subarray(0, left);
          left -= b.length; yield b;
          if (left <= 0) break;
        }
      }
      stream = Readable.toWeb(Readable.from(cut()));
    }
    return { statusCode: ranged ? 206 : 200, stream, blob: { size: total },
      contentRange: ranged ? "bytes " + start + "-" + end + "/" + total : null,
      rangeStart: start, rangeEnd: end };
    }
  }
  const firstChunk = Math.floor(start / CHUNK);
  const lastChunk = Math.floor(end / CHUNK);
  async function* gen() {
    for (let i = firstChunk; i <= lastChunk; i++) {
      const c = await getChunk(path, i);
      if (!c) throw new Error("trozo_no_disponible");
      const cs = i * CHUNK;
      const from = Math.max(start, cs) - cs;
      const to = Math.min(end, cs + c.length - 1) - cs;
      yield c.subarray(from, to + 1);
    }
  }
  const { Readable } = require("stream");
  return {
    statusCode: ranged ? 206 : 200,
    stream: Readable.toWeb(Readable.from(gen())),
    blob: { size: total },
    contentRange: ranged ? "bytes " + start + "-" + end + "/" + total : null,
    rangeStart: start, rangeEnd: end,
  };
}

async function delPaths(paths) {
  if (!paths || !paths.length) return;
  if (cfEnabled()) await cfDelete(paths);
  if (sbEnabled()) await sbDelete(paths);
  for (const path of paths) {
    try {
      const meta = await getMetaFs(path).catch(() => null);
      const n = meta ? meta.chunks : 0;
      await deleteDoc(docId(path));
      for (let i = 0; i < n; i++) await deleteDoc(docId(path) + "__" + i);
    } catch (e) {}
    metaCache.delete(path);
    jsonCache.delete(path);
    for (const k of [...chunkCache.keys()])
      if (k.startsWith(path + "#")) { chunkBytes -= chunkCache.get(k).length; chunkCache.delete(k); }
  }
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", c => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}
async function readJsonBody(req) {
  const b = await readBody(req);
  if (!b.length) return {};
  return JSON.parse(b.toString("utf8"));
}
function syncOk(req) {
  const secret = process.env.SYNC_SECRET || "";
  const auth = req.headers.authorization || "";
  return !!secret && auth === "Bearer " + secret;
}
const PIN_HASH = "5b7a7c5d5f92bb2e0c7c1b6270e6b939bfa41983edea772c0bf92533f2d246f3";
function pinOk(req) {
  const pin = String(req.headers["x-pin"] || "");
  if (!/^\d{4}$/.test(pin)) return false;
  return crypto.createHash("sha256").update("mood2027:" + pin).digest("hex") === PIN_HASH;
}
// PIN propio de /espacio (23 dic 2026, Dejota lo cambió solo para esa
// ruta; principal, /sony-camps y /actividad conservan el PIN de arriba).
const ESPACIO_PIN_HASH = "d3b07c184a3ba65dbdbb4bafe979f8e84060d299909fd2a6ad657688bc1d1a79";
function espacioPinOk(req) {
  const pin = String(req.headers["x-pin"] || "");
  if (!/^\d{4}$/.test(pin)) return false;
  return crypto.createHash("sha256").update("mood2027:" + pin).digest("hex") === ESPACIO_PIN_HASH;
}
// CORS abierto (25 dic 2026, backend instantáneo): la página en GitHub
// Pages lee la biblioteca/notas vivas de dejota-musica.vercel.app. La
// autenticación no cambia: x-pin / Bearer siguen exigidos donde ya se
// exigían; CORS solo deja que el navegador de otro origen lea la
// respuesta. Sin credenciales (nada de cookies), JSON liviano solamente.
function corsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, x-pin, Authorization, Range");
  res.setHeader("Access-Control-Expose-Headers", "Content-Range, Accept-Ranges, Content-Length, X-Audio-Source, X-Cover-Source");
  res.setHeader("Access-Control-Max-Age", "86400");
}
function corsPreflight(req, res) {
  if (req.method !== "OPTIONS") return false;
  corsHeaders(res);
  res.statusCode = 204;
  res.end();
  return true;
}
function sendJson(res, code, obj, cacheControl) {
  res.statusCode = code;
  corsHeaders(res);
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Cache-Control", cacheControl || "no-store");
  res.end(JSON.stringify(obj));
}
// Multi-álbum (23 dic 2026, link SONY CAMPS): «2027 mood» conserva las
// rutas históricas album.json/cover.jpg; cada álbum web extra vive en
// album-<slug>.json / cover-<slug>.jpg. Slug estricto, sin rutas libres.
const ALBUM_SLUGS = ["2027-mood", "sony-camps"];
function albumSlug(raw) {
  const slug = String(raw || "2027-mood").toLowerCase();
  return /^[a-z0-9-]{1,40}$/.test(slug) ? slug : "2027-mood";
}
function albumPath(slug) { slug = albumSlug(slug); return slug === "2027-mood" ? "album.json" : "album-" + slug + ".json"; }
function coverPath(slug) { slug = albumSlug(slug); return slug === "2027-mood" ? "cover.jpg" : "cover-" + slug + ".jpg"; }
// Documento JSON directo en Firestore (enlaces personalizados): Supabase
// Storage tardaba ~20 s en reflejar enlaces.json tras escribir (CDN del
// objeto mutable), y un enlace recién creado salía «no existe». Firestore
// lee lo recién escrito al instante; son pocos enlaces y lecturas acotadas.
async function fsGetJsonDoc(id) {
  const doc = await getDoc(id).catch(() => null);
  const data = doc && strF(doc, "data");
  if (!data) return null;
  try { return JSON.parse(data); } catch (e) { return null; }
}
async function fsPutJsonDoc(id, value) {
  await putDoc(id, { data: { stringValue: JSON.stringify(value) },
    updatedAt: { integerValue: String(Date.now()) } });
}
async function storeDiag(path) {
  const out = { cf: cfEnabled(), sb: sbEnabled(), sbUrlHost: SB_URL ? new URL(SB_URL).host : null };
  if (sbEnabled()) {
    for (const [k,u] of [["auth", sbAuthUrl(path)], ["obj", sbObjUrl(path)]]) {
      try { const r = await fetch(u + "?v=" + Date.now(), { headers: sbHeaders(), cache: "no-store" });
        out[k] = { status: r.status, len: (await r.arrayBuffer()).byteLength }; }
      catch(e){ out[k]={error:String(e.message||e).slice(0,120)}; }
    }
  }
  try { const m = await getMetaFs(path); out.fsMeta = m; } catch(e){ out.fsMeta={error:String(e.message||e).slice(0,160)}; }
  return out;
}
module.exports = { cfEnabled, cfPublicUrl, storeDiag, corsHeaders, corsPreflight, readJson, readJsonFresh: fetchJsonFresh, writeJson, putRaw, getRaw, getMeta, sbSignedUrl, delPaths, readBody, readJsonBody, syncOk, pinOk, espacioPinOk, sendJson, hashOf, fsGetJsonDoc, fsPutJsonDoc, ALBUM_SLUGS, albumSlug, albumPath, coverPath };
