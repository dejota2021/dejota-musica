// Audio en vivo desde el backend (25 dic 2026, Dejota: «todo en vivo
// desde el backend, segundos» + «CON OTRO BARBOZA no ha sincronizado
// audio, salta al siguiente álbum porque no reconoce la canción»).
//
// Antes este endpoint redirigía a ciegas al m4a de GitHub: una canción
// recién subida se anunciaba en la biblioteca viva pero su m4a aún no
// existía en la repo, el navegador recibía 404 y saltaba a la siguiente.
// Ahora manda el backend: si la ligera ya está en el almacén se sirve
// esa por rangos; si no, el MP3 original recién subido, también por
// rangos, para que suene en segundos. GitHub queda de respaldo (la
// página lo usa directo para lo ya espejado, sin gastar Vercel) y
// ?original=1 fuerza el MP3 exacto para las herramientas (ligera/letra).
const { getRaw, getMeta, sbSignedUrl, readJson, albumPath, ALBUM_SLUGS, corsHeaders, corsPreflight, sendJson } = require("./_store");
const { getLibrary } = require("./_library");
const { Readable } = require("stream");

let indexCache = null;
let indexPromise = null;
async function loadIndex() {
  const [lib, albums] = await Promise.all([
    getLibrary().catch(() => null),
    Promise.all(ALBUM_SLUGS.map(s => readJson(albumPath(s), 1000).catch(() => null))),
  ]);
  const map = new Map();
  for (const album of albums) {
    if (album && Array.isArray(album.tracks)) {
      for (const t of album.tracks) if (t && t.id != null) map.set(String(t.id), t);
    }
  }
  // La biblioteca completa manda: trae todas las canciones y su ligera.
  if (lib && Array.isArray(lib.tracks)) {
    for (const t of lib.tracks) {
      if (t && t.id != null) map.set(String(t.id), { ...(map.get(String(t.id)) || {}), ...t });
    }
  }
  indexCache = { at: Date.now(), map };
  return map;
}
async function trackById(id) {
  if (!indexCache || Date.now() - indexCache.at > 2000) {
    if (!indexPromise) {
      indexPromise = loadIndex().catch(() => null).finally(() => { indexPromise = null; });
    }
    await indexPromise;
  }
  return indexCache ? indexCache.map.get(id) || null : null;
}

module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  corsHeaders(res);
  try {
    const url = new URL(req.url, "https://dejota-musica.vercel.app");
    const id = (url.searchParams.get("id") || "").replace(/[^A-Za-z0-9_-]/g, "");
    if (!id) return sendJson(res, 400, { error: "sin_id" });
    const original = url.searchParams.get("original") === "1";
    const t = await trackById(id);
    const size = t && Number(t.sizeBytes) > 0 ? Number(t.sizeBytes) : null;
    const candidates = [];
    if (t && !original && t.lightPath && Number(t.lightSrcSizeBytes) === size) {
      candidates.push({ path: t.lightPath, type: "audio/mp4", source: "backend-ligera" });
    }
    if (t) {
      const p = t.audioPath || ("audio/" + id + "-" + size + "." +
        (["mp3", "m4a", "wav"].includes(t.audioExt) ? t.audioExt : "mp3"));
      candidates.push({
        path: p,
        // Original ya M4A (WAV directo a m4a) se sirve como audio/mp4,
        // no como mpeg: Safari no lo reproduce con el mime equivocado.
        type: p.endsWith(".m4a") ? "audio/mp4"
          : p.endsWith(".wav") ? "audio/wav" : "audio/mpeg",
        source: "backend-original",
      });
    }
    for (const c of candidates) {
      if (!/^(audio|light)\/[A-Za-z0-9_-]+\.(mp3|m4a|wav)$/.test(c.path)) continue;
      // Directo desde Supabase con URL firmada: los bytes no pasan por
      // Vercel (sin Usage en reproducción) y el rango lo sirve Supabase.
      const meta = await Promise.resolve().then(() => getMeta(c.path, 2000)).catch(() => null);
      if (meta && meta.size > 0) {
        const signed = await Promise.resolve().then(() => sbSignedUrl(c.path, 3600)).catch(() => null);
        // Firmar no prueba que Supabase deje leer (cuota de lectura,
        // 25 dic 2026): sondear 1 byte; si no responde, getRaw cae a
        // la copia Firestore en vez de redirigir a un error.
        const signedOk = signed && await fetch(signed, { headers: { Range: "bytes=0-0" } })
          .then(r => r.ok || r.status === 206).catch(() => false);
        if (signed && signedOk) {
          res.statusCode = 302;
          res.setHeader("Location", signed);
          res.setHeader("Cache-Control", "private, max-age=60");
          res.setHeader("X-Audio-Source", c.source + "-directo");
          return res.end();
        }
      }
      const r = await getRaw(c.path, req.headers).catch(() => null);
      if (!r || (r.statusCode !== 200 && r.statusCode !== 206) || !r.stream) continue;
      res.statusCode = r.statusCode;
      res.setHeader("Content-Type", c.type);
      res.setHeader("Accept-Ranges", "bytes");
      res.setHeader("X-Audio-Source", c.source);
      // URL versionada por tamaño/versión: caché corta para pasar a la
      // ligera/GitHub en cuanto exista, sin servir una versión vieja.
      res.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
      if (r.contentRange) res.setHeader("Content-Range", r.contentRange);
      const len = r.statusCode === 206 && r.rangeEnd != null && r.rangeStart != null
        ? r.rangeEnd - r.rangeStart + 1
        : r.blob && r.blob.size;
      if (len) res.setHeader("Content-Length", String(len));
      if (req.method === "HEAD") return res.end();
      return Readable.fromWeb(r.stream).pipe(res);
    }
    // El backend aún no tiene los bytes (subida en curso): GitHub puede
    // tener ya la ligera espejada. Si tampoco, 503 reintentable en vez
    // de un 404 que la página interprete como «salta a la siguiente».
    if (!original) {
      // Solo redirigir si el m4a existe: redirigir a un 404 (cuéntame
      // de ti, 25 dic 2026) hacía que la página saltara de canción.
      const gh = "https://dejota2021.github.io/dejota-musica/audio/" +
        encodeURIComponent(id) + ".m4a";
      const head = await fetch(gh, { method: "HEAD" }).catch(() => null);
      if (head && head.ok) {
        res.statusCode = 302;
        res.setHeader("Location", gh);
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Audio-Source", "github-respaldo");
        return res.end();
      }
      res.statusCode = 503;
      res.setHeader("Retry-After", "5");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Audio-Source", "sincronizando");
      return res.end("Audio sincronizandose");
    }
    res.statusCode = 503;
    res.setHeader("Retry-After", "5");
    res.setHeader("Cache-Control", "no-store");
    return res.end("Audio sincronizandose");
  } catch (e) {
    if (!res.headersSent) { res.statusCode = 502; res.end("Audio no disponible"); }
  }
};
