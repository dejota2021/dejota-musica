// Enlaces personalizados dejota.art (23 dic 2026, Dejota con captura
// Compartir «CATALOGO»: «boton de activar link te dice automaticamente que
// crees un enlace personalizado de dejota.art como sony y espacio, el
// codigo que se coloca ahi sera el final para entrar»).
// musica.dejota.art/<codigo> abre SOLO ese álbum/lista/playlist/canción,
// con la misma puerta nombre+PIN de principal/Sony (o el PIN propio de
// 4 dígitos que Dejota ponga al compartir, guardado solo como hash).
// Los enlaces viven en enlaces.json del almacén; el espacio Playlist los
// crea/desactiva vía /api/sync con secreto (action enlaceGuardar /
// enlaceDesactivar) y la web los lee por /api/album?enlace=<codigo>.
const crypto = require("crypto");
const { readJsonFresh, writeJson } = require("./_store");
const { getLibrary } = require("./_library");

const PATH = "enlaces.json";
// Rutas que ya existen o son del sistema: nunca como código personalizado.
const RESERVED = new Set([
  "api", "assets", "actividad", "espacio", "sony-camps", "2027-mood",
  "index", "favicon", "manifest", "robots", "sitemap", "admin", "login",
  "musica", "dejota", "www",
]);

function normalizeCode(raw) {
  const code = String(raw || "")
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/g, "");
  return code;
}
function codeOk(code) {
  return /^[a-z0-9][a-z0-9-]{1,39}$/.test(code) && !RESERVED.has(code);
}
function pinHash(code, pin) {
  return crypto.createHash("sha256").update("enlace:" + code + ":" + pin).digest("hex");
}

async function getLinks() {
  // Lectura fresca autenticada (sin CDN): activar/desactivar/PIN manda ya.
  const cur = await readJsonFresh(PATH).catch(() => null);
  return cur && Array.isArray(cur.links) ? cur.links : [];
}
async function putLinks(links) {
  await writeJson(PATH, { links });
}
// Links fijos por álbum (25 dic 2026, Dejota): play.dejota.art/<album>
// solo reproducir ese álbum, ingreso con nombre + clave propia (solo
// hash aquí, nunca la clave). Cada ingreso/play va a Actividad con
// fuente enlace:<codigo> y su pestaña.
// 30 dic 2026 (Dejota): 3M3 abierto, sin ingreso ni nombre ni clave;
// 2027 mood cambia su clave (hash nuevo) y Sony/Catálogo conservan la
// de siempre. Por eso el hash va por álbum, no uno compartido.
const ALBUM_LINKS = {
  "2027mood": { albumId: 2, title: "2027 mood" },
  "sony": { albumId: 3, title: "SONY CAMPS" },
  "catalogo": { albumId: 4, title: "CATALOGO" },
  "3m3": { albumId: 5, title: "3M3", open: true },
};
const ALBUM_LINK_PIN_HASHES = {
  "2027mood": "12500f07ff5047053d095f6c41869dcbcc41b33d691a97da12ac8c706cc36696",
  "sony": "cc9d3460aa78cbca9580408d974903407e6e49de7548c3444a21c50224c36f77",
  "catalogo": "cc9d3460aa78cbca9580408d974903407e6e49de7548c3444a21c50224c36f77",
};
function albumLinkPinOk(pin, code) {
  pin = String(pin || "");
  const expected = ALBUM_LINK_PIN_HASHES[code];
  if (!expected) return false; // álbum abierto (3M3): sin clave que valga
  return /^\d{4}$/.test(pin) &&
    crypto.createHash("sha256").update("albumlink:" + pin).digest("hex") === expected;
}
function albumLink(code) {
  const a = ALBUM_LINKS[code];
  if (!a) return null;
  return { code, kind: "album", albumId: a.albumId, listId: null,
    trackId: null, playlistId: null, title: a.title, active: true,
    pinHash: null, albumLink: true, open: !!a.open };
}
async function findLink(code) {
  code = normalizeCode(code);
  if (!codeOk(code)) return null;
  const fixed = albumLink(code);
  if (fixed) return fixed;
  const links = await getLinks();
  return links.find(l => l.code === code && l.active !== false) || null;
}
// Vista pública del enlace: jamás el hash del PIN.
function publicLink(l) {
  if (!l) return null;
  return {
    code: l.code, kind: l.kind, title: l.title || "",
    albumId: l.albumId == null ? null : l.albumId,
    listId: l.listId == null ? null : l.listId,
    trackId: l.trackId == null ? null : l.trackId,
    playlistId: l.playlistId == null ? null : l.playlistId,
    hasPin: !!l.pinHash || (!!l.albumLink && !l.open),
    open: !!l.open, active: l.active !== false,
    url: (l.albumLink ? "https://play.dejota.art/" : "https://musica.dejota.art/") + l.code,
  };
}

// Crear/actualizar (desde el espacio, vía sync con secreto). Si el código
// ya apunta a otra cosa, se rechaza para no pisar un enlace vivo; si es el
// mismo destino, actualiza PIN/título y lo reactiva.
async function saveLink(input) {
  const code = normalizeCode(input && input.code);
  if (!codeOk(code)) return { error: "codigo_no_valido" };
  const kind = ["album", "lista", "playlist", "cancion"].includes(input.kind)
    ? input.kind : "album";
  const link = {
    code, kind,
    albumId: input.albumId == null ? null : input.albumId,
    listId: input.listId == null ? null : input.listId,
    trackId: input.trackId == null ? null : input.trackId,
    playlistId: input.playlistId == null ? null : input.playlistId,
    title: String(input.title || "").slice(0, 120),
    active: true, updatedAt: Date.now(),
  };
  if (kind === "album" && link.albumId == null) return { error: "sin_album" };
  if (kind === "lista" && link.listId == null) return { error: "sin_lista" };
  if (kind === "playlist" && link.playlistId == null && link.listId == null)
    return { error: "sin_lista" };
  if (kind === "cancion" && link.trackId == null) return { error: "sin_cancion" };
  const pin = String(input.pin || "").trim();
  if (pin && !/^\d{4}$/.test(pin)) return { error: "pin_no_valido" };

  const links = await getLinks();
  const i = links.findIndex(l => l.code === code);
  const sameTarget = l => l.kind === link.kind &&
    String(l.albumId) === String(link.albumId) &&
    String(l.listId) === String(link.listId) &&
    String(l.trackId) === String(link.trackId) &&
    String(l.playlistId) === String(link.playlistId);
  if (i >= 0 && links[i].active !== false && !sameTarget(links[i]))
    return { error: "codigo_ocupado" };
  if (i >= 0) {
    link.createdAt = links[i].createdAt || Date.now();
    // Sin PIN nuevo se conserva el que tenía; pin:"" explícito con
    // quitarPin lo borra y vuelve al PIN general nombre+PIN.
    link.pinHash = pin ? pinHash(code, pin)
      : input.quitarPin ? null : (links[i].pinHash || null);
    links[i] = link;
  } else {
    link.createdAt = Date.now();
    link.pinHash = pin ? pinHash(code, pin) : null;
    links.push(link);
  }
  await putLinks(links);
  return { ok: true, enlace: publicLink(link) };
}

async function deactivateLink(codeRaw) {
  const code = normalizeCode(codeRaw);
  const links = await getLinks();
  const l = links.find(x => x.code === code);
  if (!l) return { error: "no_existe" };
  l.active = false; l.updatedAt = Date.now();
  await putLinks(links);
  return { ok: true, enlace: publicLink(l) };
}

function trackOut(t, album) {
  const out = {
    id: t.id, title: t.title, artist: t.artist || (album && album.artist) || "Dejota",
    durationSecs: t.durationSecs || null, sizeBytes: t.sizeBytes,
    version: Math.max(1, Math.round(Number(t.version) || 1)),
    mime: t.mime || "audio/mpeg", audioPath: t.audioPath,
  };
  if (t.lightPath && Number(t.lightSrcSizeBytes) === Number(t.sizeBytes)) {
    out.lightPath = t.lightPath; out.lightSrcSizeBytes = t.lightSrcSizeBytes;
    out.lightSizeBytes = t.lightSizeBytes; if (t.lightUrl) out.lightUrl = t.lightUrl;
  }
  return out;
}

// Álbum web de SOLO lo compartido, mismo formato que /api/album para que
// index.html lo pinte y suene igual que principal/Sony (listas reveladas,
// letra solo si lista, avance en cadena dentro de lo compartido).
async function resolveAlbum(link) {
  const lib = await getLibrary();
  const albums = lib.albums || [], tracks = lib.tracks || [], playlists = lib.playlists || [];
  const albumOf = id => albums.find(a => String(a.id) === String(id)) || null;
  const trackOf = id => tracks.find(t => String(t.id) === String(id)) || null;
  let title = link.title || "", artist = "Dejota", coverAlbum = null;
  let chosen = [], lists = [];

  if (link.kind === "album") {
    const album = albumOf(link.albumId);
    if (!album) return null;
    coverAlbum = album;
    title = title || album.title; artist = album.artist || "Dejota";
    chosen = tracks.filter(t => String(t.albumId) === String(album.id))
      .sort((a, b) => (a.position || 0) - (b.position || 0));
    lists = playlists.filter(p => String(p.albumId) === String(album.id))
      .map(p => ({ id: p.id, title: p.title, trackIds: p.trackIds || [] }));
  } else if (link.kind === "lista" || link.kind === "playlist") {
    const listId = link.listId != null ? link.listId : link.playlistId;
    const list = playlists.find(p => String(p.id) === String(listId));
    if (!list) return null;
    const album = albumOf(list.albumId != null ? list.albumId : link.albumId);
    coverAlbum = album;
    title = title || list.title;
    artist = album ? album.title : "Dejota";
    chosen = (list.trackIds || []).map(trackOf).filter(Boolean);
    if (!coverAlbum && chosen.length) coverAlbum = albumOf(chosen[0].albumId);
  } else { // cancion
    const t = trackOf(link.trackId);
    if (!t) return null;
    const album = albumOf(t.albumId);
    coverAlbum = album;
    title = title || (album && album.title) || t.title;
    artist = album ? (album.artist || "Dejota") : (t.artist || "Dejota");
    chosen = [t];
  }
  if (!chosen.length) return null;
  return {
    slug: link.code, title, artist,
    coverKey: coverAlbum ? (coverAlbum.coverKey || null) : null,
    coverAlbumId: coverAlbum ? coverAlbum.id : null,
    tracks: chosen.map(t => trackOut(t, albumOf(t.albumId) || coverAlbum)),
    lists, updatedAt: Date.now(),
    enlace: publicLink(link),
  };
}

module.exports = {
  normalizeCode, codeOk, pinHash, getLinks, findLink, publicLink,
  saveLink, deactivateLink, resolveAlbum,
  ALBUM_LINKS, albumLink, albumLinkPinOk,
};
