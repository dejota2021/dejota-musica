#!/usr/bin/env python3
"""Espejo espacio Playlist de música -> repo dejota2021/dejota-musica.

Entrada: el backend vivo (25 dic 2026, «todo en vivo desde el
backend, segundos»): biblioteca, letras y notas directas de
dejota-musica.vercel.app vía tools/almacen.py, sin cron agente.
Regenera data.js: álbumes/canciones/playlists/orden/borrados del espacio,
audio y portadas directos de Drive (dejotamac, carpeta musica.dejota.art),
letras conservadas (nunca se borra una letra lista por una lectura vacía).
Si data.js cambió, lo sube a GitHub main; sin cambios, sin commit.
Ningún audio pasa por Vercel: la página solo sirve HTML/JS liviano."""
import fcntl, hashlib, json, os, re, subprocess, sys, time

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = os.path.join(BASE, "tools", ".estado", "espacio.json")
DATA = os.path.join(BASE, "data.js")
DRIVE_STATE = os.path.expanduser("~/workspace/2027-mood-vercel/tools/.drive-state.json")
CLI = "/opt/hatch/bin/hatch_gws_cli"
GH = "/opt/hatch/bin/github"
REPO = {"owner": "dejota2021", "repo": "dejota-musica", "branch": "main"}


def drive_files(folder_id):
    out, token = [], None
    while True:
        params = {"q": f"'{folder_id}' in parents and trashed=false",
                  "pageSize": 200,
                  "fields": "nextPageToken,files(id,name,size,modifiedTime)"}
        if token:
            params["pageToken"] = token
        # Reintentos ante fallos transitorios de red/500 de Drive
        # (26 dic 2026: un 500 despertó el hook y al reintentar salió bien).
        for intento in range(3):
            r = subprocess.run([CLI, "drive", "files", "list", "--params",
                                json.dumps(params)], capture_output=True, text=True)
            if r.returncode == 0:
                break
            if intento < 2:
                time.sleep(2 * (intento + 1))
        if r.returncode != 0:
            raise RuntimeError(f"drive list: {r.stdout[:200]} {r.stderr[:200]}")
        d = json.loads(r.stdout)
        out += d.get("files") or []
        token = d.get("nextPageToken")
        if not token:
            return out


def by_suffix_id(files, ext):
    """'Titulo (24).m4a' -> {24: file}; gana el más reciente."""
    m = {}
    for f in files:
        mm = re.search(r"\((\d+)\)\." + ext + r"$", f["name"])
        if not mm:
            continue
        i = int(mm.group(1))
        if i not in m or f.get("modifiedTime", "") > m[i].get("modifiedTime", ""):
            m[i] = f
    return m


def load_current():
    s = open(DATA, encoding="utf-8").read()
    return json.loads(s[len("window.__DATA="):].rstrip().rstrip(";"))


def main():
    lock = open("/tmp/espejo-musica.lock", "w")
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print("otra corrida en curso; salgo"); return
    sys.path.insert(0, os.path.expanduser("~/workspace/2027-mood-vercel/tools"))
    import almacen
    estado = almacen.estado()
    lib = estado.get("library") or {}
    snap = {"lyrics": estado.get("lyrics") or {},
            "notas": (estado.get("notas") or {}).get("notes") or [],
            "colores": (estado.get("notas") or {}).get("colors") or []}
    albums = sorted(lib.get("albums") or [], key=lambda a: a.get("position", 0))
    # Orden estable: la doble copia alternaba el orden de tracks/notas
    # y el espejo commiteaba sin cambios reales, quemando despliegues.
    tracks = sorted(lib.get("tracks") or [],
                    key=lambda t: (t.get("albumId") or 0, t.get("position", 0),
                                   t.get("id") or 0))
    if not albums or not tracks:
        print("snapshot vacío: no toco nada (candado anti-vacío)"); return
    cur = load_current()
    # Candado anti-parcial (25 dic 2026): una lectura parcial del backend
    # (2 o 1 álbum) no puede pisar la biblioteca completa ya publicada.
    cur_alb = (cur.get("library") or {}).get("albums") or []
    cur_trk = (cur.get("library") or {}).get("tracks") or []
    # Borrado legítimo sí propaga (29 dic 2026: dga/gda/l vacíos borrados
    # en el espacio quedaban en gh/play; este candado abortaba ante
    # cualquier encogimiento). El backend ya guarda contra parciales
    # (saveLibrary/conPiso); aquí solo se aborta ante una caída drástica
    # (≤2 álbumes o menos de la mitad de canciones), que sí es parcial.
    _encoge = len(albums) < len(cur_alb) or len(tracks) < len(cur_trk)
    _drastico = len(albums) <= 2 or len(tracks) * 2 < len(cur_trk)
    if _encoge and not _drastico:
        print(f"encogimiento legítimo ({len(cur_alb)}->{len(albums)} álbumes, "
              f"{len(cur_trk)}->{len(tracks)} canciones): propago el borrado")
    if _encoge and _drastico:
        # Adición manual aún no en el backend (25 dic 2026, Benji id 38
        # visible en catálogo sin audio espejado): publicada sin entrada
        # de audio ni archivo local no es lectura parcial ni borrado del
        # espacio; se conserva y el espejo sigue. Una publicada CON audio
        # que falta en el backend sí puede ser parcial/borrada: abortar.
        _ids = {t["id"] for t in tracks}
        _extra = [t for t in cur_trk if t["id"] not in _ids]
        if (len(albums) >= len(cur_alb) and _extra and all(
                str(t["id"]) not in (cur.get("audio") or {})
                and not os.path.exists(os.path.join(
                    BASE, "audio", f"{t['id']}.m4a")) for t in _extra)):
            print("conservo publicadas sin backend ni audio: "
                  + ",".join(str(t["id"]) for t in _extra))
            tracks = sorted(tracks + _extra,
                            key=lambda t: (t.get("albumId") or 0,
                                           t.get("position", 0),
                                           t.get("id") or 0))
        else:
            print(f"snapshot parcial ({len(albums)} álbumes/{len(tracks)} canciones "
                  f"< {len(cur_alb)}/{len(cur_trk)} publicados): no toco nada")
            return

    subs = json.load(open(DRIVE_STATE))["subs"]
    light = by_suffix_id(drive_files(subs["light"]), "m4a")
    # Original en Drive puede ser MP3, M4A (WAV convertido directo a m4a,
    # 26 dic 2026) o WAV: manda el más reciente de los tres.
    _orig_files = drive_files(subs["audio"])
    orig = {}
    for _ext in ("wav", "mp3", "m4a"):
        for _i, _f in by_suffix_id(_orig_files, _ext).items():
            if _i not in orig or _f.get("modifiedTime", "") > orig[_i].get("modifiedTime", ""):
                orig[_i] = _f
    covers_drive = by_suffix_id(drive_files(subs["cover"]), "jpg")

    audio, sin_audio = {}, []
    for t in tracks:
        f = light.get(t["id"]) or orig.get(t["id"])
        if f:
            audio[str(t["id"])] = f["id"]
        elif t.get("lightPath") and int(t.get("lightSrcSizeBytes") or -1) == int(t["sizeBytes"]):
            audio[str(t["id"])] = "backend"
        elif str(t["id"]) in (cur.get("audio") or {}):
            audio[str(t["id"])] = cur["audio"][str(t["id"])]
        else:
            sin_audio.append(t["id"])
    covers = {}
    for a in albums:
        f = covers_drive.get(a["id"])
        if f:
            covers[str(a["id"])] = f["id"]
        elif str(a["id"]) in (cur.get("covers") or {}):
            covers[str(a["id"])] = cur["covers"][str(a["id"])]

    def track_obj(t):
        # hasStems (28 dic 2026): puntico rojo + Mix offline en gh/play.
        # Manda el espacio si lo trae; si no, los stems ya espejados en
        # audio/stems/ de esta repo (voz+pista) son la verdad de gh.
        _hs = t.get("hasStems")
        if not isinstance(_hs, bool):
            _sd = os.path.join(BASE, "audio", "stems")
            _hs = (os.path.exists(os.path.join(_sd, f"{t['id']}-voz.m4a"))
                   and os.path.exists(os.path.join(_sd, f"{t['id']}-pista.m4a")))
        return {"id": t["id"], "albumId": t.get("albumId"), "hasStems": _hs,
                "title": t.get("title", ""), "artist": t.get("artist", ""),
                "durationSecs": t.get("durationSecs"),
                "sizeBytes": t.get("sizeBytes"),
                "position": t.get("position", 0),
                "version": t.get("version", 1),
                # BPM original analizado automaticamente en el espacio
                # (tempo 40-180 BPM en la web de prueba y Mix).
                "bpm": t.get("bpm")}

    album_objs = [{"id": a["id"], "title": a.get("title", ""),
                   "artist": a.get("artist", ""),
                   "position": a.get("position", 0), "coverKey": a.get("coverKey") or 1}
                  for a in albums]
    playlists = [{"id": p["id"], "albumId": p.get("albumId"),
                  "title": p.get("title", ""), "trackIds": p.get("trackIds", [])}
                 for p in sorted(lib.get("playlists") or [],
                                 key=lambda p: p.get("id") or 0)]
    library = {"version": 1, "source": "espejo-espacio",
               "albums": album_objs,
               "tracks": [track_obj(t) for t in tracks],
               "playlists": playlists}

    def slugify(s):
        s = re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")
        return s or "album"

    # Principal = primer álbum (2027 mood), sony-camps = el de ese título;
    # si renombran, se sigue por posición/título conocido sin romper rutas.
    main_alb = albums[0]
    sony_alb = next((a for a in albums if slugify(a["title"]) == "sony-camps"),
                    albums[1] if len(albums) > 1 else albums[0])

    def album_view(slug, a):
        ts = sorted([track_obj(t) for t in tracks if t.get("albumId") == a["id"]],
                    key=lambda t: t["position"])
        lists = [{"id": p["id"], "title": p["title"], "trackIds": p["trackIds"]}
                 for p in playlists if p.get("albumId") == a["id"]]
        return {"slug": slug, "title": a.get("title", ""),
                "artist": a.get("artist", ""), "coverAlbumId": a["id"],
                "coverKey": a.get("coverKey") or 1, "tracks": ts, "lists": lists}

    # Letras: las del snapshot si traen líneas; si no, conservar las actuales
    # solo para canciones vigentes (borrada en el espacio = fuera).
    live = {str(t["id"]) for t in tracks}
    lyr = {}
    for src in ((cur.get("lyrics") or {}).get("tracks") or [],
                ((snap.get("lyrics") or {}).get("tracks") or [])):
        for lt in src:
            if str(lt.get("id")) in live and lt.get("lines"):
                # Normalizar progress: la doble copia alternaba 100/None
                # y el espejo commiteaba cada ~15 s quemando despliegues
                # Vercel (100/día, 25 dic 2026). También su POSICIÓN en
                # el dict: con progress ya presente quedaba en el medio
                # y sin él al final, y data.js alternaba byte a byte
                # commiteando sin cambios reales (26 dic 2026).
                _lt = {k: v for k, v in lt.items() if k != "progress"}
                _lt["progress"] = 100
                lyr[str(lt["id"])] = _lt
    # Notas fusionadas por id (25 dic 2026): el backend leía vacío por
    # cuota y el espejo conservaba la foto vieja sin las notas nuevas
    # del espacio (Mora) ni checks; gana updatedAt mayor, tumba en empate.
    _notas = {}
    for n in (cur.get("notas") or []) + (snap.get("notas") or []):
        prev = _notas.get(str(n.get("id")))
        if (not prev or int(n.get("updatedAt") or 0) > int(prev.get("updatedAt") or 0)
                or (int(n.get("updatedAt") or 0) == int(prev.get("updatedAt") or 0)
                    and n.get("deleted") and not prev.get("deleted"))):
            _notas[str(n.get("id"))] = n
    notas = sorted((n for n in _notas.values()
                    if str(n.get("trackId")) in live),
                   key=lambda n: str(n.get("id")))
    # Colores de prioridad (28 dic 2026): vivían en el espacio/backend
    # pero el espejo no los exportaba y gh/play salía sin color.
    # Fusión por track, gana updatedAt mayor; "" = sin color (tumba).
    _colores = {}
    for c in (cur.get("colores") or []) + (snap.get("colores") or []):
        if str(c.get("trackId")) not in live:
            continue
        prev = _colores.get(str(c.get("trackId")))
        if not prev or int(c.get("updatedAt") or 0) > int(prev.get("updatedAt") or 0):
            _colores[str(c.get("trackId"))] = {
                "trackId": str(c.get("trackId")),
                "color": c.get("color") or "",
                "updatedAt": int(c.get("updatedAt") or 0)}
    colores = [_colores[k] for k in sorted(_colores, key=int)]

    # Sello de cambio para que la página refresque sola (poll): solo avanza
    # si el contenido cambió, para no commitear en cada corrida.
    _sig = hashlib.sha256(json.dumps(
        [library, notas, colores, audio, covers], ensure_ascii=False,
        sort_keys=True).encode()).hexdigest()
    _old = (cur.get("library") or {}).get("updatedAt") or 0
    library["updatedAt"] = _old if cur.get("_sig") == _sig else int(time.time() * 1000)
    data = {"_sig": _sig, "library": library,
            "albums": {"2027-mood": album_view("2027-mood", main_alb),
                       "sony-camps": album_view("sony-camps", sony_alb)},
            "lyrics": {"tracks": [lyr[k] for k in sorted(lyr, key=int)]},
            "notas": notas, "colores": colores, "audio": audio, "covers": covers}
    # Piso anti-vacío del backend: snapshot de biblioteca para api/_library.
    open(os.path.join(BASE, "api", "_snapshot.json"), "w",
         encoding="utf-8").write(json.dumps(
             {**library, "covers": covers,
              "lyrics": {"tracks": [lyr[k] for k in sorted(lyr, key=int)]}},
             ensure_ascii=False))
    nuevo = "window.__DATA=" + json.dumps(data, ensure_ascii=False) + ";\n"
    viejo = open(DATA, encoding="utf-8").read()
    print(f"espejo: {len(albums)} álbumes, {len(tracks)} canciones, "
          f"{len(audio)} con audio Drive, {len(lyr)} letras, {len(notas)} notas, "
          f"{sum(1 for c in colores if c['color'])} colores"
          + (f", SIN audio en Drive: {sin_audio}" if sin_audio else ""))
    # Audio ligero siempre: nueva/cambiada sube, borrada sale de la repo.
    if "--no-push" not in sys.argv:
        sync_audio(tracks, audio, light)
    if hashlib.sha256(nuevo.encode()).hexdigest() == \
       hashlib.sha256(viejo.encode()).hexdigest():
        print("sin cambios en data.js")
    else:
        open(DATA, "w", encoding="utf-8").write(nuevo)
    if "--no-push" in sys.argv:
        print("data.js regenerado (sin push)"); return
    git_sync("Espejo del espacio Playlist de música")
    print("espejo subido a dejota2021/dejota-musica main (git, sin tarjetas)")


# --- Audio ligero en la repo (25 dic 2026) ---
# La integracion GitHub solo sube texto: el AAC ligero va en chunks base64
# audio-src/<id>/NNN.b64 y .github/workflows/audio.yml arma audio/<id>.m4a
# en la repo y borra los chunks. Asi el espejo cubre cancion nueva/cambiada
# (sube su version ligera) y borrada (delete_file del m4a). Portada cambiada
# se refleja sola via data.js (id de Drive nuevo, miniatura sin CORP).
import base64 as _b64, urllib.request as _url

AUDIO_DIR = os.path.join(BASE, "audio")
SRC_DIR = os.path.join(BASE, "audio-src")
MANIFEST = os.path.join(BASE, "tools", ".estado", "audio-manifest.json")


def _download_light(fid, dest):
    # A un .part y reemplazo al final (25 dic 2026): un 404 o corte a
    # mitad de descarga no puede truncar la copia buena ya espejada.
    url = f"https://drive.usercontent.google.com/download?id={fid}&export=media"
    req = _url.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    part = dest + ".part"
    with _url.urlopen(req, timeout=180) as r, open(part, "wb") as f:
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
    # Si ya es m4a, tal cual. Si no (MP3/WAV), directo a AAC ligero
    # 128k faststart (26 dic 2026, sin MP3 intermedio).
    with open(part, "rb") as f:
        head = f.read(12)
    if b"ftyp" not in head:
        tmp = dest + ".new.m4a"
        # Una sola pasada continua, nunca por tramos (priming AAC por
        # tramo = cortes en las uniones, 26 dic 2026); si la duración
        # no calza con el original, no se reemplaza la copia buena.
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", part,
                        "-map", "0:a:0", "-vn", "-c:a", "aac", "-b:a", "128k",
                        "-ar", "44100", "-ac", "2",
                        "-movflags", "+faststart", tmp], check=True)
        def _dur(p):
            return float(subprocess.run(
                ["ffprobe", "-v", "error", "-show_entries",
                 "format=duration", "-of", "csv=p=0", p],
                capture_output=True, text=True).stdout.strip() or 0)
        if abs(_dur(part) - _dur(tmp)) > 0.12:
            os.remove(tmp); os.remove(part)
            raise RuntimeError("ligera cortada: duración no calza")
        os.remove(part)
        os.replace(tmp, dest)
    else:
        os.replace(part, dest)


def _push_paths(paths, message):
    if not paths:
        return
    pf = "/tmp/espejo-paths.bin"
    with open(pf, "wb") as f:
        f.write(b"\0".join(p.encode() for p in paths) + b"\0")
    r = subprocess.run([GH, "push-files", "--owner", REPO["owner"],
                        "--repo", REPO["repo"], "--branch", "main",
                        "--message", message, "--source-dir", BASE,
                        "--paths-file", pf], capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"push audio: {r.stdout[:200]} {r.stderr[:200]}")


def _delete_repo_file(path, message):
    g = subprocess.run([GH, "call-read-tool", "--name", "get_file_contents",
                        "--arguments-json", json.dumps(
                            {"owner": REPO["owner"], "repo": REPO["repo"],
                             "path": path})], capture_output=True, text=True)
    m = re.search(r"SHA: ([0-9a-f]{40})", g.stdout)
    if not m:
        return
    subprocess.run([GH, "call-tool", "--name", "delete_file",
                    "--arguments-json", json.dumps(
                        dict(REPO, path=path, message=message,
                             sha=m.group(1)))],
                   capture_output=True, text=True)


def sync_audio(tracks, audio_ids, light_files):
    """audio_ids: {trackId: driveId}; light_files: {trackId: drive file}."""
    os.makedirs(AUDIO_DIR, exist_ok=True)
    manifest = {}
    if os.path.exists(MANIFEST):
        manifest = json.load(open(MANIFEST))
    live = {str(t["id"]) for t in tracks}
    changed = []
    by_id = {str(t["id"]): t for t in tracks}
    for tid, fid in audio_ids.items():
        f = light_files.get(int(tid)) or {}
        t = by_id.get(tid) or {}
        stamp = f"{fid}:{f.get('modifiedTime','')}:{f.get('size','')}:{t.get('sizeBytes','')}:{t.get('version',1)}"
        local = os.path.join(AUDIO_DIR, f"{tid}.m4a")
        if manifest.get(tid) == stamp and os.path.exists(local):
            continue
        # Archivo ya borrado de Drive (25 dic 2026, canción 36: salió de
        # Drive minutos después de espejarla) pero la copia de la repo ya
        # es de ese mismo fid y versión: sin light, el sello nuevo pierde
        # modifiedTime/size y re-descargar el fid muerto da 404, bloqueando
        # todo el espejo. Conservar copia y sello viejo; si tamaño/versión
        # cambian, el sello deja de calzar y sí se descarga la nueva.
        prev = manifest.get(tid) or ""
        if (not f and prev.startswith(f"{fid}:")
                and prev.endswith(
                    f":{t.get('sizeBytes','')}:{t.get('version',1)}")
                and os.path.exists(local) and os.path.getsize(local) > 0):
            print(f"audio {tid}: ya no está en Drive; "
                  "conservo la copia de la repo")
            continue
        # Un fid que Drive lista pero aún no sirve (404 transitorio al
        # propagar el compartido, 25 dic 2026) no bloquea todo el espejo:
        # se conserva la copia local si existe, no se actualiza el sello
        # y la siguiente corrida reintenta esa canción.
        try:
            if fid == "backend":
                sys.path.insert(0, os.path.expanduser("~/workspace/2027-mood-vercel/tools"))
                import almacen
                data = almacen.bajar(
                    f"/api/sync?kind=raw&path=light/{tid}-{t['sizeBytes']}.m4a")
                with open(local + ".part", "wb") as fh:
                    fh.write(data)
                os.replace(local + ".part", local)
            else:
                _download_light(fid, local)
                # La ligera de Drive puede ser de la versión anterior
                # (26 dic 2026, «UN MUNDO PA LOS 2» v3: Drive/GitHub
                # sonaban 138 s, la v3 dura 142 s). Si la duración no
                # calza con la canción, la buena es la del backend.
                dur = None
                try:
                    dur = float(subprocess.run(
                        ["ffprobe", "-v", "error", "-show_entries",
                         "format=duration", "-of", "csv=p=0", local],
                        capture_output=True, text=True).stdout.strip())
                except Exception:
                    pass
                esperada = float(t.get("durationSecs") or 0)
                if dur and esperada and abs(dur - esperada) > 2.5:
                    print(f"audio {tid}: ligera de Drive dura {dur:.0f}s "
                          f"y la canción {esperada:.0f}s; uso backend")
                    sys.path.insert(0, os.path.expanduser(
                        "~/workspace/2027-mood-vercel/tools"))
                    import almacen
                    data = almacen.bajar(
                        f"/api/sync?kind=raw&path=light/{tid}-{t['sizeBytes']}.m4a")
                    with open(local + ".part", "wb") as fh:
                        fh.write(data)
                    os.replace(local + ".part", local)
        except Exception as e:
            print(f"audio {tid}: descarga falló ({e}); "
                  + ("conservo la copia de la repo" if os.path.exists(local)
                     else "sin copia local, reintento en la próxima corrida"))
            continue
        manifest[tid] = stamp
        changed.append(tid)
    for tid in list(manifest):
        if tid not in live:  # borrada en el espacio = fuera de la repo
            local = os.path.join(AUDIO_DIR, f"{tid}.m4a")
            if os.path.exists(local):
                os.remove(local)
            del manifest[tid]
            print(f"audio {tid} borrado de la repo")
    if changed:
        print("audio ligero actualizado:", ",".join(changed))
    json.dump(manifest, open(MANIFEST, "w"))
    return changed




# --- Subida git directa sin tarjetas (25 dic 2026, pedido de Dejota) ---
# Llave SSH de despliegue de esta maquina (~/.ssh/dejota-musica-deploy)
# agregada a la repo con escritura: git push directo, binarios incluidos,
# sin aprobacion por subida. La integracion GitHub (call-tool) pedia
# tarjeta fresca cada vez y no sirve para el espejo automatico.
GIT_ENV = dict(os.environ,
               GIT_SSH_COMMAND="ssh -i ~/.ssh/dejota-musica-deploy "
                               "-o IdentitiesOnly=yes -p 443 "
                               "-o StrictHostKeyChecking=accept-new "
                               "-o ProxyCommand='python3 " + BASE +
                               "/tools/ssh-proxy.py %h %p'")


def _git(*args, check=True):
    r = subprocess.run(["git", "-C", BASE] + list(args),
                       capture_output=True, text=True, env=GIT_ENV)
    if check and r.returncode != 0:
        raise RuntimeError(f"git {' '.join(args)}: {r.stderr[:300]}")
    return r


def git_sync(message):
    if not os.path.isdir(os.path.join(BASE, ".git")):
        _git("init", "-b", "main")
        _git("remote", "add", "origin",
             "ssh://git@ssh.github.com/dejota2021/dejota-musica.git")
        _git("config", "user.name", "espejo-musica")
        _git("config", "user.email", "espejo@dejota.art")
        # Adoptar el historial remoto sin pisar archivos locales del espejo.
        _git("fetch", "origin", "main")
        _git("reset", "--soft", "origin/main")
    else:
        _git("fetch", "origin", "main", check=False)
        # 28 dic 2026: los commits locales ya habían subido a GitHub por
        # otra vía (mismo árbol, otro sha en origin/main); el rebase
        # reaplicaba lo ya aplicado, chocaba en faceid.js/tempo-prueba.html
        # y dejaba el repo a mitad de rebase, con commits imposibles por
        # archivos sin fusionar. Si el árbol local ya es idéntico al
        # remoto, adoptar el remoto con reset --soft (conserva el árbol
        # de trabajo y el índice: los cambios del espejo sin commitear
        # sobreviven). Si el rebase choca de verdad, abortarlo y fallar
        # dejando el repo limpio, nunca seguir a commitear con conflictos.
        local_tree = _git("rev-parse", "HEAD^{tree}",
                          check=False).stdout.strip()
        remote_tree = _git("rev-parse", "origin/main^{tree}",
                           check=False).stdout.strip()
        head = _git("rev-parse", "HEAD", check=False).stdout.strip()
        remote = _git("rev-parse", "origin/main",
                      check=False).stdout.strip()
        if local_tree and local_tree == remote_tree and head != remote:
            _git("reset", "--soft", "origin/main", check=False)
        elif head and remote and _git(
                "merge-base", "--is-ancestor", "origin/main", "HEAD",
                check=False).returncode == 0:
            # origin/main igual o detrás de HEAD: no hay nada que
            # reaplicar. No rebasear igual: data.js y api/_snapshot.json
            # recién generados están sin stagear y git rechaza cualquier
            # rebase con el árbol sucio («cannot rebase: You have
            # unstaged changes»), aunque sea un no-op — eso tumbó el
            # espejo el 28 dic 2026 16:06 UTC con HEAD == origin/main y
            # solo una nota nueva por subir.
            pass
        elif head and remote and _git(
                "merge-base", "--is-ancestor", "HEAD", "origin/main",
                check=False).returncode == 0 and _git(
                "diff", "--quiet", "origin/main",
                check=False).returncode == 0:
            # origin/main adelante por un commit manual vía GitHub y el
            # árbol local ya trae exactamente ese cambio sin stagear
            # (28 dic 2026, «Sin tarjeta Sin lista: sueltas afuera»):
            # el rebase chocaba con «cannot rebase: You have unstaged
            # changes» y tumbaba el espejo. Adoptar el remoto con
            # reset --mixed: mueve HEAD e índice, no toca el árbol.
            _git("reset", "--mixed", "origin/main", check=False)
        else:
            r = _git("rebase", "origin/main", check=False)
            if r.returncode != 0:
                _git("rebase", "--abort", check=False)
                raise RuntimeError(
                    "git_sync: rebase contra origin/main falló; repo "
                    "dejado sin empujar: " + r.stderr.strip()[:300])
    paths = ["data.js", "audio", "index.html", "espacio.html",
             "sony-camps.html", "404.html", "actividad.html", "espacio",
             "sony-camps", "2027mood", "sony", "catalogo", "3m3", "shim.js", "offline.js", "faceid.js", "tempo-prueba.html", "sw.js", "api", "favicon.ico", "assets",
             "manifest.webmanifest", "vercel.json", "tools/espejo.py",
             "tools/ssh-proxy.py", ".github", "audio-src"]
    # Solo pathspecs que existen o están en el índice (borrados incluidos).
    tracked = set(_git("ls-files", check=False).stdout.split())
    paths = [x for x in paths if os.path.exists(os.path.join(BASE, x))
             or any(t == x or t.startswith(x + "/") for t in tracked)]
    # Carrera con commits manuales en esta misma repo (25 dic 2026:
    # «cannot lock ref HEAD: is at ad7573b but expected f067a79»): otro
    # proceso puede commitear entre el add y el commit del espejo y git
    # aborta el update del ref. Reintentar sobre el HEAD nuevo; si ese
    # commit ya incluyó lo staged, la siguiente vuelta lo ve sin cambios
    # y solo empuja lo pendiente. Igual con un push rechazado por un
    # remoto que avanzó: fetch + rebase y reintento.
    for intento in range(3):
        _git("add", "-A", *paths)
        if _git("diff", "--cached", "--quiet", check=False).returncode == 0:
            # Empujar igual si hay commits locales sin subir (25 dic 2026:
            # un push rechazado dejaba el arreglo sin desplegar en Vercel).
            ahead = _git("rev-list", "--count", "origin/main..HEAD",
                         check=False).stdout.strip()
            if not ahead or ahead == "0":
                print("git: sin cambios que subir")
                return
        else:
            r = _git("commit", "-m", message, check=False)
            if r.returncode != 0:
                print(f"git commit en carrera (intento {intento + 1}): "
                      f"{r.stderr.strip()[:200]}")
                time.sleep(1)
                continue
        r = _git("push", "origin", "main", check=False)
        if r.returncode == 0:
            print("git push ok (sin tarjetas)")
            return
        print(f"git push rechazado (intento {intento + 1}): "
              f"{r.stderr.strip()[:200]}")
        _git("fetch", "origin", "main", check=False)
        r = _git("rebase", "origin/main", check=False)
        if r.returncode != 0:
            _git("rebase", "--abort", check=False)
            raise RuntimeError(
                "git_sync: rebase contra origin/main falló tras push "
                "rechazado; repo dejado sin empujar: "
                + r.stderr.strip()[:300])
    raise RuntimeError("git_sync: no se pudo commitear/empujar tras 3 intentos")


if __name__ == "__main__":
    main()
