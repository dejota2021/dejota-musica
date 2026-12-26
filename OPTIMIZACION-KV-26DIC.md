# Optimización Cloudflare KV — 26 dic 2026

Motivo: KV llegó al 90% del límite diario gratis (aviso 08:31 Bogotá,
reinicia 19:00). Regla de Dejota: gratis, sin suscripciones, audio
nunca por Vercel, publicar primero en GitHub y probar ahí.

## Ya en GitHub (cliente, GitHub Pages)

- Álbum público lee biblioteca/letras/notas de `data.js` en GitHub:
  escuchar no golpea Cloudflare KV.
- Sondeo inteligente: abrir, volver a la pestaña, enfocar, recuperar
  conexión, dar play y respaldo cada 45 s solo con pestaña visible.
  Antes el diseño era cada 3 s: 1.200 lecturas/hora/pestaña. Ahora
  máximo 80/hora/pestaña y en público van a GitHub (cero KV).
- `data.js` se revalida con ETag (`cache: "no-cache"`, sin `?t=`):
  si no cambió, GitHub/Fastly responde 304 sin bajar el archivo.
- `/espacio` manda `If-None-Match`; la API responde ETag/304 si la
  biblioteca, letras y notas no cambiaron.
- Actividad pública en lote: una escritura por lote (máx. 30 s,
  8 eventos o al ocultar/salir), no una por play.
- Audio directo de GitHub Pages/R2, nunca por Vercel.

## Worker dejota-store (código en `cloudflare/src/index.js`)

- JSON (biblioteca, notas, actividad, letras) se escribe en R2,
  igual que el audio. KV queda solo como puntero de versión
  (`meta:<path>`); la copia JSON vieja en KV se conserva como
  respaldo de migración, no se borra en este cambio.
- Lectura normal resuelve meta desde R2 (`head`): cero operaciones
  KV. KV solo se consulta si el objeto aún no está en R2.
- GET `/store/*` autorizado se sirve de Cache API 60 s; PUT y
  DELETE invalidan. ETag/304 ya existía y se mantiene.
- Audio público `/audio/*`: meta desde R2, cero KV, caché
  immutable un año (archivos versionados).

### Despliegue del Worker (pendiente, no hecho en este cambio)

El Worker no se despliega desde GitHub Pages. Cuando Dejota lo
apruebe, desde `cloudflare/` con la cuenta dejotamac:

```sh
npx wrangler deploy
```

Verificar después: `/health` 200, un GET `/store/library.json`
autorizado, un play público y que el aviso KV del día siguiente
no pase de 70%. La primera escritura de cada JSON lo migra a R2;
las lecturas previas siguen saliendo de KV como respaldo.

## Vercel

Nada de esto se publicó en Vercel. `play.dejota.art` recibe el
cliente nuevo solo cuando haya cupo y Dejota confirme expresamente
«va para vercel», en una sola publicación agrupada.
