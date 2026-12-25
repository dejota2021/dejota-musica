#!/usr/bin/env python3
"""Espejo espacio Playlist de música -> repo dejota2021/dejota-musica.

Entrada: tools/.estado/espacio.json con {"library": getlibrary,
"notas": gettracknotes.notes, "lyrics": opcional}. Lo escribe el cron
agente que invoca las acciones del espacio (un script no puede).
Regenera data.js: álbumes/canciones/playlists/orden/borrados del espacio,
audio y portadas directos de Drive (dejotamac, carpeta musica.dejota.art),
letras conservadas (nunca se borra una letra lista por una lectura vacía).
Si data.js cambió, lo sube a GitHub main; sin cambios, sin commit.
Ningún audio pasa por Vercel: la página solo sirve HTML/JS liviano."""
import fcntl, hashlib, json, os, re, subprocess, sys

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
        r = subprocess.run([CLI, "drive", "files", "list", "--params",
                            json.dumps(params)], capture_output=True, text=True)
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
    snap = json.load(open(SNAP, encoding="utf-8"))
    lib = snap["library"]
    albums = sorted(lib.get("albums") or [], key=lambda a: a.get("position", 0))
    tracks = lib.get("tracks") or []
    if not albums or not tracks:
        print("snapshot vacío: no toco nada (candado anti-vacío)"); return
    cur = load_current()

    subs = json.load(open(DRIVE_STATE))["subs"]
    light = by_suffix_id(drive_files(subs["light"]), "m4a")
    orig = by_suffix_id(drive_files(subs["audio"]), "mp3")
    covers_drive = by_suffix_id(drive_files(subs["cover"]), "jpg")

    audio, sin_audio = {}, []
    for t in tracks:
        f = light.get(t["id"]) or orig.get(t["id"])
        if f:
            audio[str(t["id"])] = f["id"]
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
        return {"id": t["id"], "albumId": t.get("albumId"),
                "title": t.get("title", ""), "artist": t.get("artist", ""),
                "durationSecs": t.get("durationSecs"),
                "sizeBytes": t.get("sizeBytes"),
                "position": t.get("position", 0),
                "version": t.get("version", 1)}

    album_objs = [{"id": a["id"], "title": a.get("title", ""),
                   "artist": a.get("artist", ""),
                   "position": a.get("position", 0), "coverKey": 1}
                  for a in albums]
    playlists = [{"id": p["id"], "albumId": p.get("albumId"),
                  "title": p.get("title", ""), "trackIds": p.get("trackIds", [])}
                 for p in (lib.get("playlists") or [])]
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
                "coverKey": 1, "tracks": ts, "lists": lists}

    # Letras: las del snapshot si traen líneas; si no, conservar las actuales
    # solo para canciones vigentes (borrada en el espacio = fuera).
    live = {str(t["id"]) for t in tracks}
    lyr = {}
    for src in ((cur.get("lyrics") or {}).get("tracks") or [],
                ((snap.get("lyrics") or {}).get("tracks") or [])):
        for lt in src:
            if str(lt.get("id")) in live and lt.get("lines"):
                lyr[str(lt["id"])] = lt
    notas = [n for n in (snap.get("notas") or cur.get("notas") or [])
             if str(n.get("trackId")) in live]

    data = {"library": library,
            "albums": {"2027-mood": album_view("2027-mood", main_alb),
                       "sony-camps": album_view("sony-camps", sony_alb)},
            "lyrics": {"tracks": [lyr[k] for k in sorted(lyr, key=int)]},
            "notas": notas, "audio": audio, "covers": covers}
    nuevo = "window.__DATA=" + json.dumps(data, ensure_ascii=False) + ";\n"
    viejo = open(DATA, encoding="utf-8").read()
    print(f"espejo: {len(albums)} álbumes, {len(tracks)} canciones, "
          f"{len(audio)} con audio Drive, {len(lyr)} letras, {len(notas)} notas"
          + (f", SIN audio en Drive: {sin_audio}" if sin_audio else ""))
    if hashlib.sha256(nuevo.encode()).hexdigest() == \
       hashlib.sha256(viejo.encode()).hexdigest():
        print("sin cambios: no hay commit"); return
    open(DATA, "w", encoding="utf-8").write(nuevo)
    if "--no-push" in sys.argv:
        print("data.js regenerado (sin push)"); return
    args = dict(REPO, path="data.js",
                message="Espejo del espacio Playlist de música",
                content=nuevo)
    g = subprocess.run([GH, "call-read-tool", "--name", "get_file_contents",
                        "--arguments-json", json.dumps(
                            {"owner": REPO["owner"], "repo": REPO["repo"],
                             "path": "data.js"})],
                       capture_output=True, text=True)
    m = re.search(r"SHA: ([0-9a-f]{40})", g.stdout)
    if m:
        args["sha"] = m.group(1)
    r = subprocess.run([GH, "call-tool", "--name", "create_or_update_file",
                        "--arguments-json", json.dumps(args)],
                       capture_output=True, text=True)
    if r.returncode != 0:
        raise RuntimeError(f"github push: {r.stdout[:300]} {r.stderr[:300]}")
    print("data.js subido a dejota2021/dejota-musica main")


if __name__ == "__main__":
    main()
