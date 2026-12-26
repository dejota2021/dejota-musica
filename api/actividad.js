// Actividad (ingresos y plays) sincronizada con el espacio Actividad:
// POST registra {nombre, evento, cancion, album, fuente, enlaceTitulo,
// dispositivo} + ciudad/país aproximados de Vercel (sin IP guardada).
// GET/DELETE solo con PIN interno. Pestaña por fuente enlace:<codigo>.
const { readJsonFresh, writeJson, readJsonBody, pinOk, espacioPinOk, syncOk, sendJson, corsPreflight, storeDiag } = require("./_store");
const { ALBUM_LINKS, albumLink, publicLink, getLinks } = require("./_enlaces");
module.exports.config = { api: { bodyParser: false } };
const PATH = "actividad.json";
// Memoria de instancia + fusión anti-vacío (25 dic 2026): con la cuota
// de lectura agotada, readJsonFresh devolvía vacío y cada POST pisaba
// actividad.json con 1 solo evento; Pau/sisi se perdían. Nunca se
// escribe un doc con menos eventos que los ya vistos en esta instancia.
let memEvents = [];
async function doc() {
  const d = await readJsonFresh(PATH).catch(() => null);
  const stored = d && Array.isArray(d.events) ? d.events : [];
  const byId = new Map();
  for (const e of stored.concat(memEvents)) if (e && e.id) byId.set(e.id, e);
  memEvents = [...byId.values()].sort((a,b)=>(a.ts||0)-(b.ts||0)).slice(-1000);
  return { events: memEvents.slice(), updatedAt: (d && d.updatedAt) || Date.now() };
}
function geo(req) {
  const dec = v => { try { return decodeURIComponent(String(v || "")); } catch (e) { return String(v || ""); } };
  return { ciudad: dec(req.headers["x-vercel-ip-city"]).slice(0, 80),
           pais: dec(req.headers["x-vercel-ip-country"]).slice(0, 80) };
}
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  try {
    if (req.method === "POST") {
      const b = await readJsonBody(req);
      // Lote público (26 dic 2026, KV al 90%): {eventos:[...]} se
      // registra con UNA lectura y UNA escritura, no una por play.
      const lote = Array.isArray(b.eventos) ? b.eventos.slice(0, 50) : [b];
      const validos = lote.filter(x => x &&
        (x.evento === "play" || x.evento === "entrada"));
      if (!validos.length) return sendJson(res, 400, { error: "evento_no_valido" });
      const d = await doc();
      const g = geo(req);
      for (const x of validos) d.events.push({
        id: Date.now() + "-" + Math.random().toString(36).slice(2, 8),
        nombre: String(x.nombre || "").slice(0, 80),
        evento: x.evento,
        cancion: String(x.cancion || "—").slice(0, 160),
        album: String(x.album || "").slice(0, 120),
        fuente: String(x.fuente || "2027-mood").slice(0, 60),
        enlaceTitulo: String(x.enlaceTitulo || "").slice(0, 120),
        dispositivo: String(x.dispositivo || "").slice(0, 80),
        horaBogota: String(x.horaBogota || "").slice(0, 60),
        ts: Number(x.ts) || Date.now(),
        ...g,
      });
      d.updatedAt = Date.now();
      if (d.events.length > 1000) d.events = d.events.slice(-1000);
      await writeJson(PATH, d);
      // La página dejota.art saluda con nombre+ciudad (25 dic 2026):
      // se devuelve la ciudad/país aproximados ya detectados, sin IP.
      return sendJson(res, 200, { ok: true, batch: Array.isArray(b.eventos),
        n: validos.length, ciudad: g.ciudad, pais: g.pais });
    }
    if (!(pinOk(req) || espacioPinOk(req) || syncOk(req)))
      return sendJson(res, 401, { error: "sin_acceso" });
    if (req.method === "DELETE") {
      const b = await readJsonBody(req);
      // Alias históricos de la misma pestaña: los eventos viejos de
      // 2027 mood/Sony quedaron con fuente "2027-mood"/"sony" y los de
      // los links por álbum con "enlace:<codigo>". Limpiar una pestaña
      // debe borrar AMBAS fuentes o los viejos reaparecen (25 dic 2026).
      const ALIAS = {
        "2027-mood": ["2027-mood", "enlace:2027mood"],
        "enlace:2027mood": ["2027-mood", "enlace:2027mood"],
        "sony": ["sony", "enlace:sony"],
        "enlace:sony": ["sony", "enlace:sony"],
      };
      const fuentes = new Set(ALIAS[String(b.fuente || "")] || [String(b.fuente || "")]);
      const d = await doc();
      const antes = d.events.length;
      d.events = d.events.filter(e => !fuentes.has(String(e.fuente || ""))); d.updatedAt = Date.now();
      await writeJson(PATH, d);
      return sendJson(res, 200, { ok: true, borrados: antes - d.events.length,
        restantes: d.events.filter(e => fuentes.has(String(e.fuente || ""))).length });
    }
    const url = new URL(req.url, "https://play.dejota.art");
    const limit = Math.min(1000, Math.max(1, Number(url.searchParams.get("limit")) || 500));
    const d = await doc();
    const fixed = Object.keys(ALBUM_LINKS).map(c => publicLink(albumLink(c)));
    const custom = (await getLinks().catch(() => []))
      .filter(l => l.active !== false).map(publicLink);
    return sendJson(res, 200, {
      events: d.events.slice(-limit), diag: syncOk(req) ? await storeDiag(PATH) : undefined,
      enlaces: fixed.concat(custom),
    });
  } catch (e) {
    sendJson(res, 502, { error: "actividad_fallo", detalle: String(e && e.message || e).slice(0, 200) });
  }
};
