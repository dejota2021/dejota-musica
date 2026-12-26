#!/usr/bin/env python3
"""Migra datos vivos al Worker Cloudflare sin imprimir secretos.

Uso (después de conectar Cloudflare y desplegar cloudflare/):
  SYNC_SECRET=... CLOUDFLARE_STORE_URL=https://...workers.dev \
  CLOUDFLARE_STORE_SECRET=... python3 tools/migrar-cloudflare.py [--dry-run]

Lee JSON/audio del backend actual por /api/sync?kind=raw (autenticado),
sube a /store/<path> del Worker y verifica tamaño+SHA-256 por objeto.
No borra el origen: Supabase/Firestore quedan de respaldo hasta validar.
"""
import argparse, base64, hashlib, json, os, pathlib, re, sys, urllib.parse, urllib.request

BASE = os.environ.get("MUSICA_BACKEND", "https://play.dejota.art").rstrip("/")
CF = os.environ.get("CLOUDFLARE_STORE_URL", "").rstrip("/")
SYNC = os.environ.get("SYNC_SECRET", "")
CF_SECRET = os.environ.get("CLOUDFLARE_STORE_SECRET", "")
JSON_PATHS = ["library.json","album.json","album-sony-camps.json","notas.json","actividad.json","lyrics.json","cola-letras.json",
 "enlaces.json","drive-index.json","biblioteca-letras.json","reproduciendo.json","mute-fotos.json"]

def req(url, method="GET", data=None, headers=None):
    # workers.dev devuelve 403/1010 al User-Agent de urllib.
    h = {"User-Agent": "Mozilla/5.0 dejota-migrador"}; h.update(headers or {})
    r = urllib.request.Request(url, data=data, method=method, headers=h)
    for intento in range(4):
        try:
            with urllib.request.urlopen(r, timeout=120) as x:
                return x.status, x.read(), x.headers.get_content_type()
        except urllib.error.HTTPError as e:
            return e.code, e.read(), "application/octet-stream"
        except Exception:
            if intento == 3: raise
            import time; time.sleep(2 * (intento + 1))

def fs_source(path):
    """Lectura directa de Firestore (respaldo principal si el raw
    desplegado es viejo y rechaza JSON, 25 dic 2026). Misma colección y
    trozos que api/_store.js; la clave web pública se lee de ahí."""
    store = (pathlib.Path(__file__).resolve().parent.parent/"api/_store.js").read_text()
    key = re.search(r'API_KEY = "([^"]+)"', store).group(1)
    base = ("https://firestore.googleapis.com/v1/projects/empresa-6fccc"
            "/databases/(default)/documents/almacen2027mood/")
    doc_id = base64.urlsafe_b64encode(path.encode()).decode().rstrip("=")
    st, body, _ = req(base + doc_id + "?key=" + key)
    if st != 200: return st, body, "application/octet-stream"
    f = json.loads(body).get("fields") or {}
    size = int((f.get("size") or {}).get("integerValue") or 0)
    chunks = int((f.get("chunks") or {}).get("integerValue") or 0)
    ctype = (f.get("contentType") or {}).get("stringValue") or "application/octet-stream"
    parts = []
    for i in range(chunks):
        st, body, _ = req(base + doc_id + "__" + str(i) + "?key=" + key)
        if st != 200: return st, body, ctype
        data = ((json.loads(body).get("fields") or {}).get("data") or {}).get("stringValue")
        if not data: return 404, b"", ctype
        parts.append(base64.b64decode(data))
    return 200, b"".join(parts)[:size], ctype

def source(path):
    q = urllib.parse.urlencode({"kind":"raw","path":path})
    st, data, ctype = req(f"{BASE}/api/sync?{q}", headers={"Authorization":f"Bearer {SYNC}"})
    if st != 200:
        st2, data2, ctype2 = fs_source(path)
        if st2 == 200: return st2, data2, ctype2
        if st == 404: return st, data, ctype
        return st2, data2, ctype2
    return st, data, ctype

def put_cf(path, data, ctype):
    url = CF + "/store/" + "/".join(urllib.parse.quote(p) for p in path.split("/"))
    digest = hashlib.sha256(data).hexdigest()
    st, body, _ = req(url, "PUT", data, {"Authorization":f"Bearer {CF_SECRET}",
        "Content-Type":ctype or "application/octet-stream","X-Content-Sha256":digest})
    if st not in (200,201): raise RuntimeError(f"PUT {path}: {st} {body[:160]!r}")
    st, meta, _ = req(url+"?meta=1", headers={"Authorization":f"Bearer {CF_SECRET}"})
    m = json.loads(meta)
    if st != 200 or m.get("size") != len(data) or m.get("hash") != digest:
        raise RuntimeError(f"verificación {path}: {st} {m}")
    return digest

def local_fallback(path):
    """Espejo local (snapshot/data.js) si el vivo lee vacío por cuota."""
    root=pathlib.Path(__file__).resolve().parent.parent
    snap=json.loads((root/"api/_snapshot.json").read_text())
    if path=="library.json":
        return json.dumps({k:snap[k] for k in ("version","source","albums","tracks","playlists","updatedAt")}).encode()
    if path=="lyrics.json":
        return json.dumps(snap.get("lyrics") or {"tracks":[]}).encode()
    if path=="notas.json":
        txt=(root/"data.js").read_text(); m=re.search(r"window\.__DATA\s*=\s*(\{.*\});?\s*$",txt,re.S)
        if m:
            d=json.loads(m.group(1)); return json.dumps(d.get("notas") or {"version":1,"updatedAt":0,"notes":[]}).encode()
    return None

def richness(path,data):
    try:
        j=json.loads(data)
        return len(j.get("tracks") or [])*100000+len(j.get("notes") or [])*1000+len(j.get("events") or [])
    except Exception: return 0

def main():
    ap=argparse.ArgumentParser(); ap.add_argument("--dry-run",action="store_true"); a=ap.parse_args()
    if not SYNC: sys.exit("falta SYNC_SECRET en el entorno (no pegarlo en chat)")
    if not a.dry_run and not (CF and CF_SECRET): sys.exit("faltan CLOUDFLARE_STORE_URL/SECRET")
    done=[]; missing=[]; library=None
    for path in JSON_PATHS:
        st,data,ctype=source(path)
        if st!=200:  # 404 o cuota 429: espejo local o faltante reportado
            data=local_fallback(path)
            if not data: missing.append(f"{path} (origen {st})"); continue
            st,ctype=200,"application/json"
        fb=local_fallback(path)
        if fb and richness(path,fb)>richness(path,data): data=fb
        if path=="library.json": library=json.loads(data)
        if not a.dry_run: put_cf(path,data,"application/json")
        done.append((path,len(data))); print("ok",path,len(data),file=sys.stderr)
    tracks=(library or {}).get("tracks",[])
    for t in tracks:
        paths=[]
        if t.get("audioPath"): paths.append(t["audioPath"])
        elif t.get("sizeBytes"): paths.append(f"audio/{t['id']}-{t['sizeBytes']}.mp3")
        paths.append(t.get("lightPath") or f"light/{t['id']}-{t['sizeBytes']}.m4a")
        for path in paths:
            st,data,ctype=source(path)
            if st!=200 and path.startswith("light/"):
                local=pathlib.Path(__file__).resolve().parent.parent/"audio"/f"{t['id']}.m4a"
                if local.exists(): st,data,ctype=200,local.read_bytes(),"audio/mp4"
            if st!=200: missing.append(f"{path} (origen {st})"); continue
            if not a.dry_run: put_cf(path,data,ctype)
            done.append((path,len(data))); print("ok",path,len(data),file=sys.stderr)
    cover_paths=["cover.jpg","cover-sony-camps.jpg"]+[f"cover-{a.get('id')}.jpg" for a in (library or {}).get("albums",[])]
    cover_paths += [a.get("coverKey") for a in (library or {}).get("albums",[]) if a.get("coverKey")]
    for path in dict.fromkeys(cover_paths):
        if True:
            st,data,ctype=source(path)
            if st==200:
                if not a.dry_run: put_cf(path,data,"image/jpeg")
                done.append((path,len(data))); print("ok",path,len(data),file=sys.stderr)
            else: missing.append(f"{path} (origen {st})")
    print(json.dumps({"dryRun":a.dry_run,"tracks":len(tracks),"migrados":len(done),
      "bytes":sum(n for _,n in done),"faltantes":missing,
      "objetos":[p for p,_ in done]},ensure_ascii=False,indent=2))
if __name__=="__main__": main()
