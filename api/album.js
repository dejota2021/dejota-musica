// Álbum web desde el almacén propio Vercel Blob.
// GET /api/album (2027 mood) · GET /api/album?album=sony-camps (SONY CAMPS)
// GET /api/album?enlace=<codigo>: SOLO el álbum/lista/canción del enlace
// personalizado musica.dejota.art/<codigo> (23 dic 2026).
const { readJson, sendJson, albumSlug, albumPath, corsPreflight } = require("./_store");
const { getDriveIndex } = require("./_drive");
const { findLink, resolveAlbum } = require("./_enlaces");
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  const url = new URL(req.url, "https://musica.dejota.art");
  let album = null;
  const enlace = url.searchParams.get("enlace");
  if (enlace) {
    const link = await findLink(enlace).catch(() => null);
    if (!link) return sendJson(res, 404, { error: "enlace_no_existe" });
    album = await resolveAlbum(link).catch(() => null);
    if (!album) return sendJson(res, 502, { error: "album_no_disponible", enlace: link.code });
  } else {
    const slug = albumSlug(url.searchParams.get("album"));
    album = await readJson(albumPath(slug), 2000);
    if (!album || !Array.isArray(album.tracks) || !album.tracks.length) {
      return sendJson(res, 502, { error: "album_no_disponible", album: slug });
    }
  }
  const idx = await getDriveIndex().catch(() => null);
  if (idx && idx.durations) for (const t of album.tracks)
    if (idx.durations[String(t.id)]) t.durationSecs = idx.durations[String(t.id)];
  sendJson(res, 200, album, "no-store");
};
