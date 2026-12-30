// Verificación de clave de enlaces (links por álbum play.dejota.art/<album>
// y enlaces personalizados). La clave solo se compara por hash.
const { readJsonBody, sendJson, corsPreflight } = require("./_store");
const { findLink, pinHash, albumLinkPinOk, ALBUM_LINKS, albumLink, publicLink, getLinks } = require("./_enlaces");
module.exports.config = { api: { bodyParser: false } };
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  try {
    if (req.method === "GET") {
      const fixed = Object.keys(ALBUM_LINKS).map(c => publicLink(albumLink(c)));
      const custom = (await getLinks().catch(() => []))
        .filter(l => l.active !== false).map(publicLink);
      return sendJson(res, 200, { ok: true, enlaces: fixed.concat(custom) });
    }
    const b = await readJsonBody(req);
    const link = await findLink(b.code).catch(() => null);
    if (!link) return sendJson(res, 404, { error: "enlace_no_existe" });
    const pin = String(b.pin || "");
    if (link.albumLink && link.open)
      return sendJson(res, 200, { ok: true, open: true, general: false });
    if (link.albumLink)
      return sendJson(res, 200, { ok: albumLinkPinOk(pin, link.code), general: false });
    if (link.pinHash)
      return sendJson(res, 200, { ok: /^\d{4}$/.test(pin) && pinHash(link.code, pin) === link.pinHash, general: false });
    return sendJson(res, 200, { ok: true, general: true });
  } catch (e) {
    sendJson(res, 502, { error: "enlaces_fallo" });
  }
};
