// Biblioteca completa del espacio Playlist (23 dic 2026, Dejota: duplicado
// web sincronizable en https://musica.dejota.art/espacio, solo código).
// library.json en Blob: {version,source,updatedAt,albums,tracks,playlists,
// pending}. Los álbumes públicos 2027 mood / SONY CAMPS se derivan de aquí
// para que principal y /sony-camps sigan igual que siempre.
const { readJson, readJsonFresh, writeJson, delPaths, ALBUM_SLUGS, albumPath } = require("./_store");

const LIB_PATH = "library.json";
const slugOf = a => a.slug || (a.title === "2027 mood" ? "2027-mood" : a.title === "SONY CAMPS" ? "sony-camps" : null);

async function synthesize() {
  const albums = [], tracks = [], playlists = [];
  for (const slug of ALBUM_SLUGS) {
    const al = await readJson(albumPath(slug), 2000);
    if (!al || !al.tracks) continue;
    const albumId = slug === "2027-mood" ? 2 : 3;
    albums.push({ id: albumId, title: al.title || slug, artist: al.artist || "", position: albums.length, coverKey: al.coverKey || null, slug });
    al.tracks.forEach((t, i) => tracks.push({ ...t, albumId, position: i }));
    (al.lists || []).forEach(l => playlists.push({ id: l.id, albumId, title: l.title, trackIds: l.trackIds || [] }));
  }
  return { version: 1, source: "espacio", updatedAt: Date.now(), albums, tracks, playlists, pending: [] };
}
let SNAPSHOT = null;
try { SNAPSHOT = require("./_snapshot.json"); } catch (e) {}
// Piso anti-vacío (25 dic 2026: links por álbum en 0 canciones porque el
// almacén vivo devolvía biblioteca vacía por cuota, aunque el espejo
// data.js tenía 4 álbumes/19): lo que falte en vivo se rellena desde el
// snapshot del espejo; lo vivo manda donde existe.
function conPiso(lib) {
  if (!SNAPSHOT || !Array.isArray(SNAPSHOT.albums)) return lib;
  lib = lib && Array.isArray(lib.albums) ? lib
    : { version: 1, albums: [], tracks: [], playlists: [], pending: [] };
  lib.tracks = lib.tracks || []; lib.playlists = lib.playlists || [];
  const haveA = new Set(lib.albums.map(a => String(a.id)));
  // Solo rellenar álbumes del snapshot CON canciones (29 dic 2026: los
  // álbumes de prueba vacíos dga/gda/l, borrados en el espacio, resucitaban
  // desde el snapshot y salían en gh/play). Un álbum vacío ausente en vivo
  // es un borrado, no una lectura parcial.
  const snapConCanciones = new Set((SNAPSHOT.tracks || []).map(t => String(t.albumId)));
  const missing = SNAPSHOT.albums.filter(a => !haveA.has(String(a.id)) && snapConCanciones.has(String(a.id)));
  if (missing.length) {
    const ids = new Set(missing.map(a => String(a.id)));
    lib.albums = lib.albums.concat(missing)
      .sort((a, b) => (a.position || 0) - (b.position || 0));
    const haveT = new Set(lib.tracks.map(t => String(t.id)));
    lib.tracks = lib.tracks.concat((SNAPSHOT.tracks || []).filter(t =>
      ids.has(String(t.albumId)) && !haveT.has(String(t.id))));
    const haveP = new Set(lib.playlists.map(p => String(p.id)));
    lib.playlists = lib.playlists.concat((SNAPSHOT.playlists || []).filter(p =>
      ids.has(String(p.albumId)) && !haveP.has(String(p.id))));
  }
  // Álbum presente pero sin canciones en vivo: rellenar las del espejo.
  for (const a of lib.albums) {
    if (!lib.tracks.some(t => String(t.albumId) === String(a.id))) {
      const haveT = new Set(lib.tracks.map(t => String(t.id)));
      lib.tracks = lib.tracks.concat((SNAPSHOT.tracks || []).filter(t =>
        String(t.albumId) === String(a.id) && !haveT.has(String(t.id))));
    }
  }
  return lib;
}
async function getLibrary() {
  const lib = await readJsonFresh(LIB_PATH).catch(() => null);
  if (lib && Array.isArray(lib.albums) && lib.albums.length) return conPiso(lib);
  // Biblioteca vacía/ilegible (23 dic 2026: /espacio sin álbumes): reconstruir
  // desde los álbumes publicados antes que mostrar cero álbumes.
  const syn = await synthesize();
  if (syn.albums.length) return conPiso(syn);
  return conPiso(lib && Array.isArray(lib.albums) ? lib : syn);
}
function normalize(lib) {
  lib.albums = (lib.albums || []).map((a, i) => ({ ...a, slug: slugOf(a), position: a.position == null ? i : a.position }));
  lib.tracks = lib.tracks || [];
  lib.playlists = lib.playlists || [];
  lib.pending = lib.pending || [];
  for (const t of lib.tracks) if (!t.audioPath) t.audioPath = "audio/" + t.id + "-" + t.sizeBytes + "." +
    (["mp3", "m4a", "wav"].includes(t.audioExt) ? t.audioExt : "mp3");
  return lib;
}
async function derivePublic(lib) {
  for (const slug of ALBUM_SLUGS) {
    const album = lib.albums.find(a => slugOf(a) === slug);
    if (!album) continue;
    const prev = await readJson(albumPath(slug), 0);
    const tracks = lib.tracks.filter(t => String(t.albumId) === String(album.id))
      .sort((a, b) => (a.position || 0) - (b.position || 0))
      .map(t => {
        const p = prev && (prev.tracks || []).find(x => String(x.id) === String(t.id));
        const out = { id: t.id, title: t.title, artist: t.artist || album.artist || "", durationSecs: t.durationSecs || null,
          sizeBytes: t.sizeBytes, version: Math.max(1, Math.round(Number(t.version) || 1)), audioPath: t.audioPath };
        const light = (t.lightPath && Number(t.lightSrcSizeBytes) === Number(t.sizeBytes)) ? t
          : (p && p.lightPath && Number(p.lightSrcSizeBytes) === Number(t.sizeBytes)) ? p : null;
        if (light) { out.lightPath = light.lightPath; out.lightSrcSizeBytes = light.lightSrcSizeBytes; out.lightSizeBytes = light.lightSizeBytes; if (light.lightUrl) out.lightUrl = light.lightUrl; }
        return out;
      });
    if (!tracks.length && prev && (prev.tracks || []).length) continue; // anti-vacío
    const lists = lib.playlists.filter(p => String(p.albumId) === String(album.id))
      .map(p => ({ id: p.id, title: p.title, trackIds: p.trackIds || [] }));
    await writeJson(albumPath(slug), { slug, title: album.title, artist: album.artist || "", coverKey: album.coverKey || (prev && prev.coverKey) || null, tracks, lists, updatedAt: Date.now() });
  }
}
async function saveLibrary(input, source, force) {
  const prev = await getLibrary();
  const lib = normalize(JSON.parse(JSON.stringify(input || {})));
  delete lib.deletedAlbumIds; delete lib.deletedAlbums;
  lib.version = 1; lib.source = source || lib.source || "web"; lib.updatedAt = Date.now();
  // Candado anti-vacío: nunca vaciar la biblioteca publicada por accidente.
  if (!lib.albums.length && !lib.tracks.length && (prev.albums.length || prev.tracks.length) && !force) {
    return { kept: "biblioteca_no_vacia", library: prev };
  }
  // Candado anti-parcial (25 dic 2026: play.dejota.art quedó con 2 y luego
  // 1 álbum porque una publicación parcial/vacía del espacio pisó la
  // biblioteca completa y el espejo la propagó): si la biblioteca entrante
  // trae menos álbumes que la publicada, los álbumes que faltan se
  // conservan con sus canciones y playlists. Borrar un álbum entero
  // exige forceEmpty explícito.
  if (!force && prev.albums.length > lib.albums.length) {
    const have = new Set(lib.albums.map(a => String(a.id)));
    // Borrado legítimo sí propaga (29 dic 2026: dga/gda/l, álbumes de
    // prueba vacíos creados y borrados en el espacio, quedaban eternos en
    // gh/play porque este candado re-agregaba todo álbum ausente): un
    // álbum ausente que estaba VACÍO, o que viene en deletedAlbumIds
    // (tumba explícita del espacio), se borra. Solo se conserva el álbum
    // ausente CON canciones y sin tumba: eso sí huele a lectura parcial.
    const tumbas = new Set([].concat(input.deletedAlbumIds || [], input.deletedAlbums || []).map(String));
    const conCanciones = new Set(prev.tracks.map(t => String(t.albumId)));
    const missing = prev.albums.filter(a => !have.has(String(a.id))
      && conCanciones.has(String(a.id)) && !tumbas.has(String(a.id)));
    if (missing.length) {
      const missingIds = new Set(missing.map(a => String(a.id)));
      lib.albums = lib.albums.concat(missing)
        .sort((a, b) => (a.position || 0) - (b.position || 0));
      const haveTracks = new Set(lib.tracks.map(t => String(t.id)));
      lib.tracks = lib.tracks.concat(prev.tracks.filter(t =>
        missingIds.has(String(t.albumId)) && !haveTracks.has(String(t.id))));
      const haveLists = new Set(lib.playlists.map(p => String(p.id)));
      lib.playlists = lib.playlists.concat(prev.playlists.filter(p =>
        missingIds.has(String(p.albumId)) && !haveLists.has(String(p.id))));
    }
  }
  // Foto al instante (24 dic 2026): un coverKey mas nuevo ya publicado
  // (cambio de portada en espacio o web) nunca lo revierte una
  // sincronizacion que traiga el viejo.
  for (const a of lib.albums) {
    const pa = prev.albums.find(x => String(x.id) === String(a.id));
    if (pa && Number(pa.coverKey || 0) > Number(a.coverKey || 0)) a.coverKey = pa.coverKey;
  }
  // Conservar ligera ya generada si la versión no cambió.
  const prevById = new Map(prev.tracks.map(t => [String(t.id) + ":" + t.sizeBytes, t]));
  for (const t of lib.tracks) {
    const p = prevById.get(String(t.id) + ":" + t.sizeBytes);
    if (p && p.lightPath && !t.lightPath) { t.lightPath = p.lightPath; t.lightSrcSizeBytes = p.lightSrcSizeBytes; t.lightSizeBytes = p.lightSizeBytes; if (p.lightUrl) t.lightUrl = p.lightUrl; }
  }
  const changed = await writeJson(LIB_PATH, lib);
  await derivePublic(lib);
  // Borrado total: audio/ligera/letra de canciones que ya no están.
  const keep = new Set(lib.tracks.map(t => String(t.id) + ":" + t.sizeBytes));
  const gone = prev.tracks.filter(t => !keep.has(String(t.id) + ":" + t.sizeBytes));
  if (gone.length) {
    const paths = [];
    for (const t of gone) { if (t.audioPath) paths.push(t.audioPath); if (t.lightPath) paths.push(t.lightPath); }
    if (paths.length) await delPaths(paths);
    const lyrics = await readJson("lyrics.json", 0);
    if (lyrics && lyrics.tracks) {
      // Solo se borra la letra si la canción desapareció de verdad; una
      // versión nueva de la misma canción conserva su letra exacta.
      const alive = new Set(lib.tracks.map(t => String(t.id)));
      const ids = new Set(gone.map(t => String(t.id)).filter(id => !alive.has(id)));
      const before = lyrics.tracks.length;
      lyrics.tracks = lyrics.tracks.filter(t => !ids.has(String(t.id)));
      if (lyrics.tracks.length !== before) await writeJson("lyrics.json", lyrics);
    }
  }
  // Biblioteca/cola de letras al día con todas las canciones.
  await writeJson("biblioteca-letras.json", { tracks: lib.tracks.map(t => ({ id: String(t.id), sizeBytes: t.sizeBytes })) });
  const lyrics = await readJson("lyrics.json", 1000);
  const have = new Set(((lyrics && lyrics.tracks) || []).filter(t => (t.lines || []).length && (t.edited || Number(t.srcSizeBytes) === Number((lib.tracks.find(x => String(x.id) === String(t.id)) || {}).sizeBytes))).map(t => String(t.id)));
  const prevCola = await readJson("cola-letras.json", 0).catch(() => null);
  const missing = new Map(lib.tracks.filter(t => !have.has(String(t.id)))
    .map(t => [String(t.id), t]));
  const cola = [];
  for (const e of ((prevCola && prevCola.tracks) || [])) {
    const t = missing.get(String(e.id));
    if (t) { cola.push({ ...e, sizeBytes: t.sizeBytes }); missing.delete(String(e.id)); }
  }
  for (const t of missing.values()) {
    cola.push({ id: String(t.id), albumId: t.albumId, title: t.title,
      sizeBytes: t.sizeBytes, durationSecs: t.durationSecs || null,
      updatedAt: new Date().toISOString() });
  }
  await writeJson("cola-letras.json", { tracks: cola });
  return { changed, library: lib, gone: gone.length };
}
module.exports = { getLibrary, saveLibrary, slugOf, LIB_PATH };
