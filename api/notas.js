// Anotaciones con check por canción para la web (23 dic 2026): quien
// entró con nombre+PIN (principal, /sony-camps), con el código de
// /espacio o con el PIN de un enlace personalizado puede dejar
// anotaciones en cada track, marcarlas y borrar las suyas; con el
// código de /espacio se puede borrar cualquiera. Todo se guarda en
// notas.json y el espacio Playlist lo sincroniza en los dos sentidos.
// Con enlace personalizado solo se ven/tocan las canciones de ese
// enlace. Sin acceso válido no se lee ni se escribe nada.
const { readJsonBody, syncOk, pinOk, espacioPinOk, sendJson, corsPreflight } = require("./_store");
const { getNotasDoc, applyNoteOp, publicNotes, publicColors } = require("./_notas");
const { findLink, resolveAlbum, pinHash, albumLinkPinOk } = require("./_enlaces");
module.exports.config = { api: { bodyParser: false } };

async function auth(req, enlaceCode) {
  if (syncOk(req) || espacioPinOk(req)) return { ok: true, canDeleteAny: true, trackIds: null };
  if (pinOk(req)) return { ok: true, canDeleteAny: false, trackIds: null };
  if (enlaceCode) {
    const link = await findLink(enlaceCode).catch(() => null);
    const pin = String(req.headers["x-pin"] || "");
    if (link && ((link.pinHash && /^\d{4}$/.test(pin) &&
        pinHash(link.code, pin) === link.pinHash) ||
        (link.albumLink && albumLinkPinOk(pin, link.code)))) {
      const album = await resolveAlbum(link).catch(() => null);
      if (album) return {
        ok: true, canDeleteAny: false,
        trackIds: album.tracks.map(t => String(t.id)),
      };
    }
  }
  return { ok: false };
}

module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  try {
    const url = new URL(req.url, "https://musica.dejota.art");
    if (req.method === "GET") {
      const a = await auth(req, url.searchParams.get("enlace"));
      if (!a.ok) return sendJson(res, 401, { error: "sin_acceso" });
      const doc = await getNotasDoc();
      return sendJson(res, 200, { ok: true, notes: publicNotes(doc, a.trackIds), colors: publicColors(doc, a.trackIds), notasUpdatedAt: doc.updatedAt || 0 });
    }
    const b = await readJsonBody(req);
    const a = await auth(req, b.enlace || url.searchParams.get("enlace"));
    if (!a.ok) return sendJson(res, 401, { error: "sin_acceso" });
    const r = await applyNoteOp(b, {
      author: b.author,
      canDeleteAny: a.canDeleteAny,
      trackIds: a.trackIds,
    });
    if (r.error) return sendJson(res, 400, { error: r.error });
    return sendJson(res, 200, { ok: true, notes: publicNotes(r.doc, a.trackIds), colors: publicColors(r.doc, a.trackIds), notasUpdatedAt: r.doc.updatedAt || 0 });
  } catch (e) {
    sendJson(res, 502, { error: "notas_fallo", detalle: String(e && e.message || e).slice(0, 200) });
  }
};
