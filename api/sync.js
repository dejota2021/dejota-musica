// Sincronización espacio Playlist / herramientas -> almacén propio.
// Todo exige Authorization: Bearer <SYNC_SECRET> (env del proyecto).
// JSON: {action:"album"|"lyrics"|"lyricsEntry"|"cola"|"biblioteca"|
//        "reproduciendo"|"delete"|"estado", ...}
// Binario: POST /api/sync?kind=audio|light|cover|letrasTemp&id=&size=&mime=
const { readJson, writeJson, putRaw, getRaw, delPaths, readBody, readJsonBody, syncOk, sendJson, ALBUM_SLUGS, albumSlug, albumPath, coverPath, corsPreflight } = require("./_store");
const { Readable } = require("stream");
const { getLibrary, saveLibrary } = require("./_library");
const { getLinks, publicLink, saveLink, deactivateLink } = require("./_enlaces");
const { getNotasDoc, mergeAndSave } = require("./_notas");
module.exports.config = { api: { bodyParser: false } };

// Anota la ligera en el álbum web que contenga la canción (2027 mood o
// SONY CAMPS), para que /api/audio la sirva.
async function annotateLight(id, size, path, len, url) {
  let found = null;
  for (const slug of ALBUM_SLUGS) {
    const album = await readJson(albumPath(slug), 0);
    if (!album || !album.tracks) continue;
    const t = album.tracks.find(x => String(x.id) === String(id));
    if (t) {
      t.lightPath = path; t.lightSrcSizeBytes = Number(size); t.lightSizeBytes = len; if (url) t.lightUrl = url;
      await writeJson(albumPath(slug), album);
      found = slug;
    }
  }
  const lib = await getLibrary().catch(() => null);
  const lt = lib && lib.tracks.find(x => String(x.id) === String(id));
  if (lt && !(lt.lightPath === path && Number(lt.lightSrcSizeBytes) === Number(size))) {
    lt.lightPath = path; lt.lightSrcSizeBytes = Number(size); lt.lightSizeBytes = len; if (url) lt.lightUrl = url;
    await saveLibrary(lib, lib.source || "espacio");
    found = found || "library";
  }
  return found;
}

module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  try {
    if (!syncOk(req)) return sendJson(res, 401, { error: "no_autorizado" });
    const url = new URL(req.url, "https://musica.dejota.art");
    const kind = url.searchParams.get("kind");
    if (kind) {
      const id = (url.searchParams.get("id") || "").replace(/[^A-Za-z0-9_-]/g, "");
      const size = url.searchParams.get("size") || "";
      if (req.method === "GET" && kind === "raw") {
        // Descarga autenticada de un objeto del almacén (migración a Drive).
        const path = (url.searchParams.get("path") || "");
        // Descarga autenticada solo para herramientas (SYNC_SECRET):
        // una vez por canción nueva hacia Drive/GitHub. La reproducción
        // pública nunca pasa por Vercel.
        if (!/^(audio|light)\/[A-Za-z0-9_-]+\.(mp3|m4a|wav)$/.test(path) &&
            !/^(parts\/[A-Za-z0-9_-]+\/[0-9]+\.bin|letras-temp\/[A-Za-z0-9_-]+\.bin|pending\/[A-Za-z0-9_-]+\.wav)$/.test(path) &&
            !/^[a-z0-9][a-z0-9-]*\.json$/.test(path) &&
            !/^(cover(-[A-Za-z0-9_-]+)?|mute-foto-\d+)\.jpg$/.test(path))
          return sendJson(res, 400, { error: "path" });
        const r = await getRaw(path);
        if (!r || r.statusCode !== 200) { res.statusCode = r && r.statusCode !== 404 ? 502 : 404; return res.end("no"); }
        res.setHeader("Content-Type", "application/octet-stream");
        if (r.blob && r.blob.size) res.setHeader("Content-Length", String(r.blob.size));
        return Readable.fromWeb(r.stream).pipe(res);
      }
      if (req.method === "GET" && (kind === "letrasTemp" || kind === "pending")) {
        const r = await getRaw(kind === "pending" ? "pending/" + id + ".wav" : "letras-temp/" + id + ".bin");
        // 404 solo si de verdad no existe; cuota/almacén caído = su 502,
        // para que letras.py no lo confunda con «sin letrasTemp».
        if (!r || r.statusCode !== 200) { res.statusCode = r && r.statusCode !== 404 ? 502 : 404; return res.end("no"); }
        res.setHeader("Content-Type", "application/octet-stream");
        return Readable.fromWeb(r.stream).pipe(res);
      }
      if (req.method === "DELETE") {
        const paths = { audio: "audio/" + id + "-" + size + ".mp3", light: "light/" + id + "-" + size + ".m4a",
          letrasTemp: "letras-temp/" + id + ".bin", pending: "pending/" + id + ".wav" }[kind];
        if (paths) await delPaths([paths]);
        return sendJson(res, 200, { ok: true });
      }
      const body = await readBody(req);
      if (!body.length) return sendJson(res, 400, { error: "sin_cuerpo" });
      const mime = url.searchParams.get("mime") || "application/octet-stream";
      const part = url.searchParams.get("part");
      // Directo a m4a (26 dic 2026): el original puede ya ser M4A; ext
      // opcional y validado, default .mp3 histórico para no romper rutas.
      const ext = ["mp3", "m4a", "wav"].includes(url.searchParams.get("ext"))
        ? url.searchParams.get("ext") : "mp3";
      const path = kind === "part" ? "parts/" + id + "-" + size + "/" + part + ".bin"
        : kind === "audio" ? "audio/" + id + "-" + size + "." + ext
        : kind === "light" ? "light/" + id + "-" + size + ".m4a"
        : kind === "cover" ? (url.searchParams.get("albumId") ? "cover-" + url.searchParams.get("albumId").replace(/[^A-Za-z0-9_-]/g, "") + ".jpg" : coverPath(albumSlug(url.searchParams.get("album"))))
        : kind === "letrasTemp" ? "letras-temp/" + id + ".bin"
        : kind === "muteFoto" ? "mute-foto-" + id + ".jpg" : null;
      if (!path) return sendJson(res, 400, { error: "kind" });
      // Ligera pública: URL directa CDN con Range, sin pasar por función
      // (reproducción lenta 23 dic: cada rango tardaba ~0,5 s por función).
      const put = await putRaw(path, body, mime, undefined);
      if (kind === "light") await annotateLight(id, size, path, body.length, put && put.url);
      let coverKey = null;
      if (kind === "cover") {
        // Foto al instante (24 dic 2026, Dejota: «Actualizar foto espacio
        // y web al instante que se cambie»): coverKey nuevo en la
        // biblioteca y albumes derivados en esta misma peticion, sin
        // esperar el ciclo de sync de Drive (60 s). La web pide la
        // portada con v=coverKey y /api/cover sirve primero el almacen
        // fresco, no la copia vieja de Drive.
        const albumId = url.searchParams.get("albumId");
        const slug = albumSlug(url.searchParams.get("album"));
        const lib = await getLibrary().catch(() => null);
        const album = lib && lib.albums.find(a => albumId
          ? String(a.id) === String(albumId)
          : (a.slug === slug || (slug === "2027-mood" && a.title === "2027 mood") ||
             (slug === "sony-camps" && a.title === "SONY CAMPS")));
        if (album) {
          coverKey = Date.now();
          album.coverKey = coverKey;
          const { slugOf } = require("./_library");
          const s2 = slugOf(album);
          if (s2 && path !== coverPath(s2)) await putRaw(coverPath(s2), body, "image/jpeg");
          if (path !== "cover-" + album.id + ".jpg")
            await putRaw("cover-" + album.id + ".jpg", body, "image/jpeg");
          await saveLibrary(lib, lib.source || "espacio");
        }
      }
      return sendJson(res, 200, { ok: true, path, size: body.length, url: put && put.url, coverKey });
    }
    if (req.method === "GET" && url.searchParams.get("resumen") === "1") {
      // Resumen vivo para los hooks de segundos (letra/ligera/Drive/
      // espejo): ids y firmas, sin bajar letras ni biblioteca enteras.
      const [library, lyrics, cola, notas] = await Promise.all([
        getLibrary().catch(() => null),
        readJson("lyrics.json", 1000).catch(() => null),
        readJson("cola-letras.json", 1000).catch(() => null),
        getNotasDoc().catch(() => ({ updatedAt: 0, notes: [] })),
      ]);
      const tracks = (library && library.tracks) || [];
      const sizeById = new Map(tracks.map(t => [String(t.id), Number(t.sizeBytes)]));
      const lyricState = {};
      for (const e of ((lyrics && lyrics.tracks) || [])) {
        const complete = (e.lines || []).length > 0 &&
          (e.edited || Number(e.srcSizeBytes) === sizeById.get(String(e.id)));
        lyricState[String(e.id)] = complete ? "lista" : ("progreso:" + (e.progress || 0));
      }
      const missingLyrics = tracks
        .filter(t => lyricState[String(t.id)] !== "lista")
        .map(t => String(t.id));
      const missingLight = tracks
        .filter(t => !(t.lightPath && Number(t.lightSrcSizeBytes) === Number(t.sizeBytes)))
        .map(t => String(t.id));
      const crypto = require("crypto");
      const sig = crypto.createHash("sha256").update(JSON.stringify({
        u: library && library.updatedAt,
        t: tracks.map(t => [t.id, t.albumId, t.title, t.sizeBytes, t.version || 1, t.position, t.lightPath || ""]),
        a: ((library && library.albums) || []).map(a => [a.id, a.title, a.coverKey || "", a.position]),
        p: (library && library.playlists) || [],
        l: lyricState,
        n: notas.updatedAt || 0,
      })).digest("hex").slice(0, 24);
      return sendJson(res, 200, {
        ok: true, sig,
        libraryUpdatedAt: (library && library.updatedAt) || 0,
        trackCount: tracks.length,
        missingLyrics, missingLight,
        cola: ((cola && cola.tracks) || []).map(t => String(t.id)),
        pending: ((library && library.pending) || []).length,
        notasUpdatedAt: notas.updatedAt || 0,
      });
    }
    if (req.method === "GET") { // estado para hooks/tools
      const [album, sonyCamps, lyrics, cola, biblioteca, reproduciendo, library, driveIndex] = await Promise.all([
        readJson("album.json", 2000), readJson(albumPath("sony-camps"), 2000),
        readJson("lyrics.json", 1000),
        readJson("cola-letras.json", 1000), readJson("biblioteca-letras.json", 1000),
        readJson("reproduciendo.json", 1000), getLibrary().catch(() => null),
        readJson("drive-index.json", 2000).catch(() => null)]);
      const enlaces = (await getLinks().catch(() => [])).map(publicLink);
      const notas = await getNotasDoc().catch(() => ({ version: 1, updatedAt: 0, notes: [] }));
      return sendJson(res, 200, { album, sonyCamps,
        albums: { "2027-mood": album, "sony-camps": sonyCamps },
        lyrics, cola, biblioteca, reproduciendo, library, driveIndex, enlaces, notas });
    }
    const b = await readJsonBody(req);
    switch (b.action) {
      case "album": {
        const album = b.album || {};
        // Multi-álbum: slug "sony-camps" -> album-sony-camps.json; sin
        // slug (o 2027-mood) -> album.json histórico.
        const slug = albumSlug(b.slug || album.slug);
        album.slug = slug;
        album.updatedAt = Date.now();
        // Conservar ligera ya generada si la versión no cambió.
        const prev = await readJson(albumPath(slug), 0);
        // Candado anti-vacío (23 dic 2026 12:00, web sin música): una
        // sincronización transitoria con tracks=[] no puede vaciar el álbum
        // publicado ni borrar el audio. Vaciar de verdad exige forceEmpty.
        if (!(album.tracks || []).length && prev && (prev.tracks || []).length && !b.forceEmpty) {
          return sendJson(res, 200, { ok: true, kept: "album_no_vacio", tracks: prev.tracks.length });
        }
        if (prev && prev.tracks) for (const t of album.tracks || []) {
          const p = prev.tracks.find(x => String(x.id) === String(t.id));
          if (p && p.lightPath && Number(p.lightSrcSizeBytes) === Number(t.sizeBytes)) {
            t.lightPath = p.lightPath; t.lightSrcSizeBytes = p.lightSrcSizeBytes; t.lightSizeBytes = p.lightSizeBytes; t.lightUrl = p.lightUrl;
          }
          if (!t.audioPath) t.audioPath = "audio/" + t.id + "-" + t.sizeBytes + "." +
            (["mp3", "m4a", "wav"].includes(t.audioExt) ? t.audioExt : "mp3");
        }
        const changed = await writeJson(albumPath(slug), album);
        // Borrar audio de canciones que ya no están (regla Dejota), salvo
        // que la misma versión siga viva en el otro álbum web (movida).
        if (prev && prev.tracks) {
          const keep = new Set((album.tracks || []).map(t => String(t.id) + ":" + t.sizeBytes));
          for (const other of ALBUM_SLUGS.filter(x => x !== slug)) {
            const oa = await readJson(albumPath(other), 0);
            for (const t of (oa && oa.tracks) || []) keep.add(String(t.id) + ":" + t.sizeBytes);
          }
          const gone = prev.tracks.filter(t => !keep.has(String(t.id) + ":" + t.sizeBytes));
          const lib = await getLibrary().catch(() => null);
          for (const t of (lib && lib.tracks) || []) keep.add(String(t.id) + ":" + t.sizeBytes);
          const paths = [];
          for (const t of gone) { if (t.audioPath) paths.push(t.audioPath); if (t.lightPath) paths.push(t.lightPath); }
          if (paths.length) await delPaths(paths);
        }
        return sendJson(res, 200, { ok: true, changed, album: slug, tracks: (album.tracks || []).length, lists: (album.lists || []).length });
      }
      case "library": {
        const r = await saveLibrary(b.library || {}, (b.library && b.library.source) || "espacio", !!b.forceEmpty);
        return sendJson(res, 200, { ok: true, kept: r.kept || null, updatedAt: r.library.updatedAt,
          albums: r.library.albums.length, tracks: r.library.tracks.length, gone: r.gone || 0 });
      }
      case "lyrics": {
        // Fusión, nunca reemplazo ciego (23 dic 2026: el espacio tenía la
        // letra y la web no; una publicación vacía/vieja no puede borrar
        // letras listas ni editadas ya publicadas).
        const cur = (await readJson("lyrics.json", 0)) || { tracks: [] };
        for (const e of ((b.lyrics && b.lyrics.tracks) || [])) {
          const i = cur.tracks.findIndex(t => String(t.id) === String(e.id));
          if (i >= 0 && cur.tracks[i].edited && !e.edited) continue;
          if (i >= 0 && (cur.tracks[i].lines || []).length && !(e.lines || []).length
              && Number(cur.tracks[i].srcSizeBytes) === Number(e.srcSizeBytes)) continue;
          if (i >= 0) cur.tracks[i] = e; else cur.tracks.push(e);
        }
        return sendJson(res, 200, { ok: true, changed: await writeJson("lyrics.json", cur) });
      }
      case "lyricsEntry": {
        const cur = (await readJson("lyrics.json", 0)) || { tracks: [] };
        const e = b.entry || {};
        const i = cur.tracks.findIndex(t => String(t.id) === String(e.id));
        if (i >= 0 && cur.tracks[i].edited && !e.edited) return sendJson(res, 200, { ok: true, kept: "edited" });
        // Un progreso vacío (generando) jamás pisa una letra ya lista de
        // la misma versión del audio.
        if (i >= 0 && (cur.tracks[i].lines || []).length && !(e.lines || []).length
            && Number(cur.tracks[i].srcSizeBytes) === Number(e.srcSizeBytes))
          return sendJson(res, 200, { ok: true, kept: "letra_lista" });
        // Un progreso <100 tampoco pisa una letra completa del mismo
        // audio (25 dic 2026: retranscripción en bucle por lectura
        // parcial degradaba letras listas a «Letra 5%»).
        if (i >= 0 && (cur.tracks[i].lines || []).length &&
            (cur.tracks[i].progress == null || Number(cur.tracks[i].progress) === 100) &&
            e.progress != null && Number(e.progress) < 100 &&
            Number(cur.tracks[i].srcSizeBytes) === Number(e.srcSizeBytes))
          return sendJson(res, 200, { ok: true, kept: "letra_lista" });
        if (i >= 0) cur.tracks[i] = e; else cur.tracks.push(e);
        return sendJson(res, 200, { ok: true, changed: await writeJson("lyrics.json", cur) });
      }
      case "lyricsDelete": {
        const cur = (await readJson("lyrics.json", 0)) || { tracks: [] };
        const ids = new Set((b.ids || []).map(String));
        cur.tracks = cur.tracks.filter(t => !ids.has(String(t.id)));
        return sendJson(res, 200, { ok: true, changed: await writeJson("lyrics.json", cur) });
      }
      case "cola": return sendJson(res, 200, { ok: true, changed: await writeJson("cola-letras.json", b.cola || { tracks: [] }) });
      case "biblioteca": return sendJson(res, 200, { ok: true, changed: await writeJson("biblioteca-letras.json", b.biblioteca || { tracks: [] }) });
      case "reproduciendo": return sendJson(res, 200, { ok: true, changed: await writeJson("reproduciendo.json", b.reproduciendo || {}) });
      case "assemble": {
        // Subida por partes de 2 MB (límite de cuerpo de función Vercel 4,5 MB):
        // el espacio/tools suben parts/<id>-<size>/<i>.bin y aquí se arma el
        // archivo completo en Blob y se borran las partes.
        const id = String(b.id).replace(/[^A-Za-z0-9_-]/g, "");
        const bufs = [];
        for (let i = 0; i < Number(b.parts); i++) {
          const r = await getRaw("parts/" + id + "-" + b.size + "/" + i + ".bin");
          if (!r || r.statusCode !== 200) return sendJson(res, 400, { error: "falta_parte_" + i });
          bufs.push(Buffer.from(await new Response(r.stream).arrayBuffer()));
        }
        const body = Buffer.concat(bufs);
        // Verificar total + sha256 si el cliente los manda (26 dic 2026,
        // «cortes en la pista»): las partes comparten ruta entre original
        // y ligera, y una parte vieja del mismo tamaño se empalmaba sin
        // error dejando un salto audible. Si no calza: 400 y NO se
        // guarda ni se borran las partes; el reintento re-sube y arma.
        if (b.totalBytes != null && body.length !== Number(b.totalBytes))
          return sendJson(res, 400, { error: "assemble_tamano",
            esperado: Number(b.totalBytes), armado: body.length });
        if (b.sha256) {
          const hash = require("crypto").createHash("sha256")
            .update(body).digest("hex");
          if (hash !== String(b.sha256).toLowerCase())
            return sendJson(res, 400, { error: "assemble_hash" });
        }
        const ext = ["mp3", "m4a", "wav"].includes(b.ext) ? b.ext : "mp3";
        const dest = b.kind === "light" ? "light/" + id + "-" + b.size + ".m4a"
          : b.kind === "letrasTemp" ? "letras-temp/" + id + ".bin"
          : "audio/" + id + "-" + b.size + "." + ext;
        const put = await putRaw(dest, body, b.mime || "audio/mpeg", b.undefined);
        await delPaths(bufs.map((_, i) => "parts/" + id + "-" + b.size + "/" + i + ".bin"));
        if (b.kind === "light") await annotateLight(id, b.size, dest, body.length, put && put.url);
        return sendJson(res, 200, { ok: true, path: dest, size: body.length });
      }
      case "driveIndex": return sendJson(res, 200, { ok: true, changed: await writeJson("drive-index.json", b.index || { files: {}, durations: {} }) });
      case "muteFotos": return sendJson(res, 200, { ok: true, changed: await writeJson("mute-fotos.json", { count: Math.max(0, Number(b.count) || 0) }) });
      case "delete": await delPaths(b.paths || []); return sendJson(res, 200, { ok: true });
      // Enlace personalizado musica.dejota.art/<codigo> (23 dic 2026): el
      // espacio Playlist lo crea al activar compartir; el código que
      // Dejota coloca es el final de la URL. PIN propio opcional de 4
      // dígitos (hash, nunca texto plano); sin PIN manda nombre+PIN general.
      case "enlaceGuardar": {
        const r = await saveLink(b.enlace || b);
        return sendJson(res, r.error ? 400 : 200, r);
      }
      case "enlaceDesactivar": {
        const r = await deactivateLink((b.enlace && b.enlace.code) || b.code);
        return sendJson(res, r.error ? 404 : 200, r);
      }
      // Anotaciones con check por canción (23 dic 2026): el espacio
      // publica su copia (con tumbas de borrado) y recibe la fusión con
      // lo dejado en la web; gana la versión más reciente de cada una.
      case "notas": {
        const notas = await mergeAndSave((b.notas && b.notas.notes) || [], (b.notas && b.notas.colors) || []);
        return sendJson(res, 200, { ok: true, notas });
      }
      default: return sendJson(res, 400, { error: "action" });
    }
  } catch (e) {
    sendJson(res, 502, { error: "sync_fallo", detalle: String(e && e.message || e).slice(0, 200) });
  }
};
