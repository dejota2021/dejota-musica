// Letra sincronizada en vivo desde el backend (25 dic 2026, Dejota:
// «todo en vivo desde el backend, segundos»): sin caché CDN larga; una
// letra recién generada se ve en el siguiente sondeo de la página.
const { readJson, sendJson, corsPreflight } = require("./_store");
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  const lyrics = await readJson("lyrics.json", 1000);
  const live = lyrics && Array.isArray(lyrics.tracks) ? lyrics.tracks : [];
  // Anti-vacío: si el vivo viene vacío por cuota, letras del espejo.
  let snap = [];
  try { snap = (require("./_snapshot.json").lyrics || {}).tracks || []; } catch (e) {}
  const ids = new Set(live.map(t => String(t.id)));
  sendJson(res, 200, { tracks: live.concat(snap.filter(t => !ids.has(String(t.id)))) },
    "no-store");
};
