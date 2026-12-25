// Letra sincronizada en vivo desde el backend (25 dic 2026, Dejota:
// «todo en vivo desde el backend, segundos»): sin caché CDN larga; una
// letra recién generada se ve en el siguiente sondeo de la página.
const { readJson, sendJson, corsPreflight } = require("./_store");
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  const lyrics = await readJson("lyrics.json", 1000);
  sendJson(res, 200, lyrics && Array.isArray(lyrics.tracks) ? lyrics : { tracks: [] },
    "no-store");
};
