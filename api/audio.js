// Audio NUNCA por Vercel (25 dic 2026, backend instantáneo): este endpoint
// no lee el almacén ni proxya bytes; redirige 302 al m4a ligero en GitHub
// Pages, donde el espejo del espacio Playlist publica audio/<id>.m4a.
// Cero Usage de Vercel por reproducción: solo el 302 (JSON ni eso).
const { corsHeaders, corsPreflight, sendJson } = require("./_store");

module.exports = async (req, res) => {
  if (corsPreflight(req, res)) return;
  const url = new URL(req.url, "https://dejota-musica.vercel.app");
  const id = (url.searchParams.get("id") || "").replace(/[^A-Za-z0-9_-]/g, "");
  if (!id) return sendJson(res, 400, { error: "sin_id" });
  corsHeaders(res);
  res.statusCode = 302;
  res.setHeader("Location",
    "https://cdn.jsdelivr.net/gh/dejota2021/dejota-musica@main/audio/" +
    encodeURIComponent(id) + ".m4a");
  res.setHeader("Cache-Control", "public, max-age=300, s-maxage=300");
  res.setHeader("X-Audio-Source", "github-pages-redirect");
  res.end();
};
