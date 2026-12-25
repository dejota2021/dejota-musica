// Letra sincronizada (solo resultado) desde Vercel Blob.
const { readJson, sendJson, corsPreflight } = require("./_store");
module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  const lyrics = await readJson("lyrics.json", 60000);
  sendJson(res, 200, lyrics && Array.isArray(lyrics.tracks) ? lyrics : { tracks: [] },
    "public, s-maxage=60, stale-while-revalidate=600");
};
