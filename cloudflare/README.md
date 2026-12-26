# dejota-store — almacén en Cloudflare (R2 + KV)

Worker interno que replica el almacén de `api/_store.js` (hoy Supabase +
Firestore, con cuotas que ya dolieron) sobre la capa gratuita de
Cloudflare:

- **R2** (binding `AUDIO`): binarios — audio, portadas, pedazos
  `parts/*.bin`. Bucket privado y **sin cobro de egreso**: reproducir no
  quema cuota de salida, que fue lo que pausó Vercel/Supabase.
- **KV** (binding `DATA`): JSON (`album.json`, `lyrics.json`, `notas.json`…)
  y los metadatos de cada objeto.
- **Meta por objeto**: `{ path, size, hash (sha256), contentType, storage,
  updatedAt }`, igual que la meta de `_store.js`.
- **Escritura solo si cambió el hash**: re-sincronizar lo mismo responde
  `skipped: true` y no gasta operaciones.
- **Range real**: `Range: bytes=a-b` responde `206` y de R2 solo bajan los
  bytes pedidos.
- **Seguro por defecto**: todo `/store/*` exige
  `Authorization: Bearer <STORE_SECRET>`; sin secreto configurado responde
  `503` (falla cerrado, nunca abierto). El secreto no vive en el repo.

Esto todavía **no** está conectado: `api/` no se tocó. Cuando se despliegue,
el cliente en Vercel apunta aquí con dos variables de entorno (abajo).

## API

| Método | Ruta | Qué hace |
|---|---|---|
| `GET` | `/health` | Público, sin datos: estado de bindings y si el secreto existe. |
| `GET` | `/store/<path>` | Bytes del objeto. Acepta `Range`, `If-None-Match` (ETag = hash), `?meta=1` (solo meta en JSON) y `?download=1`. |
| `HEAD` | `/store/<path>` | Solo cabeceras/meta. |
| `PUT` | `/store/<path>` | Escribe el cuerpo tal cual. `201` creado, `200` actualizado o `skipped`. |
| `DELETE` | `/store/<path>` | Borra objeto + meta. Idempotente: `existed` dice si había algo. |

- `<path>` son las rutas de siempre: `album.json`, `album-sony-camps.json`,
  `cover.jpg`, `parts/<id>-<size>/<i>.bin`, `pending/<id>.wav`,
  `letras-temp/<id>.bin`… Sin `..`, sin segmentos vacíos (400 si no).
- Reparto automático: `.json` o `Content-Type: application/json` → KV;
  todo lo demás → R2. Si una ruta cambia de tipo, el lado viejo se limpia.
- Cabeceras de respuesta: `Content-Type`, `Content-Length`,
  `Accept-Ranges`, `Content-Range` (en 206), `ETag`, `X-Store-Hash`,
  `X-Store-Size`, `X-Store-Storage`, `X-Store-Updated-At`.
- `PUT` acepta `X-Content-Sha256` opcional: si no coincide con el cuerpo,
  `400 hash_mismatch` y no escribe.
- Errores en JSON: `{ ok: false, error: "unauthorized" | "not_found" |
  "bad_path" | "too_large" | "range_not_satisfiable" | … }`.
- CORS: preflight abierto y `Access-Control-Allow-Origin` según la variable
  `CORS_ORIGIN` (`*` por defecto; la API exige Bearer y no usa cookies, en
  producción se puede cerrar a `https://musica.dejota.art`).

### Ejemplos

```bash
export STORE_URL="https://dejota-store.<tu-subdominio>.workers.dev"
export STORE_SECRET="<el-secreto>"   # solo en tu terminal, nunca en el repo

curl "$STORE_URL/health"

# JSON -> KV
curl -X PUT "$STORE_URL/store/album.json" \
  -H "Authorization: Bearer $STORE_SECRET" \
  -H "Content-Type: application/json" \
  --data-binary @album.json

# Audio -> R2, y lectura por rango (206)
curl -X PUT "$STORE_URL/store/audio/tema.m4a" \
  -H "Authorization: Bearer $STORE_SECRET" \
  -H "Content-Type: audio/mp4" \
  --data-binary @tema.m4a
curl -H "Authorization: Bearer $STORE_SECRET" \
  -H "Range: bytes=0-1023" "$STORE_URL/store/audio/tema.m4a" -o pedazo.bin

# Meta sin bajar el objeto / borrar
curl -H "Authorization: Bearer $STORE_SECRET" \
  "$STORE_URL/store/audio/tema.m4a?meta=1"
curl -X DELETE -H "Authorization: Bearer $STORE_SECRET" \
  "$STORE_URL/store/audio/tema.m4a"
```

## Despliegue (una vez, cuenta Cloudflare gratuita)

Requiere la cuenta de Cloudflare conectada/iniciada sesión; hoy el conector
de Cloudflare **no** está conectado, así que esto lo corre Dejota (o quien
tenga la cuenta) desde esta carpeta:

```bash
cd cloudflare
npm install                 # trae wrangler (devDependency)
npx wrangler login

# 1) Bucket R2 privado para binarios (+ preview para wrangler dev)
npx wrangler r2 bucket create musica-dejota-audio
npx wrangler r2 bucket create musica-dejota-audio-preview

# 2) KV para JSON/metadatos: pegar los id que entregue en wrangler.toml
#    (reemplazar REEMPLAZAR_CON_ID_KV y REEMPLAZAR_CON_ID_KV_PREVIEW)
npx wrangler kv namespace create DATA
npx wrangler kv namespace create DATA --preview

# 3) Secreto (lo pide por terminal; no queda en ningún archivo)
npx wrangler secret put STORE_SECRET

# 4) Publicar
npx wrangler deploy
curl https://dejota-store.<tu-subdominio>.workers.dev/health
```

Desarrollo local: `cp .dev.vars.example .dev.vars`, poner un secreto de
prueba y `npm run dev` (R2/KV se simulan en local; `.dev.vars` está en
`.gitignore`).

### Conectar Vercel (paso siguiente, fuera de esta carpeta)

En el proyecto de Vercel, variables de entorno de servidor (nunca en el
cliente):

```
CLOUDFLARE_STORE_URL=https://dejota-store.<tu-subdominio>.workers.dev
CLOUDFLARE_STORE_SECRET=<el mismo STORE_SECRET del Worker>
```

Y `_store.js` pasaría a hablar con `GET/PUT/DELETE /store/<path>` en vez de
Supabase/Firestore, conservando rutas, meta y rangos.

## Cuotas gratuitas y límites (verificar vigentes en el dashboard)

Órdenes de magnitud del plan free al escribir esto: Workers ~100 000
peticiones/día; R2 10 GB almacenados, ~1 M operaciones de escritura y
~10 M de lectura al mes, **egreso $0**; KV ~100 000 lecturas/día pero solo
**~1 000 escrituras/día** y 1 GB. De ahí dos cuidados ya metidos en el
diseño y uno pendiente:

- El *skip por hash* evita gastar escritura cuando nada cambió.
- El JSON lleva su meta dentro del mismo registro KV (1 escritura por PUT,
  no 2); un binario gasta 1 escritura R2 + 1 de meta KV.
- Ojo con JSON muy volátiles (actividad, «reproduciendo»): si se escriben
  en cada evento pueden agotar las 1 000 escrituras KV/día. Conviene
  agrupar esos PUT (o mover ese JSON puntual a R2) al conectar el cliente.

Otros límites honestos:

- **KV es eventualmente consistente** (puede tardar hasta ~60 s en verse un
  cambio en otra región). Para enlaces/notas recién escritos, el cliente
  debe tolerar esa ventana o leer su propia escritura desde caché.
- El `PUT` se bufferiza en memoria para calcular el sha256: tope
  `MAX_BYTES` (95 MiB) y JSON máximo 24 MiB (límite KV 25 MiB). Audio
  grande va en pedazos, como ya hace el espacio.
- Un solo rango por petición (lo que pide un reproductor); rango mal
  formado se ignora y se sirve completo, fuera de objeto → `416`.
- Sin listado de objetos a propósito: rutas conocidas, como en `_store.js`.

## Seguridad

- Bucket R2 privado: no activar acceso público ni dominio público del
  bucket; todo pasa por el Worker con Bearer.
- `STORE_SECRET` largo y aleatorio, solo en `wrangler secret` y en las
  variables de servidor de Vercel. Rotarlo = `wrangler secret put` de nuevo
  + actualizar Vercel.
- Comparación del Bearer en tiempo constante; `/health` no expone datos.
