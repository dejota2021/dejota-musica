/* Entrar con Face ID (iPhone/iPad) / Touch ID (Mac) / huella (28 dic 2026,
   Dejota: «Música web se puede añadir entrar con reconocimiento facial?
   Y si no soy yo pide clave. Agrégalo en gh. También huella de Mac
   Touch ID»).
   Passkey del propio equipo (WebAuthn, autenticador de plataforma):
   la cara/huella nunca sale del teléfono o del Mac y la web no guarda
   ninguna foto. Primera vez: entra con su PIN y activa; el PIN queda
   cifrado en este equipo con una llave que solo el passkey puede
   derivar (extensión PRF). Después, un toque + cara/huella descifra
   el PIN y entra por la misma puerta de siempre. Si no lo reconoce
   o cancela, la puerta PIN queda intacta: pide clave.
   Solo en la principal/interna (index, espacio, 404, tempo-prueba);
   los enlaces de álbum que se comparten siguen nombre+PIN.
   La credencial vive atada al dominio: en dejota2021.github.io se
   activa una vez por equipo; si un día pasa a play.dejota.art (V),
   ahí se activa otra vez en ese equipo. */
(function () {
  "use strict";
  var KEY = "faceidPinV1", DISMISS = "faceidDismissedAt";
  var enc = new TextEncoder(), dec = new TextDecoder();
  var lastPin = "", bioAttempt = false;

  function b64(buf) {
    var s = "", u = new Uint8Array(buf);
    for (var i = 0; i < u.length; i++) s += String.fromCharCode(u[i]);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64(s) {
    s = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (s.length % 4) s += "=";
    var bin = atob(s), u = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function record() {
    try { return JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { return null; }
  }
  function label() {
    var ua = navigator.userAgent;
    if (/iPhone|iPad/.test(ua)) return "Face ID";
    if (/Macintosh/.test(ua)) return "Touch ID";
    if (/Android/.test(ua)) return "huella";
    return "Face ID / Touch ID";
  }
  function icon() {
    if (/iPhone|iPad/.test(navigator.userAgent))
      return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><path d="M9 10h.01M15 10h.01M12 10v3.2M9.2 16.2c.8.7 1.8 1 2.8 1s2-.3 2.8-1"/></svg>';
    return '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M12 11a3 3 0 0 1 3 3c0 2-.3 3.8-.8 5.5M9.2 13.2c.1 2.4-.2 4.6-.9 6.6M12 8a6 6 0 0 1 6 6c0 1.7-.1 3.3-.4 4.9M6.3 10.6A6 6 0 0 1 12 8M5.4 15.5c.2-1 .3-2 .3-3.1M12 5a9 9 0 0 1 9 9c0 .8 0 1.6-.1 2.4M3.6 9.5A9 9 0 0 1 12 5"/></svg>';
  }
  function supported() {
    return !!(window.PublicKeyCredential && navigator.credentials &&
      crypto.subtle && window.isSecureContext);
  }
  function platformOk() {
    if (!supported()) return Promise.resolve(false);
    if (!PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable)
      return Promise.resolve(true);
    return PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()
      .catch(function () { return false; });
  }
  function prfOf(cred) {
    try {
      var r = cred.getClientExtensionResults();
      return r && r.prf && r.prf.results && r.prf.results.first
        ? r.prf.results.first : null;
    } catch (e) { return null; }
  }
  function keyFromPrf(prf) {
    return crypto.subtle.importKey("raw", prf, "HKDF", false, ["deriveKey"])
      .then(function (k) {
        return crypto.subtle.deriveKey(
          { name: "HKDF", hash: "SHA-256", salt: new Uint8Array(0),
            info: enc.encode("dejota-faceid-pin") },
          k, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      });
  }
  function encryptPin(key, pin) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    return crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, enc.encode(pin))
      .then(function (ct) { return { iv: b64(iv), ct: b64(ct) }; });
  }
  function decryptPin(key, rec) {
    return crypto.subtle.decrypt(
      { name: "AES-GCM", iv: new Uint8Array(unb64(rec.iv)) }, key, unb64(rec.ct))
      .then(function (pt) { return dec.decode(pt); });
  }

  function styles() {
    var s = document.createElement("style");
    s.textContent =
      ".faceBtn{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:52px;border-radius:999px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.18);color:var(--text);font:inherit;font-weight:700;font-size:15px;cursor:pointer}" +
      ".faceBtn:active{background:rgba(255,255,255,.13)}" +
      ".faceBtn svg{color:#ffe4ba}" +
      ".faceQuit{align-self:center;background:none;border:0;color:var(--dim);font:inherit;font-size:12px;min-height:32px;cursor:pointer;text-decoration:underline;text-underline-offset:3px}" +
      ".faceSheet{position:fixed;left:12px;right:12px;bottom:calc(12px + env(safe-area-inset-bottom));z-index:90;max-width:420px;margin:0 auto;display:flex;flex-direction:column;gap:12px;padding:20px;border-radius:22px;background:var(--surface-2,#1f1c1a);border:1px solid rgba(255,255,255,.14);box-shadow:0 24px 60px rgba(0,0,0,.6)}" +
      ".faceSheet h2{font-size:17px;font-weight:800;display:flex;align-items:center;gap:10px}" +
      ".faceSheet h2 svg{color:#ffe4ba}" +
      ".faceSheet .row{display:flex;gap:10px}" +
      ".faceSheet .ok{flex:1;min-height:50px;border:0;border-radius:999px;background:var(--accent,#e10600);color:#fff;font:inherit;font-weight:800;cursor:pointer}" +
      ".faceSheet .no{flex:1;min-height:50px;border-radius:999px;background:transparent;border:1px solid rgba(255,255,255,.18);color:var(--text);font:inherit;font-weight:700;cursor:pointer}";
    document.head.appendChild(s);
  }

  function gateErr(msg) {
    var e = document.querySelector("#gateErr");
    if (e) e.textContent = msg;
  }

  /* Desbloqueo: cara/huella -> PIN descifrado -> misma puerta de siempre.
     Si no es él, WebAuthn no entrega nada y el PIN sigue ahí. */
  function unlock(btn) {
    var rec = record();
    if (!rec) return;
    btn.disabled = true;
    var opts = {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: "public-key", id: unb64(rec.credId) }],
      userVerification: "required",
      timeout: 60000
    };
    if (rec.mode === "prf") opts.extensions = { prf: { eval: { first: unb64(rec.salt) } } };
    navigator.credentials.get({ publicKey: opts }).then(function (cred) {
      var prf = prfOf(cred);
      var keyP = rec.mode === "prf"
        ? (prf ? keyFromPrf(prf) : Promise.reject(new Error("prf")))
        : crypto.subtle.importKey("raw", unb64(rec.localKey),
            { name: "AES-GCM" }, false, ["decrypt"]);
      return keyP.then(function (key) { return decryptPin(key, rec); });
    }).then(function (pin) {
      var input = document.querySelector("#codeInput");
      var form = document.querySelector("#gateForm");
      if (!input || !form) throw new Error("gate");
      bioAttempt = true;
      input.value = pin;
      document.querySelectorAll(".pinDot").forEach(function (d) {
        d.classList.add("filled");
      });
      gateErr("");
      form.requestSubmit();
      /* Si el PIN guardado ya no es el vigente, se borra el registro
         para que al entrar con el PIN nuevo se ofrezca activar otra vez. */
      var tries = 0;
      var iv = setInterval(function () {
        tries++;
        var gate = document.querySelector("#gate");
        if (!gate || gate.hidden) { clearInterval(iv); return; }
        var err = document.querySelector("#gateErr");
        if (err && err.textContent) {
          clearInterval(iv);
          try { localStorage.removeItem(KEY); } catch (e) {}
          var b = document.querySelector(".faceBtn");
          if (b) b.remove();
          var q = document.querySelector(".faceQuit");
          if (q) q.remove();
          gateErr("Entra con tu PIN y activa " + label() + " de nuevo");
        } else if (tries > 40) clearInterval(iv);
      }, 250);
    }).catch(function () {
      gateErr("No se reconoció. Entra con tu PIN");
    }).then(function () { btn.disabled = false; });
  }

  function paintGateButton() {
    if (!record() || document.querySelector(".faceBtn")) return;
    var form = document.querySelector("#gateForm");
    if (!form) return;
    platformOk().then(function (ok) {
      if (!ok || document.querySelector(".faceBtn")) return;
      var btn = document.createElement("button");
      btn.type = "button";
      btn.className = "faceBtn";
      btn.innerHTML = icon() + "<span>Entrar con " + label() + "</span>";
      btn.setAttribute("aria-label", "Entrar con " + label());
      btn.addEventListener("click", function () { unlock(btn); });
      var quit = document.createElement("button");
      quit.type = "button";
      quit.className = "faceQuit";
      quit.textContent = "Quitar " + label() + " de este equipo";
      quit.addEventListener("click", function () {
        try { localStorage.removeItem(KEY); } catch (e) {}
        btn.remove(); quit.remove();
      });
      form.appendChild(btn);
      form.appendChild(quit);
    });
  }

  /* Activación: solo después de entrar con el PIN correcto. */
  function activate(pin, sheet) {
    var salt = crypto.getRandomValues(new Uint8Array(32));
    navigator.credentials.create({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        rp: { name: "MUSICA" },
        user: {
          id: crypto.getRandomValues(new Uint8Array(16)),
          name: "dejota", displayName: "Dejota"
        },
        pubKeyCredParams: [
          { type: "public-key", alg: -7 },
          { type: "public-key", alg: -257 }
        ],
        authenticatorSelection: {
          authenticatorAttachment: "platform",
          residentKey: "preferred",
          userVerification: "required"
        },
        attestation: "none",
        timeout: 60000,
        extensions: { prf: { eval: { first: salt } } }
      }
    }).then(function (cred) {
      var credId = b64(cred.rawId);
      var prf = prfOf(cred);
      var getPrf = prf ? Promise.resolve(prf)
        : navigator.credentials.get({
            publicKey: {
              challenge: crypto.getRandomValues(new Uint8Array(32)),
              allowCredentials: [{ type: "public-key", id: cred.rawId }],
              userVerification: "required",
              timeout: 60000,
              extensions: { prf: { eval: { first: salt } } }
            }
          }).then(prfOf).catch(function () { return null; });
      return getPrf.then(function (prf2) {
        if (prf2) {
          return keyFromPrf(prf2).then(function (key) {
            return encryptPin(key, pin);
          }).then(function (sealed) {
            localStorage.setItem(KEY, JSON.stringify({
              mode: "prf", credId: credId, salt: b64(salt),
              iv: sealed.iv, ct: sealed.ct
            }));
          });
        }
        /* Sin PRF en este equipo: el PIN queda cifrado con una llave
           local y solo se descifra tras la cara/huella en la puerta. */
        var localKey = crypto.getRandomValues(new Uint8Array(32));
        return crypto.subtle.importKey("raw", localKey,
            { name: "AES-GCM" }, false, ["encrypt"])
          .then(function (key) { return encryptPin(key, pin); })
          .then(function (sealed) {
            localStorage.setItem(KEY, JSON.stringify({
              mode: "local", credId: credId, localKey: b64(localKey),
              iv: sealed.iv, ct: sealed.ct
            }));
          });
      });
    }).then(function () {
      sheet.remove();
      if (window.toast) toast(label() + " activado");
    }).catch(function () {
      sheet.remove();
      if (window.toast) toast("No se activó " + label());
    });
  }

  function offerActivation() {
    if (record() || bioAttempt || !/^\d{4}$/.test(lastPin)) return;
    if (document.querySelector(".faceSheet")) return;
    try {
      var dismissed = Number(localStorage.getItem(DISMISS) || 0);
      if (dismissed && Date.now() - dismissed < 3 * 24 * 3600 * 1000) return;
    } catch (e) {}
    platformOk().then(function (ok) {
      if (!ok || record() || document.querySelector(".faceSheet")) return;
      var sheet = document.createElement("div");
      sheet.className = "faceSheet";
      sheet.innerHTML =
        "<h2>" + icon() + "Entrar con " + label() + "</h2>" +
        '<div class="row"><button type="button" class="ok">Activar</button>' +
        '<button type="button" class="no">Ahora no</button></div>';
      sheet.querySelector(".ok").addEventListener("click", function () {
        activate(lastPin, sheet);
      });
      sheet.querySelector(".no").addEventListener("click", function () {
        try { localStorage.setItem(DISMISS, String(Date.now())); } catch (e) {}
        sheet.remove();
      });
      document.body.appendChild(sheet);
    });
  }

  function init() {
    if (!supported()) return;
    styles();
    paintGateButton();
    var form = document.querySelector("#gateForm");
    if (form) form.addEventListener("submit", function () {
      var input = document.querySelector("#codeInput");
      if (input && !bioAttempt) lastPin = input.value.trim();
    }, true);
    var gate = document.querySelector("#gate");
    if (gate && window.MutationObserver) {
      new MutationObserver(function () {
        if (gate.hidden) offerActivation();
      }).observe(gate, { attributes: true, attributeFilter: ["hidden"] });
    }
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();
})();
