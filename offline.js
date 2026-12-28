/* dejota-musica — offline web real (25 dic 2026, Dejota: «activa el
   offline de versión web»). La canción escuchada 8 s o más se guarda
   COMPLETA en este navegador, una por una y con prioridad baja, sin
   competir con el play; punto verde en la fila y reproducción en modo
   avión desde la copia guardada (sw.js sirve los rangos).
   Audio NUNCA por Vercel: la copia se baja del m4a ligero de GitHub
   (jsDelivr/raw) o del propio origen en GitHub Pages. Si la canción
   aún no está espejada en GitHub, se reintenta luego: nunca se guarda
   una versión vieja bajo la clave de la nueva.
   Límite real: la primera vez necesita conexión para guardar. */
(function () {
  "use strict";
  var AUDIO_CACHE = "mood-audio-v1"; // misma caché/clave que la web anterior
  var saved = new Set(), queued = new Set(), retryAt = {};
  var queue = [], saving = false, audioEl = null, getCurrent = null,
      onSaved = null, listenedKey = "", listenedSecs = 0, lastT = 0;
  var base = "";
  try { base = new URL(".", document.currentScript.src).href; } catch (e) {}

  if ("serviceWorker" in navigator && base) {
    navigator.serviceWorker.register(base + "sw.js?v=10", { scope: base, updateViaCache: "none" }).then(function(r){if(r&&r.update)r.update().catch(function(){})})
      .catch(function () {});
  }
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(function () {});
  }

  function vOf(t) { return (t.sizeBytes || 0) + "-" + (t.version || 1); }
  function keyOf(id, v) { return String(id) + "|" + String(v || ""); }
  function canonicalUrl(t) {
    // q=aac192 es la CLAVE de la copia offline ya guardada en el
    // navegador (sw.js la usa tal cual): no renombrarla aunque la ligera
    // nueva sea AAC 128 (26 dic 2026) o se huérfana lo ya descargado.
    return new URL("api/audio?id=" + encodeURIComponent(t.id) +
      "&v=" + encodeURIComponent(vOf(t)) + "&q=aac192",
      base || location.href).href;
  }
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  /* Cola pendiente persistente (26 dic 2026): si el guardado falla o la
     página se cierra a mitad, al volver a abrir/reconectar se reintenta
     solo, sin que Dejota tenga que volver a escuchar la canción. */
  var PENDING_KEY = "mood_offline_pending_v1";
  function loadPending() {
    try { return JSON.parse(localStorage.getItem(PENDING_KEY) || "[]"); }
    catch (e) { return []; }
  }
  function storePending(list) {
    try { localStorage.setItem(PENDING_KEY, JSON.stringify(list)); }
    catch (e) {}
  }
  function markPending(t, force) {
    var list = loadPending().filter(function (x) {
      return !(String(x.id) === String(t.id) && x.v === vOf(t));
    });
    list.push({ id: t.id, sizeBytes: t.sizeBytes, version: t.version,
                v: vOf(t), force: !!force });
    storePending(list);
  }
  function clearPending(t) {
    var v = t.v || vOf(t);
    storePending(loadPending().filter(function (x) {
      return !(String(x.id) === String(t.id) && x.v === v);
    }));
  }

  var scanPromise = null;
  function scan() {
    if (!scanPromise) scanPromise = scanNow();
    return scanPromise;
  }
  async function scanNow() {
    try {
      var cache = await caches.open(AUDIO_CACHE);
      var reqs = await cache.keys();
      for (var i = 0; i < reqs.length; i++) {
        var u = new URL(reqs[i].url);
        if (u.searchParams.get("id") && !u.searchParams.get("part"))
          saved.add(keyOf(u.searchParams.get("id"), u.searchParams.get("v")));
      }
    } catch (e) {}
    if (onSaved) onSaved();
  }

  function bufferedAhead() {
    if (!audioEl || !audioEl.buffered || !audioEl.buffered.length) return 0;
    try {
      return Math.max(0,
        audioEl.buffered.end(audioEl.buffered.length - 1) - audioEl.currentTime);
    } catch (e) { return 0; }
  }

  /* Fuentes permitidas para guardar: GitHub/CDN o el m4a del propio
     origen (GitHub Pages). Jamás /api/audio de Vercel. */
  function sourceCandidates(t, force) {
    var out = [], src = "";
    /* Reemplazo de versión (regla Dejota 26 dic 2026): la copia offline
       vieja se elimina y la nueva se baja apenas haya conexión. La
       fuente backend sirve la ligera exacta por tamaño/versión y
       redirige a Cloudflare/GitHub, cero bytes por Vercel. */
    if (force) out.push(canonicalUrl(t));
    try { src = window.__audioSrc ? window.__audioSrc(t) : ""; } catch (e) {}
    if (src && src.indexOf("/api/audio") === -1) out.push(src);
    var gh = "https://cdn.jsdelivr.net/gh/dejota2021/dejota-musica@main/audio/" +
      encodeURIComponent(t.id) + ".m4a?v=" + encodeURIComponent(vOf(t));
    var raw = "https://raw.githubusercontent.com/dejota2021/dejota-musica/main/audio/" +
      encodeURIComponent(t.id) + ".m4a?v=" + encodeURIComponent(vOf(t));
    /* Solo GitHub si el shim confirma que ESTA versión ya está espejada
       (src de GitHub/origen). Si src es el backend, la ligera de GitHub
       podría ser la versión anterior: no guardar todavía. */
    if (src && src.indexOf("/api/audio") === -1) {
      if (out.indexOf(gh) === -1) out.push(gh);
      if (out.indexOf(raw) === -1) out.push(raw);
    }
    return out;
  }

  async function fetchComplete(url) {
    var res = await fetch(url, { priority: "low", mode: "cors" });
    if (!res.ok || res.status !== 200) throw new Error("HTTP " + res.status);
    var type = res.headers.get("Content-Type") || "audio/mp4";
    if (type.indexOf("audio") !== 0 && type.indexOf("octet-stream") === -1)
      throw new Error("no-audio " + type);
    var total = Number(res.headers.get("Content-Length") || 0);
    var blob;
    if (res.body && res.body.getReader) {
      var reader = res.body.getReader(), parts = [];
      for (;;) {
        /* Pausa acotada (26 dic 2026): en iPhone readyState puede
           quedarse en 2 mientras suena; esperar sin límite dejaba la
           descarga colgada para siempre y nunca marcaba verde aunque
           la escuchara dos veces. Máx. ~2 s por tramo y sigue. */
        var espera = 0;
        while (audioEl && !audioEl.paused && audioEl.readyState < 3 &&
               !audioEl.ended && espera < 5) {
          await sleep(400); espera++;
        }
        var step = await reader.read();
        if (step.done) break;
        parts.push(step.value);
      }
      blob = new Blob(parts, { type: type });
    } else blob = await res.blob();
    if (!blob.size || (total && blob.size !== total))
      throw new Error("incompleta");
    return { blob: blob, type: type };
  }

  async function saveOne(t) {
    /* Espera acotada (26 dic 2026): Safari en iPhone rara vez acumula
       20 s de buffer; la espera infinita starvaba el guardado mientras
       Dejota seguía escuchando. Máx. 3 s y baja con prioridad baja. */
    var esperaInicial = 0;
    while (navigator.onLine && audioEl && !audioEl.paused &&
           audioEl.readyState >= 2 && bufferedAhead() < 20 &&
           !(audioEl.duration && audioEl.currentTime > audioEl.duration - 5) &&
           esperaInicial < 3) {
      await sleep(1000); esperaInicial++;
    }
    if (!navigator.onLine) throw new Error("offline");
    var candidates = sourceCandidates(t, t.force);
    if (!candidates.length) throw new Error("sin-espejo-github");
    var got = null, lastErr = null;
    for (var i = 0; i < candidates.length && !got; i++) {
      try { got = await fetchComplete(candidates[i]); }
      catch (e) { lastErr = e; }
    }
    if (!got) throw lastErr || new Error("sin-fuente");
    var cache = await caches.open(AUDIO_CACHE);
    await cache.put(canonicalUrl(t), new Response(got.blob, { headers: {
      "Content-Type": got.type,
      "Content-Length": String(got.blob.size) } }));
    saved.add(keyOf(t.id, vOf(t)));
    var reqs = await cache.keys();
    for (var j = 0; j < reqs.length; j++) {
      var u = new URL(reqs[j].url);
      if (String(u.searchParams.get("id")) === String(t.id) &&
          !u.searchParams.get("part") &&
          u.searchParams.get("v") !== vOf(t)) {
        await cache.delete(reqs[j]);
        saved.delete(keyOf(t.id, u.searchParams.get("v")));
      }
    }
    if (onSaved) onSaved();
  }

  async function pump() {
    if (saving) return;
    var t = queue.shift();
    if (!t) return;
    saving = true;
    try {
      await saveOne(t); delete retryAt[keyOf(t.id, vOf(t))];
      clearPending(t);
    } catch (e) {
      retryAt[keyOf(t.id, vOf(t))] = Date.now() + 60000;
      /* Reintento solo SIEMPRE (también guardado por escucha, no solo
         reemplazo forzado): si aún no estaba espejada o falló la red,
         se baja cuando se pueda, sin volver a escucharla. */
      setTimeout(function () {
        delete retryAt[keyOf(t.id, vOf(t))]; queueSave(t, t.force);
      }, 65000);
    }
    queued.delete(keyOf(t.id, vOf(t)));
    saving = false;
    pump();
  }

  function queueSave(t, force) {
    if (!t || t.id == null) return;
    queueStems(t);
    var k = keyOf(t.id, vOf(t));
    if (saved.has(k)) { clearPending(t); return; }
    markPending(t, force);
    if (!navigator.onLine || queued.has(k)) return;
    if (retryAt[k] && Date.now() < retryAt[k]) return;
    queued.add(k);
    queue.push({ id: t.id, sizeBytes: t.sizeBytes, version: t.version,
                 force: !!force });
    pump();
  }

  var lastTracks = [];
  window.addEventListener("online", function () {
    /* Apenas vuelve la conexión: reemplazar offline viejas. */
    if (lastTracks.length) prune(lastTracks);
  });


  /* Mix offline (28 dic 2026, Dejota: «también hacer offline el mix»):
     voz y pista bajan solas en la misma sincronización de la canción
     (escuchada 8 s, reemplazo de versión o ya guardada) desde GitHub
     Pages — cero audio por Vercel — y Mix las lee de esta copia sin
     conexión. Clave por id+versión exacta: stems de una versión
     anterior se purgan y nunca suenan bajo la nueva. */
  var stemsSavedSet = new Set(), stemsQueued = new Set();
  function stemKey(t, part) {
    return new URL("api/stem?id=" + encodeURIComponent(t.id) +
      "&v=" + encodeURIComponent(vOf(t)) + "&part=" + part,
      base || location.href).href;
  }
  function stemUrl(t, part) {
    return "https://dejota2021.github.io/dejota-musica/audio/stems/" +
      encodeURIComponent(t.id) + "-" + part + ".m4a?v=" +
      encodeURIComponent(vOf(t));
  }
  async function scanStems() {
    try {
      var cache = await caches.open(AUDIO_CACHE), reqs = await cache.keys();
      stemsSavedSet.clear();
      for (var i = 0; i < reqs.length; i++) {
        var u = new URL(reqs[i].url);
        if (u.searchParams.get("part"))
          stemsSavedSet.add(keyOf(u.searchParams.get("id"),
            u.searchParams.get("v")) + "|" + u.searchParams.get("part"));
      }
    } catch (e) {}
  }
  function stemsComplete(t) {
    var k = keyOf(t.id, vOf(t));
    return stemsSavedSet.has(k + "|voz") && stemsSavedSet.has(k + "|pista");
  }
  async function saveStem(t, part) {
    var got = await fetchComplete(stemUrl(t, part));
    var cache = await caches.open(AUDIO_CACHE);
    await cache.put(stemKey(t, part), new Response(got.blob, { headers: {
      "Content-Type": got.type,
      "Content-Length": String(got.blob.size) } }));
    stemsSavedSet.add(keyOf(t.id, vOf(t)) + "|" + part);
    return got.blob;
  }
  /* Lee un stem: copia guardada primero (modo avión); si no está y hay
     conexión, baja de GitHub, lo guarda y lo devuelve. 404 = aún sin
     separar (Mix muestra «aún sin separar»). */
  async function stemData(t, part) {
    try {
      var cache = await caches.open(AUDIO_CACHE);
      var hit = await cache.match(stemKey(t, part));
      if (hit) return hit.arrayBuffer();
    } catch (e) {}
    if (!navigator.onLine) throw new Error("offline");
    var blob = await saveStem(t, part);
    return blob.arrayBuffer();
  }
  var stemsBusy = false, stemsQueue = [];
  function queueStems(t) {
    if (!t || t.id == null || !t.hasStems) return;
    var k = keyOf(t.id, vOf(t));
    if (stemsComplete(t) || stemsQueued.has(k)) return;
    stemsQueued.add(k); stemsQueue.push(t); pumpStems();
  }
  async function pumpStems() {
    if (stemsBusy) return;
    var t = stemsQueue.shift();
    if (!t) return;
    stemsBusy = true;
    try {
      if (navigator.onLine) {
        if (!stemsSavedSet.has(keyOf(t.id, vOf(t)) + "|voz"))
          await saveStem(t, "voz");
        if (!stemsSavedSet.has(keyOf(t.id, vOf(t)) + "|pista"))
          await saveStem(t, "pista");
      }
    } catch (e) { /* reintenta en el próximo prune/online */ }
    stemsQueued.delete(keyOf(t.id, vOf(t)));
    stemsBusy = false;
    pumpStems();
  }
  /* Purga stems que ya no son la versión vigente o la canción salió. */
  async function pruneStems(tracks) {
    await scanStems();
    try {
      var vigente = {};
      (tracks || []).forEach(function (t) {
        if (t && t.id != null && t.hasStems) vigente[String(t.id)] = vOf(t);
      });
      var cache = await caches.open(AUDIO_CACHE), reqs = await cache.keys();
      for (var i = 0; i < reqs.length; i++) {
        var u = new URL(reqs[i].url);
        if (!u.searchParams.get("part")) continue;
        var id = String(u.searchParams.get("id"));
        if (!(id in vigente) || u.searchParams.get("v") !== vigente[id]) {
          await cache.delete(reqs[i]);
          stemsSavedSet.delete(keyOf(id, u.searchParams.get("v")) + "|" +
            u.searchParams.get("part"));
        }
      }
    } catch (e) {}
    /* Canción ya guardada offline + stems generados: bajan solos. */
    (tracks || []).forEach(function (t) {
      if (t && t.hasStems && saved.has(keyOf(t.id, vOf(t)))) queueStems(t);
    });
  }

  async function prune(tracks) {
    lastTracks = tracks || lastTracks;
    await scan();
    var reemplazar = [];
    try {
      var cache = await caches.open(AUDIO_CACHE), vigente = {}, byId = {};
      (tracks || []).forEach(function (t) {
        if (t && t.id != null) {
          vigente[String(t.id)] = vOf(t); byId[String(t.id)] = t;
        }
      });
      var reqs = await cache.keys();
      for (var i = 0; i < reqs.length; i++) {
        var u = new URL(reqs[i].url), id = String(u.searchParams.get("id"));
        if (id in vigente && !u.searchParams.get("part") &&
            u.searchParams.get("v") !== vigente[id]) {
          /* Versión nueva subida: la offline anterior se elimina ya,
             nunca suena la anterior (regla Dejota 26 dic 2026). */
          await cache.delete(reqs[i]);
          saved.delete(keyOf(id, u.searchParams.get("v")));
          if (reemplazar.indexOf(byId[id]) === -1)
            reemplazar.push(byId[id]);
        }
      }
    } catch (e) {}
    if (onSaved) onSaved();
    /* Y la nueva se guarda sola apenas haya conexión (si está sin
       conexión, el evento online vuelve a correr prune). */
    reemplazar.forEach(function (t) { queueSave(t, true); });
    /* Versión reemplazada (version>1) cuya vigente no está guardada:
       bajarla sola aunque la copia vieja ya se hubiera borrado en una
       sesión anterior (caso «UN MUNDO PA LOS 2» v3, 26 dic 2026: única
       sin verde tras escucharla dos veces). */
    (tracks || []).forEach(function (t) {
      if (t && t.id != null && (t.version || 1) > 1 &&
          !saved.has(keyOf(t.id, vOf(t))))
        queueSave(t, true);
    });
    /* Pendientes de sesiones anteriores: reintentar solos. */
    loadPending().forEach(function (x) {
      var t = (tracks || []).filter(function (y) {
        return String(y.id) === String(x.id) && vOf(y) === x.v;
      })[0];
      if (t) queueSave(t, x.force);
      else clearPending(x); /* ya no es la vigente: fuera de la cola */
    });
    pruneStems(tracks);
  }

  async function hashPin(scope, pin) {
    var buf = await crypto.subtle.digest("SHA-256",
      new TextEncoder().encode("mood2027-offline:" + scope + ":" + pin));
    return Array.from(new Uint8Array(buf))
      .map(function (b) { return b.toString(16).padStart(2, "0"); }).join("");
  }
  async function storeVerifier(scope, pin) {
    try { localStorage.setItem("mood_offline_pin_" + scope, await hashPin(scope, pin)); }
    catch (e) {}
  }
  async function checkVerifier(scope, pin) {
    try {
      var stored = localStorage.getItem("mood_offline_pin_" + scope);
      return !!stored && stored === await hashPin(scope, pin);
    } catch (e) { return false; }
  }

  function init(audio, currentFn, savedCb) {
    audioEl = audio; getCurrent = currentFn; onSaved = savedCb || null;
    scan();
    if (!audio) return;
    audio.addEventListener("timeupdate", function () {
      var t = getCurrent && getCurrent();
      if (!t || t.id == null) return;
      var k = keyOf(t.id, vOf(t));
      if (k !== listenedKey) {
        listenedKey = k; listenedSecs = 0; lastT = audio.currentTime; return;
      }
      var d = audio.currentTime - lastT;
      lastT = audio.currentTime;
      if (!audio.paused && d > 0 && d < 2) listenedSecs += d;
      if (listenedSecs >= 8) queueSave(t);
    });
  }

  /* Portadas offline automáticas (25 dic 2026, Dejota: «guardar en
     offline las imágenes de todos los álbumes que hay y los próximos
     que se crean»): cada vez que la biblioteca viva cambia, se bajan
     en segundo plano las portadas de TODOS los álbumes con foto —
     incluidos los futuros apenas aparecen — a la misma caché que
     sirve sw.js en modo avión. Imagen liviana, prioridad baja. */
  var COVER_CACHE = "mood-data-v6"; // misma caché DATA de sw.js
  var coversSeen = new Set(), coversBusy = false;
  function coverUrls() {
    var urls = [], D = window.__DATA || {};
    ((D.library && D.library.albums) || []).forEach(function (a) {
      if (a && a.id != null && a.coverKey && window.__coverSrc)
        urls.push(window.__coverSrc(a.id));
    });
    Object.keys(D.albums || {}).forEach(function (k) {
      var al = D.albums[k];
      if (al && al.coverAlbumId != null && al.coverKey && window.__coverSrc)
        urls.push(window.__coverSrc(al.coverAlbumId));
    });
    return urls.filter(function (u, i) { return u && urls.indexOf(u) === i; });
  }
  async function cacheCovers() {
    if (coversBusy || !navigator.onLine || !window.caches) return;
    var urls = coverUrls().filter(function (u) { return !coversSeen.has(u); });
    if (!urls.length) return;
    coversBusy = true;
    try {
      var cache = await caches.open(COVER_CACHE);
      for (var i = 0; i < urls.length; i++) {
        var u = urls[i];
        try {
          if (await cache.match(u)) { coversSeen.add(u); continue; }
          var res = await fetch(u, { priority: "low", mode: "cors" });
          if (res.ok) { await cache.put(u, res.clone()); coversSeen.add(u); }
        } catch (e) {}
      }
      /* Limpia versiones viejas de portada que ya no son la vigente. */
      var vigentes = coverUrls(), reqs = await cache.keys();
      for (var j = 0; j < reqs.length; j++) {
        if (/\/api\/cover/.test(new URL(reqs[j].url).pathname) &&
            vigentes.indexOf(reqs[j].url) === -1)
          await cache.delete(reqs[j]);
      }
    } catch (e) {}
    coversBusy = false;
  }
  document.addEventListener("musica-data", function () {
    setTimeout(cacheCovers, 800);
  });
  setTimeout(cacheCovers, 1500);

  window.OfflineMusic = {
    init: init, queueSave: queueSave, prune: prune, cacheCovers: cacheCovers,
    stemData: stemData, queueStems: queueStems,
    stemsSaved: function (t) { return !!t && stemsComplete(t); },
    storeVerifier: storeVerifier, checkVerifier: checkVerifier,
    canonicalUrl: canonicalUrl,
    isSaved: function (t) { return !!t && saved.has(keyOf(t.id, vOf(t))); },
    savedCount: function () { return saved.size; }
  };
})();
