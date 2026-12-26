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
      // Anti-vacío (25 dic 2026): el documento derivado puede faltar por
      // cuota; se deriva de la biblioteca completa con piso del espejo.
      const { getLibrary } = require("./_library");
      const lib = await getLibrary().catch(() => null);
      const title = slug === "sony-camps" ? "SONY CAMPS" : "2027 mood";
      const alb = lib && (lib.albums || []).find(a => a.title === title);
      const tracks = alb ? (lib.tracks || [])
        .filter(t => String(t.albumId) === String(alb.id))
        .sort((a, b) => (a.position || 0) - (b.position || 0)) : [];
      if (!alb || !tracks.length)
        return sendJson(res, 502, { error: "album_no_disponible", album: slug });
      album = { slug, title: alb.title, artist: alb.artist || "Dejota",
        coverKey: alb.coverKey || null, coverAlbumId: alb.id, tracks,
        lists: (lib.playlists || []).filter(p => String(p.albumId) === String(alb.id)) };
    }
  }
  // Espejo manda en la lista (25 dic 2026: «Mora irsa» no aparecía y la
  // borrada seguía, porque el doc derivado quedó viejo por cuota y el
  // piso solo rellenaba álbumes ausentes): si el snapshot del espejo trae
  // este álbum, su lista de canciones es la vigente; se conservan los
  // objetos vivos (ligera etc.) de las que coinciden.
  try {
    const snap = require("./_snapshot.json");
    const sAlb = (snap.albums || []).find(a => a.title === album.title);
    if (sAlb) {
      const sTracks = (snap.tracks || []).filter(t => String(t.albumId) === String(sAlb.id))
        .sort((a, b) => (a.position || 0) - (b.position || 0));
      if (sTracks.length) {
        // Fusión, nunca reemplazo (25 dic 2026: «Y QUE BENJI» re-subida
        // no se veía porque la foto vieja del espejo pisaba la lista
        // viva con la canción nueva): unión por id, vivo manda.
        const byId = new Map(sTracks.map(t => [String(t.id), t]));
        for (const t of album.tracks || []) byId.set(String(t.id), Object.assign({}, byId.get(String(t.id)) || {}, t));
        album.tracks = [...byId.values()].sort((a, b) => (a.position || 0) - (b.position || 0));
      }
    }
  } catch (e) {}
  const idx = await getDriveIndex().catch(() => null);
  if (idx && idx.durations) for (const t of album.tracks)
    if (idx.durations[String(t.id)]) t.durationSecs = idx.durations[String(t.id)];
  sendJson(res, 200, album, "no-store");
};
