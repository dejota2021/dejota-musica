// Portada de álbum. Foto al instante (24 dic 2026, Dejota: «Actualizar
// foto espacio y web al instante que se cambie»): se sirve PRIMERO el
// almacén fresco (donde el espacio/web acaban de subir la foto nueva) y
// Drive queda de respaldo. Antes Drive iba primero y su copia solo se
// actualiza con drive_sync cada 60 s: la web mostraba la foto vieja.
// GET /api/cover (2027 mood) · GET /api/cover?album=sony-camps
// GET /api/cover?albumId=<id del espacio> -> cover-<id>.jpg, la foto real
// de ESE álbum. Nunca caer a la portada de otro álbum (23 dic 2026).
// Único respaldo válido: el slug web del propio álbum según la biblioteca.
// Caché: con v=coverKey la URL es única por foto (immutable); sin v,
// no-store para no servir una foto vieja de caché.
const { getRaw, albumSlug, coverPath, corsHeaders, corsPreflight } = require("./_store");
const { Readable } = require("stream");
const { getLibrary } = require("./_library");
const { driveEntry, driveRange } = require("./_drive");
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  corsHeaders(res);
  try {
    const url = new URL(req.url, "https://musica.dejota.art");
    const albumId = (url.searchParams.get("albumId") || "").replace(/[^A-Za-z0-9_-]/g, "");
    const v = url.searchParams.get("v");
    const cache = v ? "public, max-age=86400, s-maxage=86400, immutable" : "no-store";
    const paths = [];
    if (albumId) paths.push("cover-" + albumId + ".jpg");
    if (v && /^covers\/[A-Za-z0-9_-]+$/.test(v)) paths.push(v);
    const lib = await getLibrary().catch(() => null);
    const album = lib && (albumId
      ? lib.albums.find(a => String(a.id) === albumId)
      : lib.albums.find(a => a.slug === albumSlug(url.searchParams.get("album")) ||
          (albumSlug(url.searchParams.get("album")) === "2027-mood" && a.title === "2027 mood") ||
          (albumSlug(url.searchParams.get("album")) === "sony-camps" && a.title === "SONY CAMPS")));
    if (album) {
      if (!albumId) paths.push("cover-" + album.id + ".jpg");
      if (album.slug) paths.push(coverPath(albumSlug(album.slug)));
    }
    if (!albumId) paths.push(coverPath(albumSlug(url.searchParams.get("album"))));
    const uniq = [...new Set(paths)];
    // 1) Almacén fresco: la foto recién cambiada vive aquí de una.
    for (const p of uniq) {
      const r = await getRaw(p, null, { fresh: true }).catch(() => null);
      if (!r || r.statusCode !== 200 || !r.stream) continue;
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", cache);
      if (r.blob && r.blob.size) res.setHeader("Content-Length", String(r.blob.size));
      res.setHeader("X-Cover-Source", "almacen");
      return Readable.fromWeb(r.stream).pipe(res);
    }
    // 2) Respaldo Drive (copia sincronizada cada 60 s).
    for (const dp of uniq) {
      const e = await driveEntry(dp).catch(() => null);
      if (!e) continue;
      const dr = await driveRange(e, 0, Number(e.size) - 1);
      if (!dr) continue;
      res.setHeader("Content-Type", "image/jpeg");
      res.setHeader("Cache-Control", cache);
      res.setHeader("Content-Length", String(e.size));
      res.setHeader("X-Cover-Source", "drive");
      return Readable.fromWeb(dr.body).pipe(res);
    }
    // Respaldo espejo: miniatura Drive del álbum (25 dic 2026, la
    // portada de 2027mood daba 404 y caía a la genérica).
    try {
      const snap = require("./_snapshot.json");
      const id = albumId || (album && String(album.id));
      const fid = id && snap.covers && snap.covers[String(id)];
      if (fid) {
        res.statusCode = 302;
        res.setHeader("Location",
          "https://drive.google.com/thumbnail?id=" +
          encodeURIComponent(fid) + "&sz=w512");
        res.setHeader("Cache-Control", cache);
        res.setHeader("X-Cover-Source", "espejo-drive");
        return res.end();
      }
    } catch (e) {}
    res.statusCode = 404; return res.end("sin portada");
  } catch (e) { if (!res.headersSent) { res.statusCode = 502; res.end("sin portada"); } }
};
