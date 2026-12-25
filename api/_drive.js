// Almacén definitivo en Google Drive de Dejota (23 dic 2026, su elección:
// «La definitiva: audio en tu Drive, web ligera»). Audio, portadas, letras
// y fotos MUTE viven en la carpeta «musica.dejota.art» del Drive de
// dejotamusica (empresa/artista, 100 GB); la web solo reproduce por rangos
// sin copiar a Blob/Firestore/Supabase. tools/drive_sync.py (hook en la VM)
// sube lo nuevo desde el espacio, comparte cada archivo «cualquiera con el
// enlace» (lector, sin descubrir) y publica drive-index.json en el almacén
// de metadatos: {files:{<ruta>:{id,size,mime,hash}},durations:{<id>:secs}}.
// Sin entrada en el índice se cae al almacén anterior (Supabase): nunca
// silencio mientras algo se está sincronizando.
const { readJson } = require("./_store");

async function getDriveIndex() {
  const idx = await readJson("drive-index.json", 2000).catch(() => null);
  return idx && idx.files ? idx : { files: {}, durations: {} };
}
async function driveEntry(path) {
  if (!path) return null;
  const idx = await getDriveIndex();
  const e = idx.files[path];
  return e && e.id && e.size ? e : null;
}
// Range real a Drive: solo bajan los bytes pedidos (verificado 206 exacto
// con drive.usercontent.google.com/download, 23 dic 2026).
async function driveRange(entry, start, end) {
  const url = "https://drive.usercontent.google.com/download?id=" +
    encodeURIComponent(entry.id) + "&export=download&confirm=t";
  const r = await fetch(url, {
    headers: { Range: "bytes=" + start + "-" + end },
    redirect: "follow",
  }).catch(() => null);
  if (!r || (r.status !== 206 && r.status !== 200) || !r.body) return null;
  return r;
}
module.exports = { getDriveIndex, driveEntry, driveRange };
