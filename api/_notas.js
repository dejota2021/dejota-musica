// Anotaciones por canción con cuadritos de check (23 dic 2026, Dejota:
// «dejar anotaciones en cada canción en cada track como lista cuadritos
// de check» en web e interno). Viven en notas.json del almacén propio y
// se fusionan por id con «gana la versión más reciente» (updatedAt): la
// web escribe aquí con su PIN y el espacio Playlist publica/baja el
// mismo documento vía /api/sync (action "notas"), así una anotación
// dejada en musica.dejota.art aparece en el espacio y al revés. Borrar
// deja una tumba (deleted:true) para que el borrado viaje y nada
// resucite al fusionar copias viejas.
const crypto = require("crypto");
const { readJsonFresh, writeJson } = require("./_store");

const PATH = "notas.json";
const MAX_TEXT = 500;
const MAX_PER_TRACK = 200;
const TOMBSTONE_MS = 180 * 24 * 60 * 60 * 1000;

function cleanNote(n) {
  if (!n || typeof n !== "object") return null;
  const id = String(n.id || "");
  if (!/^[A-Za-z0-9_-]{6,64}$/.test(id)) return null;
  const trackId = String(n.trackId == null ? "" : n.trackId);
  if (!/^\d{1,12}$/.test(trackId)) return null;
  const text = String(n.text || "").trim().slice(0, MAX_TEXT);
  if (!text && !n.deleted) return null;
  const createdAt = Number(n.createdAt) || 0;
  const updatedAt = Number(n.updatedAt) || createdAt;
  return {
    id,
    trackId,
    text,
    done: !!n.done,
    author: String(n.author || "").trim().slice(0, 40),
    createdAt,
    updatedAt,
    deleted: !!n.deleted,
  };
}
// Color de prioridad por cancion (27 dic 2026, Dejota: rojo alta,
// azul media, verde listo; sin texto, solo el color). Vive en el
// mismo notas.json: fusion por track, gana updatedAt mayor; "" = sin
// color y tambien viaja para que el quitar se sincronice.
const COLORS = ["", "rojo", "azul", "verde"];
function cleanColor(c) {
  if (!c || typeof c !== "object") return null;
  const trackId = String(c.trackId == null ? "" : c.trackId);
  if (!/^\d{1,12}$/.test(trackId)) return null;
  const color = String(c.color || "");
  if (!COLORS.includes(color)) return null;
  return { trackId, color, updatedAt: Number(c.updatedAt) || 0 };
}
function cleanColors(list) {
  const out = [];
  for (const c of Array.isArray(list) ? list : []) {
    const clean = cleanColor(c);
    if (clean) out.push(clean);
  }
  return out;
}
function mergeColors(current, incoming) {
  const byTrack = new Map();
  for (const c of [...cleanColors(current), ...cleanColors(incoming)]) {
    const prev = byTrack.get(c.trackId);
    if (!prev || c.updatedAt > prev.updatedAt) byTrack.set(c.trackId, c);
  }
  return [...byTrack.values()].sort((a, b) => Number(a.trackId) - Number(b.trackId));
}
function cleanNotes(list) {
  const out = [];
  for (const n of Array.isArray(list) ? list : []) {
    const c = cleanNote(n);
    if (c) out.push(c);
  }
  return out;
}
async function getNotasDoc() {
  const cur = await readJsonFresh(PATH).catch(() => null);
  return {
    version: 1,
    updatedAt: Number(cur && cur.updatedAt) || 0,
    notes: cleanNotes(cur && cur.notes),
    colors: cleanColors(cur && cur.colors),
  };
}
// Fusión por id: gana updatedAt mayor; en empate gana la tumba.
function mergeNotes(current, incoming) {
  const byId = new Map();
  for (const n of [...cleanNotes(current), ...cleanNotes(incoming)]) {
    const prev = byId.get(n.id);
    if (!prev || n.updatedAt > prev.updatedAt ||
        (n.updatedAt === prev.updatedAt && n.deleted && !prev.deleted)) {
      byId.set(n.id, n);
    }
  }
  const cutoff = Date.now() - TOMBSTONE_MS;
  return [...byId.values()]
    .filter(n => !n.deleted || n.updatedAt > cutoff)
    .sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
}
async function saveDoc(notes, colors) {
  const doc = { version: 1, updatedAt: Date.now(), notes, colors: colors || [] };
  await writeJson(PATH, doc);
  return doc;
}
// El espacio publica su copia completa (con tumbas) y recibe la fusión.
async function mergeAndSave(incoming, incomingColors) {
  const cur = await getNotasDoc();
  const merged = mergeNotes(cur.notes, incoming);
  const mergedColors = mergeColors(cur.colors, incomingColors);
  if (JSON.stringify(merged) === JSON.stringify(cur.notes) &&
      JSON.stringify(mergedColors) === JSON.stringify(cur.colors)) return cur;
  return saveDoc(merged, mergedColors);
}
function publicNotes(doc, trackIds) {
  const allow = trackIds ? new Set([...trackIds].map(String)) : null;
  return (doc.notes || []).filter(n => !n.deleted && (!allow || allow.has(n.trackId)));
}
function publicColors(doc, trackIds) {
  const allow = trackIds ? new Set([...trackIds].map(String)) : null;
  return (doc.colors || []).filter(c => c.color && (!allow || allow.has(c.trackId)));
}
// Una operación desde la web (añadir / marcar / borrar). canDeleteAny:
// código de /espacio (Dejota); con PIN general o de enlace solo se borra
// lo propio (mismo nombre con el que se entró).
async function applyNoteOp(op, opts) {
  const { author, canDeleteAny, trackIds } = opts || {};
  const doc = await getNotasDoc();
  const notes = doc.notes;
  const colors = doc.colors || [];
  const now = Date.now();
  const allow = trackIds ? new Set([...trackIds].map(String)) : null;
  if (op.op === "add") {
    const trackId = String(op.trackId == null ? "" : op.trackId);
    if (!/^\d{1,12}$/.test(trackId) || (allow && !allow.has(trackId)))
      return { error: "cancion_no_valida" };
    const text = String(op.text || "").trim().slice(0, MAX_TEXT);
    if (!text) return { error: "anotacion_vacia" };
    const alive = notes.filter(n => !n.deleted && n.trackId === trackId).length;
    if (alive >= MAX_PER_TRACK) return { error: "demasiadas_anotaciones" };
    notes.push({
      id: "n" + now.toString(36) + crypto.randomBytes(6).toString("hex"),
      trackId,
      text,
      done: false,
      author: String(author || "").trim().slice(0, 40),
      createdAt: now,
      updatedAt: now,
      deleted: false,
    });
  } else if (op.op === "toggle" || op.op === "delete") {
    const note = notes.find(n => n.id === String(op.id || "") && !n.deleted);
    if (!note || (allow && !allow.has(note.trackId)))
      return { error: "anotacion_no_existe" };
    if (op.op === "delete" && !canDeleteAny &&
        note.author.trim().toLowerCase() !== String(author || "").trim().toLowerCase())
      return { error: "solo_tus_anotaciones" };
    if (op.op === "toggle") note.done = !!op.done;
    else note.deleted = true;
    note.updatedAt = Math.max(now, note.updatedAt + 1);
  } else if (op.op === "color") {
    const trackId = String(op.trackId == null ? "" : op.trackId);
    if (!/^\d{1,12}$/.test(trackId) || (allow && !allow.has(trackId)))
      return { error: "cancion_no_valida" };
    const color = String(op.color || "");
    if (!COLORS.includes(color)) return { error: "color_no_valido" };
    const prev = colors.find(c => c.trackId === trackId);
    const entry = {
      trackId, color,
      updatedAt: Math.max(now, (prev ? prev.updatedAt : 0) + 1),
    };
    if (prev) Object.assign(prev, entry);
    else colors.push(entry);
  } else {
    return { error: "op" };
  }
  return { doc: await saveDoc(mergeNotes(notes, []), mergeColors(colors, [])) };
}
module.exports = { getNotasDoc, mergeAndSave, applyNoteOp, publicNotes, publicColors, cleanNotes };
