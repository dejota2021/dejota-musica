// API de la versión web completa del espacio Playlist (/espacio).
// Entrada SOLO con código de acceso (x-pin), sin nombre. El espacio usa
// /api/sync con secreto; esta API es para el navegador de Dejota con PIN.
const { readJson, writeJson, putRaw, readBody, readJsonBody, syncOk, espacioPinOk, sendJson, coverPath, corsPreflight } = require("./_store");
const { getLibrary, saveLibrary, slugOf } = require("./_library");
const { getDriveIndex } = require("./_drive");
const { getNotasDoc, publicNotes, publicColors } = require("./_notas");
const crypto = require("crypto");
module.exports.config = { api: { bodyParser: false } };

module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  try {
    if (!espacioPinOk(req) && !syncOk(req)) return sendJson(res, 401, { error: "codigo_incorrecto" });
    const url = new URL(req.url, "https://musica.dejota.art");
    const kind = url.searchParams.get("kind");
    if (kind) { // binario: solo portada. Sin subida de música en web.
      if (kind !== "cover")
        return sendJson(res, 403, { error: "subir_no_permitido_web" });
      const id = (url.searchParams.get("id") || "").replace(/[^A-Za-z0-9_-]/g, "");
      const body = await readBody(req);
      if (!body.length) return sendJson(res, 400, { error: "sin_cuerpo" });
      if (kind === "cover") {
        const albumId = id;
        await putRaw("cover-" + albumId + ".jpg", body, "image/jpeg");
        const lib = await getLibrary();
        const album = lib.albums.find(a => String(a.id) === String(albumId));
        if (album) {
          album.coverKey = Date.now();
          const slug = slugOf(album);
          if (slug) await putRaw(coverPath(slug), body, "image/jpeg");
          await saveLibrary(lib, "web");
        }
        return sendJson(res, 200, { ok: true, coverKey: album && album.coverKey });
      }
      return sendJson(res, 400, { error: "kind" });
    }
    if (req.method === "GET") {
      const [library, lyrics, idx, notasDoc] = await Promise.all([getLibrary(), readJson("lyrics.json", 1000), getDriveIndex().catch(() => null),
        getNotasDoc().catch(() => ({ notes: [] }))]);
      if (idx && idx.durations && library && library.tracks)
        for (const t of library.tracks)
          if (idx.durations[String(t.id)]) t.durationSecs = idx.durations[String(t.id)];
      // Anotaciones con check por canción: viajan con la biblioteca y se
      // escriben por /api/notas (mismo código de /espacio).
      const payload = { library, lyrics: lyrics || { tracks: [] },
        notas: publicNotes(notasDoc), colores: publicColors(notasDoc), notasUpdatedAt: notasDoc.updatedAt || 0 };
      // ETag (26 dic 2026, KV al 90%): si el cliente ya tiene esta
      // versión, 304 sin bajar biblioteca/letras/notas otra vez.
      const etag = '"' + crypto.createHash("sha256")
        .update(JSON.stringify(payload)).digest("hex") + '"';
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", "private, no-cache");
      if ((req.headers["if-none-match"] || "") === etag) {
        res.statusCode = 304; return res.end();
      }
      return sendJson(res, 200, payload);
    }
    const b = await readJsonBody(req);
    switch (b.action) {
      case "library": {
        // Candado web (23 dic 2026, Dejota: «no permitir subir musica en
        // el espacio web» + «ni eliminar» + «si en ninguno alojado en
        // web» + «ni mover» + «quitar opción de crear lista de versión
        // web»): con PIN la biblioteca no puede agregar
        // canciones ni quitar canciones, álbumes o listas existentes,
        // ni crear listas nuevas (crear listas solo en el espacio
        // interno Playlist; en web las existentes se ven y se escuchan),
        // ni mover/reordenar nada: canción de álbum o de lista, orden
        // de canciones/álbumes/listas, posición de álbum/canción/lista
        // ni lista de álbum. Subir/eliminar/mover solo desde el espacio
        // Playlist de Muse vía /api/sync con secreto. Renombrar sigue.
        if (!syncOk(req)) {
          const cur = await getLibrary();
          const inc = b.library || {};
          const ids = arr => new Set((arr || []).map(x => String(x.id)));
          const curT = ids(cur.tracks), incT = ids(inc.tracks);
          const falta = (a, bset) => [...a].some(id => !bset.has(id));
          if (falta(curT, incT) || falta(incT, curT)
              || falta(ids(cur.albums), ids(inc.albums))
              || falta(ids(cur.playlists), ids(inc.playlists)))
            return sendJson(res, 403, { error: "subir_eliminar_no_permitido_web" });
          const byId = arr => new Map((arr || []).map(x => [String(x.id), x]));
          const normId = v => (v == null ? "" : String(v));
          const pos = x => Number(x && x.position || 0);
          const seq = (arr, keep) => (arr || []).map(x => String(x.id)).filter(id => keep.has(id));
          const mismoOrden = (a, b, keep) => {
            const x = seq(a, keep), y = seq(b, keep);
            return x.length === y.length && x.every((id, i) => id === y[i]);
          };
          const curA = byId(cur.albums), curP = byId(cur.playlists), curTr = byId(cur.tracks);
          let movido = !mismoOrden(cur.albums, inc.albums, ids(cur.albums))
            || !mismoOrden(cur.tracks, inc.tracks, curT)
            || !mismoOrden(cur.playlists, inc.playlists, ids(cur.playlists));
          for (const a of inc.albums || []) {
            const c = curA.get(String(a.id));
            if (c && pos(c) !== pos(a)) movido = true;
          }
          for (const t of inc.tracks || []) {
            const c = curTr.get(String(t.id));
            if (c && (normId(c.albumId) !== normId(t.albumId) || pos(c) !== pos(t))) movido = true;
          }
          for (const p of inc.playlists || []) {
            const c = curP.get(String(p.id));
            if (!c) continue;
            const antes = (c.trackIds || []).map(String), ahora = (p.trackIds || []).map(String);
            if (normId(c.albumId) !== normId(p.albumId) || pos(c) !== pos(p)
                || antes.length !== ahora.length || antes.some((id, i) => id !== ahora[i]))
              movido = true;
          }
          if (movido)
            return sendJson(res, 403, { error: "mover_no_permitido_web" });
        }
        const r = await saveLibrary(b.library || {}, "web", !!b.forceEmpty);
        return sendJson(res, 200, { ok: true, kept: r.kept || null, updatedAt: r.library.updatedAt,
          albums: r.library.albums.length, tracks: r.library.tracks.length });
      }
      case "lyricsEntry": {
        const cur = (await readJson("lyrics.json", 0)) || { tracks: [] };
        const e = b.entry || {};
        const i = cur.tracks.findIndex(t => String(t.id) === String(e.id));
        // Un progreso vacío jamás pisa una letra ya lista (misma versión).
        if (i >= 0 && (cur.tracks[i].lines || []).length && !(e.lines || []).length
            && Number(cur.tracks[i].srcSizeBytes) === Number(e.srcSizeBytes))
          return sendJson(res, 200, { ok: true, kept: "letra_lista" });
        if (i >= 0) cur.tracks[i] = e; else cur.tracks.push(e);
        await writeJson("lyrics.json", cur);
        return sendJson(res, 200, { ok: true });
      }
      case "reproduciendo":
        await writeJson("reproduciendo.json", b.reproduciendo || {});
        return sendJson(res, 200, { ok: true });
      case "assembleUpload":
        return sendJson(res, 403, { error: "subir_no_permitido_web" });
      default: return sendJson(res, 400, { error: "action" });
    }
  } catch (e) {
    sendJson(res, 502, { error: "espacio_fallo", detalle: String(e && e.message || e).slice(0, 200) });
  }
};
