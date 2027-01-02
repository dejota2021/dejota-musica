#!/usr/bin/env python3
"""Integra tempo (BPM) + Mix voz/pista SOLO en el play principal/interna.

Corrección de Dejota, 27 dic 2026: «No pero no era en mood. Era el
play nada más, mood déjalo como estaba». Tempo+Mix NO van en las
páginas de álbum (2027mood, sony, catalogo, 3m3, sony-camps): esas
quedan como estaban antes de la integración 6f7648f (respaldo tag
`27dic`). Este script ya no las toca; integrate_album queda solo
como referencia histórica, sin llamarse.

Pedido original, 27 dic 2026: «Intégralo en la repo dejando una
parte como respaldo "27dic" y actualicemos para mirar el
funcionamiento. Si todo ok pasamos a vercel».

Respaldo previo (antes de integrar): tag `27dic` y rama
`respaldo-27dic` en el commit anterior a esta integración.

Páginas integradas (solo el play principal/interna):
- Interna (PIN, biblioteca completa): index.html, espacio.html,
  espacio/index.html, 404.html.
- Álbum (2027mood/, sony/, catalogo/, 3m3/, sony-camps): SIN
  tempo+Mix, como estaban antes (corrección 27 dic 2026).
- tempo-prueba.html queda como copia de la interna integrada.

Reglas que no cambian (27 dic 2026):
- Tempo 40-180 BPM sin cambiar el tono, SOLO en la canción
  original normal. Cada canción arranca en su BPM original
  (analizado automático en el espacio, llega en la biblioteca;
  mapa de respaldo por id+tamaño mientras sincroniza).
- Mix voz/pista bloqueado a tiempo original 1.00x, sin rueda de
  tempo. Stems en UN solo AudioContext: buffers programados con
  el mismo instante y el mismo offset (un solo reloj, deriva 0).
- Pestaña/botón «Bpm» al lado de Mix (27 dic 2026, Dejota): el
  tempo vive ahí; la página del reproductor ya no lleva bloque de
  tempo y en la letra tocar la foto del álbum lleva directo a los
  controles Reproductor/Mix/Bpm. Sin visualizador de cola.
- En la letra, solo versión Gh (28 dic 2026, Dejota): sin texto ni
  barra de tempo ni «130 → 130 BPM»; en su lugar, botones Mix y
  Bpm centrados. El tempo se cambia solo en el panel Bpm.
- Separación 100% manual, canción por canción, desde el espacio
  MUSICA; aquí nunca se separa nada solo.
- Stems y audio SIEMPRE desde GitHub Pages / R2, nunca Vercel
  (.vercelignore excluye audio/). Publicación de esta integración:
  GitHub Pages para probar; Vercel solo cuando Dejota diga ok.

Idempotente: los bloques van entre marcadores tempo-mix:* y una
segunda corrida los reemplaza en el sitio sin duplicar.

Uso: python3 tools/integrar-tempo-mix.py
"""
import re
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent

CSS_COMMON = r"""
/* tempo-mix:css:inicio */
/* Tempo sin cambio de pitch + Mix (integrado en toda la web, 27 dic 2026) */
.wrap{padding-bottom:228px}
.tempoRow{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:4px 10px 2px}
.tempoBig{font-size:20px;font-weight:800;font-variant-numeric:tabular-nums}
.tempoBig.on{color:var(--accent)}
.tempoCard input[type=range]{width:100%}
.tempoCard input[type=range]::-webkit-slider-thumb{width:18px;height:18px}
.tempoCard input[type=range]::-moz-range-thumb{width:18px;height:18px}
.tempoScale{display:flex;justify-content:space-between;font-size:11px;color:var(--dim);font-variant-numeric:tabular-nums;margin-top:4px}
.tempoChips{display:flex;flex-wrap:wrap;gap:6px}
.tempoChips .tempoChip{min-height:36px;padding:6px 14px;font-size:13px}
.lyCoverBtn{flex:none;padding:0;border:0;background:none;cursor:pointer;border-radius:12px;font-family:inherit}
.lyCoverBtn img,.lyCoverBtn .ph{display:block}
.tempoChip{flex:none;min-height:28px;padding:2px 8px;border:1px solid var(--border);border-radius:999px;font-size:11px;font-weight:700;color:var(--dim);font-variant-numeric:tabular-nums;background:none;font-family:inherit;cursor:pointer}
.tempoChip.on{background:var(--accent);border-color:var(--accent);color:#fff}
.mixBtn{flex:none;min-height:28px;padding:2px 12px;border:1px solid var(--accent);border-radius:999px;font-size:12px;font-weight:800;color:var(--accent);background:none;font-family:inherit;cursor:pointer}
.lyTempoRow{display:flex;align-items:center;justify-content:center;gap:8px;padding:6px 2px 0}
.mixPanel{position:fixed;inset:0;z-index:46;background:var(--bg);overflow-y:auto}
.mixCol{max-width:560px;margin:0 auto;padding:calc(14px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom))}
.mixTop{display:flex;align-items:center;gap:10px}
.mixTop .down{width:40px;height:40px;min-height:40px;border-radius:50%;background:var(--surface-2);color:var(--text);display:grid;place-items:center;flex:none;border:0;cursor:pointer}
.mixTop .down svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mixTitle{font-size:15px;font-weight:800}
.mixSub{font-size:12px;color:var(--dim)}
.mixHead{display:flex;align-items:center;gap:12px;margin-top:18px}
.mixHead img,.mixHead .ph{width:52px;height:52px;border-radius:12px;object-fit:cover;flex:none;display:grid;place-items:center;font-size:20px;background:var(--surface-2);color:var(--text)}
.mixCard{margin-top:18px;border:1px solid var(--border);background:var(--surface);border-radius:18px;padding:18px 16px;display:flex;flex-direction:column;gap:18px}
.mixSlider{display:flex;align-items:center;gap:12px}
.mixSlider .lab{width:48px;flex:none;font-size:15px;font-weight:800}
.mixSlider input[type=range]{min-width:0}
.mixSlider input[type=range]::-webkit-slider-thumb{width:18px;height:18px}
.mixSlider input[type=range]::-moz-range-thumb{width:18px;height:18px}
.mixSlider .val{width:48px;flex:none;text-align:right;font-size:14px;font-weight:700;color:var(--dim);font-variant-numeric:tabular-nums}
.mixPresets{display:flex;flex-wrap:wrap;gap:6px}
.mixPresets button{min-height:32px;padding:4px 14px;border:1px solid var(--border);border-radius:999px;font-size:13px;font-weight:700;color:var(--dim);background:none;font-family:inherit;cursor:pointer}
.mixPresets button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.mixProg{display:flex;align-items:center;gap:8px;margin-top:22px;font-size:12px;color:var(--dim);font-variant-numeric:tabular-nums}
.mixPlay{display:grid;place-items:center;margin-top:14px}
.mixPlay button{width:64px;height:64px;min-height:64px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center;border:0;cursor:pointer}
.mixPlay svg{width:30px;height:30px;fill:currentColor}
.mixEmpty{margin-top:22px;border:1px solid var(--border);background:var(--surface);border-radius:18px;padding:26px 20px;text-align:center}
.mixEmpty p{color:var(--dim);font-size:14px;margin-top:6px}
/* tempo-mix:css:fin */
"""

CSS_ALBUM_EXTRA = r"""
/* Álbum: la fila de tempo va como segunda fila del reproductor y
   sigue visible en modo letra, sobre la letra, en su propia píldora. */
.player{flex-wrap:wrap}
.player .tempoRow{order:5;flex:1 1 100%;padding:8px 2px 0}
body.lyrics-lock .player{flex-wrap:wrap;row-gap:10px}
body.lyrics-lock .tempoRow{flex:1 1 100%;max-width:560px;margin:0 auto;background:rgba(18,17,16,.92);border:1px solid rgba(255,255,255,.07);border-radius:14px;padding:8px 10px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
body.lyrics-lock .lyricsPanel{padding-bottom:calc(190px + env(safe-area-inset-bottom))}
"""

ADAPTER_INTERNAL = r"""
/* Adaptador tempo+Mix -> página interna (biblioteca completa). */
function tmTrack(){try{return trackById(currentId)||null}catch(e){return null}}
function tmCover(t){try{const a=albumById(t.albumId);return a&&a.coverKey?coverUrl(a):""}catch(e){return ""}}
function tmArtist(t){try{const a=albumById(t.albumId);return t.artist||(a&&a.artist)||""}catch(e){return t.artist||""}}
function tmPaintRange(el){try{paintRange(el)}catch(e){}}
"""

ADAPTER_ALBUM = r"""
/* Adaptador tempo+Mix -> página de álbum (TRACKS + idx). */
function tmTrack(){try{return idx>=0?TRACKS[idx]||null:null}catch(e){return null}}
function tmCover(t){try{return (ALBUM&&ALBUM.cover)||""}catch(e){return ""}}
function tmArtist(t){try{return t.artist||(ALBUM&&ALBUM.artist)||""}catch(e){return t.artist||""}}
function tmPaintRange(el){if(el)el.style.setProperty("--p",(el.value/10)+"%")}
"""

JS_CORE = r"""
/* ---------- Tempo en BPM sin cambio de pitch (27 dic 2026) ----------
   Dejota: "que el tempo funcione con bpm y no con 1.00x... tempo de
   40 a 180 no pasan" y "al cambiar tempo sepamos en que tempo nuevo
   esta". El BPM original se analiza AUTOMATICO con todas en el
   espacio y llega en la biblioteca (t.bpm); el mapa de respaldo
   (id+tamano, analizado el 27 dic 2026) cubre mientras sincroniza.
   Velocidad = BPM nuevo / BPM original, rango duro 40-180, pitch
   intacto con preservesPitch. Cada cancion arranca en su BPM
   original. La posicion real manda: letra y progreso siguen solos.
   Integrado en toda la web el 27 dic 2026 (antes solo tempo-prueba). */
const q$=s=>document.querySelector(s);
const BPM_MIN=40,BPM_MAX=180;
const BPM_FALLBACK={"10-6370560":103,"12-6370560":97,"13-6370560":104,"14-6370560":119,"15-6370560":100,"16-7040640":120,"17-4800000":136,"18-5637120":109,"19-5297280":116,"20-4481280":88,"21-5290560":98,"24-5680320":120,"26-6857280":98,"27-4464960":92,"28-4693440":90,"30-8079360":100,"32-5853381":107,"33-6328320":130,"34-4800000":92,"36-7079965":107,"38-6268800":85,"41-3498388":112,"42-2304009":100,"43-2690183":154,"44-1455846":110,"45-2802942":90};
function clampBpm(v){v=Math.round(Number(v));return isFinite(v)?Math.min(BPM_MAX,Math.max(BPM_MIN,v)):BPM_MIN}
function originalBpm(t){
  if(!t)return null;
  if(t.bpm!=null&&isFinite(t.bpm)&&t.bpm>=BPM_MIN&&t.bpm<=BPM_MAX)return clampBpm(t.bpm);
  const fb=BPM_FALLBACK[t.id+"-"+t.sizeBytes];
  if(fb)return clampBpm(fb);
  const cached=bpmCache()[t.id+"-"+t.sizeBytes];
  return cached?clampBpm(cached):null;
}
/* BPM que aun no llega del espacio (28 dic 2026: «NOS VEMOS REFF
   NAOBTZ 1.0» quedaba en «Analizando BPM» pa siempre porque la web
   solo esperaba t.bpm y no analizaba nada): se analiza en el equipo
   una sola vez —envolvente de energia + autocorrelacion 40-180,
   validado contra el catalogo conocido (+-1 BPM)— y queda en cache
   local por id+tamano. Si falla, el PIN/tempo no se rompe: reintenta
   al minuto y el resto sigue igual. */
const BPM_CACHE_KEY="bpmCacheV1";
function bpmCache(){try{return JSON.parse(localStorage.getItem(BPM_CACHE_KEY)||"{}")}catch(e){return{}}}
const bpmAnalyzing={};
function analyzeBpmClient(t){
  if(!t||originalBpm(t)!=null)return;
  const key=t.id+"-"+t.sizeBytes,now=Date.now();
  if(bpmAnalyzing[key]&&now-bpmAnalyzing[key]<60000)return;
  bpmAnalyzing[key]=now;
  const url=window.__audioSrc?window.__audioSrc(t):null;
  if(!url)return;
  fetch(url,{priority:"low"}).then(r=>{if(!r.ok)throw new Error(r.status);return r.arrayBuffer()})
  .then(buf=>{
    const AC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
    const ctx=AC?new AC(1,22050*100,22050):new (window.AudioContext||window.webkitAudioContext)();
    return ctx.decodeAudioData(buf);
  }).then(ab=>{
    const sr=ab.sampleRate,ch=ab.getChannelData(0);
    const y=ch.subarray(Math.min(ch.length,sr*5),Math.min(ch.length,sr*95));
    const hop=512,n=Math.floor(y.length/hop);
    if(n<200)throw new Error("corto");
    const env=new Float64Array(n);
    for(let i=0;i<n;i++){let s=0;for(let j=0;j<hop;j++){const v=y[i*hop+j];s+=v*v}env[i]=Math.sqrt(s/hop)}
    const onset=new Float64Array(n-1);let mean=0;
    for(let i=0;i<n-1;i++){onset[i]=Math.max(0,Math.log(env[i+1]+1e-4)-Math.log(env[i]+1e-4));mean+=onset[i]}
    mean/=(n-1);for(let i=0;i<n-1;i++)onset[i]-=mean;
    const fps=sr/hop,cache={};
    const rawAt=b=>{const lag=60/b*fps,lo=Math.floor(lag),fr=lag-lo;
      const at=L=>{let s=0;for(let i=0;i+L<onset.length;i++)s+=onset[i]*onset[i+L];return s};
      if(cache[lo]==null)cache[lo]=at(lo);
      if(cache[lo+1]==null)cache[lo+1]=at(lo+1);
      return cache[lo]*(1-fr)+cache[lo+1]*fr};
    let best=null;
    for(let b=BPM_MIN;b<=BPM_MAX;b++){
      const v=rawAt(b),prior=Math.exp(-0.5*Math.pow(Math.log2(b/105)/0.9,2));
      const score=v*prior;
      if(!best||score>best.score)best={b:b,v:v,score:score};
    }
    /* Medio tiempo tipico del genero: si el doble tambien pulsa, es el doble. */
    const bpm=clampBpm(best.b<75&&rawAt(best.b*2)>=0.35*best.v?best.b*2:best.b);
    const c=bpmCache();c[key]=bpm;
    try{localStorage.setItem(BPM_CACHE_KEY,JSON.stringify(c))}catch(e){}
    delete bpmAnalyzing[key];
    const s=syncTempoTrack();
    if(s.track&&String(s.track.id)===String(t.id)){tempoBpm=bpm;applyTempo();paintTempo()}
  }).catch(()=>{/* queda «Analizando» y reintenta al minuto */});
}

let tempoBpm=null,tempoTrackId=null;
function syncTempoTrack(){
  const t=tmTrack();
  const orig=originalBpm(t);
  const id=t?t.id:null;
  if(String(tempoTrackId)!==String(id)){
    tempoTrackId=id;
    tempoBpm=orig; /* cada cancion arranca en su BPM original */
  }else if(tempoBpm==null&&orig!=null){
    tempoBpm=orig;
  }
  return{track:t,original:orig,target:tempoBpm};
}
function tempoRate(){
  const s=syncTempoTrack();
  return s.original&&s.target?s.target/s.original:1;
}
function applyTempoTo(el){
  if(!el)return;
  try{el.preservesPitch=true}catch(e){}
  try{el.webkitPreservesPitch=true}catch(e){}
  try{el.mozPreservesPitch=true}catch(e){}
  const rate=tempoRate();
  el.defaultPlaybackRate=rate;
  if(el.playbackRate!==rate)el.playbackRate=rate;
}
function applyTempo(){applyTempoTo(audio);
  /* El tempo (BPM) SOLO aplica a la cancion original normal. Los
     stems de Mix estan bloqueados a tiempo original 1.00x y suenan
     desde buffers en un solo AudioContext: applyTempo ni los toca
     (Dejota, 27 dic 2026). */}
function paintTempo(){
  const s=syncTempoTrack();
  if(s.original==null&&s.track)analyzeBpmClient(s.track);
  const target=s.target==null?BPM_MIN:s.target;
  const pct=(target-BPM_MIN)/(BPM_MAX-BPM_MIN)*100;
  const el=q$("#tempoRange");
  if(el){
    el.disabled=s.original==null;
    if(document.activeElement!==el)el.value=target;
    el.style.background=`linear-gradient(90deg,var(--accent) ${pct}%,var(--border) ${pct}%)`;
  }
  document.querySelectorAll(".tempoChip").forEach(el=>{
    const bpm=s.original==null?null:clampBpm(s.original+Number(el.dataset.delta||0));
    el.classList.toggle("on",bpm!=null&&s.target===bpm);
  });
  document.querySelectorAll(".tempoBig").forEach(el=>{
    el.textContent=s.original!=null&&s.target!=null
      ?"Original "+s.original+" \u2192 Ahora "+s.target+" BPM":"Analizando BPM\u2026";
    el.classList.toggle("on",s.target!=null&&s.target!==s.original);
  });
  document.querySelectorAll(".tempoScaleOrig").forEach(el=>{
    el.textContent=s.original!=null?"original "+s.original+" BPM":"";
  });
  const tpb=q$("#tempoPlayBtn");
  if(tpb)tpb.innerHTML=`<svg viewBox="0 0 24 24">${audio.paused?'<path d="M8 5v14l11-7z"/>':'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>'}</svg>`;
}
window.setTempoBpm=v=>{
  const s=syncTempoTrack();
  if(s.original==null)return;
  tempoBpm=clampBpm(v);
  applyTempo();paintTempo();
};
window.tempoDelta=d=>{
  const s=syncTempoTrack();
  if(s.original==null)return;
  setTempoBpm(s.original+Number(d||0));
};
window.tempoOriginal=()=>{const s=syncTempoTrack();if(s.original!=null)setTempoBpm(s.original)};
audio.addEventListener("loadedmetadata",()=>{applyTempo();paintTempo()});

/* Panel Bpm (27 dic 2026, Dejota: «al lado de pestaña mix agregar
   tempo y colocar ahi el tempo, eliminar de esta pagina», «la
   pestaña se llamara Bpm»): el tempo vive en Bpm, al lado de Mix;
   la pagina del reproductor queda sin bloque de tempo. */
let tempoPanelTimer=null;
function paintTempoProgress(){
  const bar=q$("#tempoSeek"),cur=q$("#tempoCur"),dur=q$("#tempoDur");
  const d=audio.duration||0;
  if(bar&&document.activeElement!==bar){bar.value=d?Math.round(audio.currentTime/d*1000):0;tmPaintRange(bar)}
  if(cur)cur.textContent=fmt(audio.currentTime);
  if(dur)dur.textContent=fmt(d);
}
function renderTempoPanel(){
  const t=tmTrack(),p=q$("#tempoPanel");
  if(!p)return;
  const cover=t?tmCover(t):"";
  p.innerHTML=`<div class="mixCol">
   <div class="mixTop">
    <button class="down" onclick="closeTempo()" aria-label="Cerrar Bpm"><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg></button>
    <div><div class="mixTitle">Bpm</div></div>
   </div>
   ${t?`<div class="mixHead">
    ${cover?`<img src="${cover}" alt="" decoding="async" onerror="this.outerHTML='<div class=ph>♪</div>'">`:`<div class="ph">${esc((t.title||"?")[0])}</div>`}
    <div style="min-width:0"><div style="font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}${vbadge(t)}</div>
    <div class="mixSub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(tmArtist(t))}</div></div>
   </div>
   <div class="mixCard tempoCard">
    <div class="tempoBig" aria-live="polite">BPM</div>
    <div>
     <input type="range" id="tempoRange" min="40" max="180" step="1" value="40" oninput="setTempoBpm(this.value)" aria-label="Tempo en BPM sin cambiar el tono (pitch)">
     <div class="tempoScale"><span>40 BPM</span><span class="tempoScaleOrig"></span><span>180 BPM</span></div>
    </div>
    <div class="tempoChips">
     <button class="tempoChip" data-delta="-10" onclick="tempoDelta(-10)" aria-label="Tempo 10 BPM menos que el original">-10 BPM</button>
     <button class="tempoChip" data-delta="-5" onclick="tempoDelta(-5)" aria-label="Tempo 5 BPM menos que el original">-5 BPM</button>
     <button class="tempoChip" data-delta="0" onclick="tempoOriginal()" aria-label="Volver al tempo original en BPM">Original</button>
     <button class="tempoChip" data-delta="5" onclick="tempoDelta(5)" aria-label="Tempo 5 BPM mas que el original">+5 BPM</button>
     <button class="tempoChip" data-delta="10" onclick="tempoDelta(10)" aria-label="Tempo 10 BPM mas que el original">+10 BPM</button>
    </div>
   </div>
   <div class="mixProg"><span id="tempoCur">${fmt(audio.currentTime)}</span>
    <input type="range" id="tempoSeek" min="0" max="1000" value="0" oninput="tempoSeekTo(this.value)" aria-label="Progreso">
    <span id="tempoDur">${fmt(audio.duration||t.durationSecs||0)}</span></div>
   <div class="mixPlay"><button id="tempoPlayBtn" onclick="togglePlay()" aria-label="Reproducir o pausar"></button></div>`
   :`<div class="mixEmpty"><b>Elige una canción primero</b></div>`}
  </div>`;
  paintTempo();paintTempoProgress();
}
window.openTempo=()=>{
  if(!tmTrack()){toast("Elige una canción primero");return}
  const p=q$("#tempoPanel");if(!p)return;
  p.hidden=false;renderTempoPanel();
  if(tempoPanelTimer)clearInterval(tempoPanelTimer);
  tempoPanelTimer=setInterval(paintTempoProgress,250);
};
window.closeTempo=()=>{
  const p=q$("#tempoPanel");if(p)p.hidden=true;
  if(tempoPanelTimer){clearInterval(tempoPanelTimer);tempoPanelTimer=null}
};
window.tempoSeekTo=v=>{if(audio.duration)audio.currentTime=v/1000*audio.duration;paintTempoProgress()};

/* ---------- Mix: voz y pista separadas, un solo reloj ----------
   Separacion 100% MANUAL, cancion por cancion (Dejota, 27 dic 2026:
   "No hacerlo automaticamente. Yo selecciono cada una que necesite
   despues"): aqui nunca se pide una separacion; solo suenan los
   stems que el ya pidio desde el espacio MUSICA (al separarla, los
   stems se suben a audio/stems/ de esta repo). Los stems se cargan
   SIEMPRE desde GitHub Pages (nada de audio pesado por Vercel), igual
   que el audio normal. Al cerrar Mix, la cancion principal retoma
   donde iba.
   Stems BLOQUEADOS a tiempo original 1.00x: el cambio de tempo
   (BPM) solo aplica a la cancion original normal, nunca a voz/pista
   (Dejota, 27 dic 2026: "el que se le puede cambiar el BPM es la
   cancion original normal... los stems simplemente tambien estan por
   separados pero no se le cambia el tempo en ningun momento. Esas
   estan bloqueadas").
   Sincronia por construccion, no por correccion: los dos stems se
   descargan y decodifican a AudioBuffer y suenan desde UN solo
   AudioContext, programados con el mismo instante de arranque y el
   mismo offset (start(when, offset) identico en voz y pista).
   Comparten reloj de muestra: deriva 0 ms por diseno, sin vigilante
   corrigiendo despues. Antes eran dos elementos <audio>
   persiguiendose con micro-velocidad y en el iPhone de Dejota
   arrancaban +396 ms desfasados ("Asi no funciona esa sincronia").
   Seek/pausa/play/entrar-salir reprograman ambos buffers desde la
   misma posicion. Volumen por GainNode, nunca audio.volume (en iOS
   Safari es de solo lectura y los sliders eran decorativos).
   GitHub Pages sirve los stems con Access-Control-Allow-Origin: *
   (verificado), asi que fetch+decode no choca con CORS. Al abrir
   Mix con la cancion sonando, la original se pausa y los stems
   toman el relevo en la misma posicion; si estaba en pausa, Mix
   queda en pausa en ese punto. */
let mixPlaying=false,mixTrackId=null,mixProgressTimer=null,mixOpenGen=0;
let vozVol=100,pistaVol=100;
let mixCtx=null,vozGain=null,pistaGain=null,mixKeeper=null,mixResumeMain=false;
let mixVozBuf=null,mixPistaBuf=null,mixVozSrc=null,mixPistaSrc=null;
let mixGen=0,mixStartedAt=0,mixStartOffset=0,mixPausedPos=0,mixDuration=0,mixReady=false;
function ensureMixGraph(){
  if(mixCtx&&vozGain)return mixCtx;
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  try{
    /* El contexto nace dentro del toque que abre Mix: iOS solo lo
       deja corriendo si nace/resume con gesto del usuario. */
    mixCtx=mixCtx||new AC();
    if(!vozGain||!pistaGain){
      vozGain=mixCtx.createGain();pistaGain=mixCtx.createGain();
      vozGain.gain.value=vozVol/100;pistaGain.gain.value=pistaVol/100;
      vozGain.connect(mixCtx.destination);
      pistaGain.connect(mixCtx.destination);
    }
    return mixCtx;
  }catch(e){return null}
}
async function resumeMixGraph(){
  const ctx=ensureMixGraph();
  if(!ctx)return false;
  if(ctx.state==="running")return true;
  await Promise.race([ctx.resume().catch(()=>{}),
    new Promise(r=>setTimeout(r,600))]);
  return ctx.state==="running";
}
/* Bucle silencioso: mantiene la sesion de audio en "playback" para
   que WebAudio no se silencie con el interruptor de silencio del
   iPhone (un <audio> sonando, aunque sea silencio, lo logra). */
let silentLoopUrl=null;
function keeperEl(){
  if(mixKeeper)return mixKeeper;
  if(!silentLoopUrl){
    const sr=8000,n=sr/10,buf=new ArrayBuffer(44+n*2),v=new DataView(buf);
    const txt=(o,t)=>{for(let i=0;i<t.length;i++)v.setUint8(o+i,t.charCodeAt(i))};
    txt(0,"RIFF");v.setUint32(4,36+n*2,true);txt(8,"WAVEfmt ");
    v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);
    v.setUint32(24,sr,true);v.setUint32(28,sr*2,true);
    v.setUint16(32,2,true);v.setUint16(34,16,true);
    txt(36,"data");v.setUint32(40,n*2,true);
    silentLoopUrl=URL.createObjectURL(new Blob([buf],{type:"audio/wav"}));
  }
  mixKeeper=new Audio(silentLoopUrl);
  mixKeeper.loop=true;mixKeeper.setAttribute("playsinline","");
  return mixKeeper;
}
function applyMixVolumes(){
  if(mixCtx&&vozGain)vozGain.gain.setTargetAtTime(vozVol/100,mixCtx.currentTime,0.03);
  if(mixCtx&&pistaGain)pistaGain.gain.setTargetAtTime(pistaVol/100,mixCtx.currentTime,0.03);
  const vv=q$("#vozVal"),pv=q$("#pistaVal");
  if(vv)vv.textContent=vozVol+"%";
  if(pv)pv.textContent=pistaVol+"%";
  const vs=q$("#vozRange"),ps=q$("#pistaRange");
  if(vs)vs.style.setProperty("--p",vozVol+"%");
  if(ps)ps.style.setProperty("--p",pistaVol+"%");
  document.querySelectorAll(".mixPresets button").forEach(b=>{
    b.classList.toggle("on",Number(b.dataset.voz)===vozVol&&Number(b.dataset.pista)===pistaVol);
  });
}
window.setVozVol=v=>{vozVol=Math.min(100,Math.max(0,Math.round(Number(v)||0)));applyMixVolumes()};
window.setPistaVol=v=>{pistaVol=Math.min(100,Math.max(0,Math.round(Number(v)||0)));applyMixVolumes()};
window.mixPreset=(voz,pista)=>{
  vozVol=voz;pistaVol=pista;
  const vs=q$("#vozRange"),ps=q$("#pistaRange");
  if(vs)vs.value=voz;
  if(ps)ps.value=pista;
  applyMixVolumes();
};
function paintMixPlay(){
  const b=q$("#mixPlayBtn");
  if(b)b.innerHTML=`<svg viewBox="0 0 24 24">${mixPlaying?'<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>':'<path d="M8 5v14l11-7z"/>'}</svg>`;
}
function mixPositionNow(){
  if(!mixPlaying||!mixCtx)return mixPausedPos;
  const pos=mixStartOffset+Math.max(0,mixCtx.currentTime-mixStartedAt);
  return mixDuration>0?Math.min(pos,mixDuration):pos;
}
function mixStopSources(){
  mixGen++;
  [mixVozSrc,mixPistaSrc].forEach(src=>{
    if(!src)return;
    src.onended=null;
    try{src.stop()}catch(e){}
    try{src.disconnect()}catch(e){}
  });
  mixVozSrc=null;mixPistaSrc=null;
}
/* Programa voz y pista en el MISMO instante y desde el MISMO offset,
   a 1.00x exacto (tempo bloqueado en stems): pegadas muestra a
   muestra, sin nada que corregir despues. */
function mixSchedule(offset){
  if(!mixCtx||!mixVozBuf||!mixPistaBuf||!vozGain||!pistaGain)return false;
  mixStopSources();
  const gen=mixGen;
  const make=(buf,gain)=>{
    const src=mixCtx.createBufferSource();
    src.buffer=buf;src.playbackRate.value=1;src.connect(gain);
    return src;
  };
  mixVozSrc=make(mixVozBuf,vozGain);
  mixPistaSrc=make(mixPistaBuf,pistaGain);
  mixVozSrc.onended=()=>{
    if(gen!==mixGen)return;
    mixPlaying=false;mixResumeMain=false;paintMixPlay();
    if(mixKeeper)mixKeeper.pause();
    mixPausedPos=0;paintMixProgress();
  };
  const when=mixCtx.currentTime+0.08;
  mixVozSrc.start(when,offset);
  mixPistaSrc.start(when,offset);
  mixStartedAt=when;mixStartOffset=offset;mixPausedPos=offset;
  return true;
}
function paintMixProgress(){
  const bar=q$("#mixSeek"),cur=q$("#mixCur");
  const pos=mixPositionNow();
  if(bar&&document.activeElement!==bar&&mixDuration){
    bar.value=Math.round(pos/mixDuration*1000);tmPaintRange(bar);
  }
  if(cur)cur.textContent=fmt(pos);
}
function pauseMix(){
  mixPausedPos=mixPositionNow();
  mixStopSources();
  if(mixKeeper)mixKeeper.pause();
  mixPlaying=false;paintMixPlay();paintMixProgress();
}
async function startMix(){
  if(!mixReady||mixPlaying)return;
  audio.pause();
  const audible=await resumeMixGraph();
  if(!audible){toast("Toca reproducir para escuchar voz y pista.");return}
  keeperEl().play().catch(()=>{});
  applyMixVolumes();
  if(mixSchedule(mixPausedPos)){mixPlaying=true;paintMixPlay()}
}
window.toggleMix=()=>{
  if(!mixReady)return;
  if(mixPlaying){mixResumeMain=false;pauseMix();return}
  startMix();
};
window.seekMix=v=>{
  if(!mixReady||!mixDuration)return;
  const t=Math.max(0,Math.min(v/1000*mixDuration,Math.max(0,mixDuration-0.05)));
  if(mixPlaying)mixSchedule(t);else mixPausedPos=t;
  paintMixProgress();
};
function stopMix(handBack){
  const resumeMain=mixPlaying||mixResumeMain;
  const pos=mixPositionNow();
  mixOpenGen++;
  mixStopSources();
  if(mixKeeper)mixKeeper.pause();
  mixPlaying=false;mixResumeMain=false;mixReady=false;
  mixVozBuf=null;mixPistaBuf=null;
  if(mixProgressTimer){clearInterval(mixProgressTimer);mixProgressTimer=null}
  const cur=tmTrack();
  if(handBack&&mixTrackId!=null&&cur&&String(mixTrackId)===String(cur.id)){
    if(audio.duration)audio.currentTime=Math.min(pos,audio.duration);
    if(resumeMain)audio.play().catch(()=>{});
  }
  mixTrackId=null;
}
window.closeMix=()=>{stopMix(true);q$("#mixPanel").hidden=true};
/* Al sonar otra cancion (siguiente, lista, controles del sistema),
   Mix de la anterior se cierra sin entregar posicion y el tempo
   arranca en el BPM original de la nueva. */
window.tmOnPlay=t=>{
  if(mixTrackId!=null&&(!t||String(mixTrackId)!==String(t.id))){
    stopMix(false);
    const p=q$("#mixPanel");if(p)p.hidden=true;
  }
  syncTempoTrack();applyTempo();paintTempo();
  const tp=q$("#tempoPanel");
  if(tp&&!tp.hidden)renderTempoPanel();
};
window.openMix=async()=>{
  const t=tmTrack();
  if(!t){toast("Elige una canción primero");return}
  const p=q$("#mixPanel");
  const mainWasPlaying=!audio.paused&&!audio.ended;
  stopMix(false);
  const openGen=mixOpenGen;
  mixTrackId=t.id;
  p.hidden=false;
  p.onpointerdown=()=>{resumeMixGraph()};
  ensureMixGraph();resumeMixGraph();
  const cover=tmCover(t);
  p.innerHTML=`<div class="mixCol">
   <div class="mixTop">
    <button class="down" onclick="closeMix()" aria-label="Cerrar Mix"><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg></button>
    <div><div class="mixTitle">Mix</div><div class="mixSub">Voz y pista por separado · tiempo original</div></div>
   </div>
   <div class="mixHead">
    ${cover?`<img src="${cover}" alt="" decoding="async" onerror="this.outerHTML='<div class=ph>♪</div>'">`:`<div class="ph">${esc((t.title||"?")[0])}</div>`}
    <div style="min-width:0"><div style="font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}${vbadge(t)}</div>
    <div class="mixSub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(tmArtist(t))}</div></div>
   </div>
   <div id="mixBody"><div class="mixEmpty"><b>Cargando Mix…</b></div></div>
  </div>`;
  const stemsBase="https://dejota2021.github.io/dejota-musica/audio/stems/";
  const vozUrl=stemsBase+t.id+"-voz.m4a";
  const pistaUrl=stemsBase+t.id+"-pista.m4a";
  const startAt=audio.currentTime||0;
  mixPausedPos=startAt;mixDuration=t.durationSecs||0;
  const fetchStem=async url=>{
    const r=await fetch(url);
    if(!r.ok)throw new Error("HTTP "+r.status);
    return r.arrayBuffer();
  };
  const decode=(ctx,data)=>new Promise((resolve,reject)=>{
    const mp=ctx.decodeAudioData(data,resolve,reject);
    if(mp&&typeof mp.catch==="function")mp.then(resolve,reject);
  });
  let vozBuf=null,pistaBuf=null,notSeparated=false;
  try{
    const ctx=ensureMixGraph();
    if(!ctx)throw new Error("WebAudio no disponible");
    const[vozData,pistaData]=await Promise.all([fetchStem(vozUrl),fetchStem(pistaUrl)]);
    [vozBuf,pistaBuf]=await Promise.all([decode(ctx,vozData),decode(ctx,pistaData)]);
  }catch(e){
    notSeparated=String(e&&e.message||"").includes("404");
    if(!notSeparated&&openGen===mixOpenGen&&!p.hidden){
      const body=q$("#mixBody");
      if(body)body.innerHTML=`<div class="mixEmpty"><b>No se pudieron cargar voz y pista</b></div>`;
    }
    if(!notSeparated)return;
  }
  if(openGen!==mixOpenGen||String(mixTrackId)!==String(t.id)||p.hidden)return;
  const body=q$("#mixBody");
  if(notSeparated||!vozBuf||!pistaBuf){
    body.innerHTML=`<div class="mixEmpty"><b>Voz y pista aún sin separar</b></div>`;
    paintTempo();
    return;
  }
  mixVozBuf=vozBuf;mixPistaBuf=pistaBuf;
  mixDuration=Math.min(vozBuf.duration,pistaBuf.duration);
  mixReady=true;
  mixResumeMain=mainWasPlaying;
  const from=mainWasPlaying?(audio.currentTime||0):startAt;
  mixPausedPos=Math.min(from,Math.max(0,mixDuration-0.2));
  body.innerHTML=`
   <div class="mixCard">
    <div class="mixSlider"><span class="lab">Voz</span>
     <input type="range" id="vozRange" min="0" max="100" step="1" value="${vozVol}" oninput="setVozVol(this.value)" aria-label="Volumen de la voz">
     <span class="val" id="vozVal">${vozVol}%</span></div>
    <div class="mixSlider"><span class="lab">Pista</span>
     <input type="range" id="pistaRange" min="0" max="100" step="1" value="${pistaVol}" oninput="setPistaVol(this.value)" aria-label="Volumen de la pista">
     <span class="val" id="pistaVal">${pistaVol}%</span></div>
    <div class="mixPresets">
     <button data-voz="100" data-pista="100" onclick="mixPreset(100,100)">Mezcla original</button>
     <button data-voz="0" data-pista="100" onclick="mixPreset(0,100)">Solo pista</button>
     <button data-voz="100" data-pista="0" onclick="mixPreset(100,0)">Solo voz</button>
    </div>
   </div>
   <div class="mixProg"><span id="mixCur">${fmt(mixPausedPos)}</span>
    <input type="range" id="mixSeek" min="0" max="1000" value="0" oninput="seekMix(this.value)" aria-label="Progreso de la mezcla">
    <span id="mixDur">${fmt(mixDuration)}</span></div>
   <div class="mixPlay"><button id="mixPlayBtn" onclick="toggleMix()" aria-label="Reproducir o pausar la mezcla"></button></div>
   `;
  applyMixVolumes();paintMixPlay();paintTempo();paintMixProgress();
  if(mixProgressTimer)clearInterval(mixProgressTimer);
  mixProgressTimer=setInterval(()=>{
    if(!mixPlaying)return;
    if(!audio.paused){ /* la principal arranco: Mix se pausa, nada doble */
      mixResumeMain=false;pauseMix();return;
    }
    paintMixProgress();
  },200);
  if(mainWasPlaying)startMix();
};
applyTempo();
"""

# Fila del mini reproductor: check de anotaciones solo aquí (sin
# columna en la lista) + Mix/Bpm, y debajo las anotaciones de la
# canción que suena en la vista principal, como en el espacio
# (27 dic 2026, Dejota). notesBtnHtml/mainNotesHtml viven en la
# página, fuera de los bloques tempo-mix.
TEMPO_ROW = """<!-- tempo-mix:row:inicio -->
   <div class="tempoRow">
    ${t?notesBtnHtml(t)+notesEyeBtnHtml():""}
    ${allNotesBtnHtml()}
    <button class="mixBtn" onclick="openMix()" aria-label="Abrir Mix: voz y pista por separado">Mix</button>
    <button class="mixBtn" onclick="openTempo()" aria-label="Abrir Bpm: tempo de la canción">Bpm</button>
   </div>
   ${t&&notasVisibles?mainNotesHtml(t):""}
<!-- tempo-mix:row:fin -->"""

# Fila de la letra (28 dic 2026, Dejota, solo versión Gh): sin texto
# ni barra de tempo ni BPM; Mix y Bpm centrados, con el botón de
# todas las anotaciones al lado de Mix (2 ene 2027, Dejota).
# allNotesBtnHtml vive en la página, fuera de los bloques tempo-mix.
LY_TEMPO_ROW = """<!-- tempo-mix:lyrow:inicio -->
    <div class="lyTempoRow">
     ${allNotesBtnHtml()}
     <button class="mixBtn" onclick="openMix()" aria-label="Abrir Mix: voz y pista por separado">Mix</button>
     <button class="mixBtn" onclick="openTempo()" aria-label="Abrir Bpm: tempo de la canción">Bpm</button>
    </div>
<!-- tempo-mix:lyrow:fin -->"""

MIX_PANEL = """<!-- tempo-mix:panel:inicio -->
<div class="mixPanel" id="mixPanel" hidden></div>
<div class="mixPanel" id="tempoPanel" hidden></div>
<!-- tempo-mix:panel:fin -->"""


def upsert(s: str, begin: str, end: str, block: str, anchor: str, replacement: str, path: Path) -> str:
    """Replace marked block if present, else insert via anchor (must exist once)."""
    if begin in s:
        pattern = re.compile(re.escape(begin) + r".*?" + re.escape(end), re.S)
        s2, n = pattern.subn(lambda _m: block.strip("\n"), s, count=1)
        assert n == 1, f"{path}: bloque {begin} no reemplazable"
        return s2
    assert s.count(anchor) == 1, f"{path}: ancla no única ({s.count(anchor)}): {anchor[:80]!r}"
    return s.replace(anchor, replacement, 1)


def edit_once(s: str, old: str, new: str, path: Path) -> str:
    """Small hook edit; no-op if already applied."""
    if new in s:
        return s
    assert s.count(old) == 1, f"{path}: ancla no única ({s.count(old)}): {old[:80]!r}"
    return s.replace(old, new, 1)


def integrate_internal(path: Path) -> None:
    s = path.read_text(encoding="utf-8")
    # CSS
    s = upsert(s, "/* tempo-mix:css:inicio */", "/* tempo-mix:css:fin */",
               CSS_COMMON, "/* letra a pantalla completa */",
               CSS_COMMON + "/* letra a pantalla completa */", path)
    # Panel Mix junto al panel de letra
    s = upsert(s, "<!-- tempo-mix:panel:inicio -->", "<!-- tempo-mix:panel:fin -->",
               MIX_PANEL, '<div class="lyricsPanel" id="lyricsPanel" hidden></div>',
               '<div class="lyricsPanel" id="lyricsPanel" hidden></div>\n' + MIX_PANEL, path)
    # JS tras const audio
    js = ("/* tempo-mix:js:inicio */" + ADAPTER_INTERNAL + JS_CORE
          + "/* tempo-mix:js:fin */")
    s = upsert(s, "/* tempo-mix:js:inicio */", "/* tempo-mix:js:fin */",
               js, 'const audio=$("#audio");',
               'const audio=$("#audio");\n' + js, path)
    # Hook al sonar canción nueva
    s = edit_once(s, "  audio.play().catch(()=>{});\n  if(view.name===",
                  "  tmOnPlay(t);audio.play().catch(()=>{});\n  if(view.name===", path)
    # Botones Mix y Bpm en el reproductor flotante (sin bloque de tempo)
    s = upsert(s, "<!-- tempo-mix:row:inicio -->", "<!-- tempo-mix:row:fin -->",
               TEMPO_ROW,
               "   </div></div>`;\n  paintRange($(\"#seek\"));syncLyPlay();",
               "   </div></div>" + TEMPO_ROW + "`;\n"
               "  paintRange($(\"#seek\"));paintTempo();syncLyPlay();", path)
    s = edit_once(s, 'paintRange($("#seek"));syncLyPlay();',
                  'paintRange($("#seek"));paintTempo();syncLyPlay();', path)
    # Botones Mix y Bpm centrados en la pantalla de letra (sin barra de tempo)
    s = upsert(s, "<!-- tempo-mix:lyrow:inicio -->", "<!-- tempo-mix:lyrow:fin -->",
               LY_TEMPO_ROW,
               "    </div></div></div>`;\n"
               "  paintRange($(\"#lySeek\"),true);syncLyPlay();syncLyric(true)}",
               "    </div>" + LY_TEMPO_ROW + "</div></div>`;\n"
               "  paintRange($(\"#lySeek\"),true);paintTempo();syncLyPlay();syncLyric(true)}",
               path)
    # Tocar la foto del álbum en la letra lleva directo a los
    # controles Reproductor/Mix/Bpm (27 dic 2026, Dejota).
    s = edit_once(
        s,
        '   <div class="lyricsHead">${a&&a.coverKey?`<img src="${coverUrl(a)}" alt="" decoding="async" onerror="this.outerHTML=\'<div class=ph>♪</div>\'">`:`<div class="ph" style="${phStyle(t.title)}">${esc((t.title||"?")[0])}</div>`}',
        '   <div class="lyricsHead"><button class="lyCoverBtn" onclick="closeLyrics()" aria-label="Ir a los controles del reproductor">${a&&a.coverKey?`<img src="${coverUrl(a)}" alt="" decoding="async" onerror="this.outerHTML=\'<div class=ph>♪</div>\'">`:`<div class="ph" style="${phStyle(t.title)}">${esc((t.title||"?")[0])}</div>`}</button>',
        path)
    s = edit_once(s, 'paintRange($("#lySeek"),true);syncLyPlay();syncLyric(true)}',
                  'paintRange($("#lySeek"),true);paintTempo();syncLyPlay();syncLyric(true)}',
                  path)
    path.write_text(s, encoding="utf-8")
    print(f"ok interna {path.relative_to(REPO)} {len(s)} bytes")


def integrate_album(path: Path) -> None:
    s = path.read_text(encoding="utf-8")
    css = CSS_COMMON.replace("/* tempo-mix:css:fin */",
                             CSS_ALBUM_EXTRA + "/* tempo-mix:css:fin */")
    s = upsert(s, "/* tempo-mix:css:inicio */", "/* tempo-mix:css:fin */",
               css, "\n</style>\n</head>", "\n" + css + "</style>\n</head>", path)
    # Panel Mix antes del reproductor
    s = upsert(s, "<!-- tempo-mix:panel:inicio -->", "<!-- tempo-mix:panel:fin -->",
               MIX_PANEL, '<div class="player" id="player" hidden>',
               MIX_PANEL + '\n<div class="player" id="player" hidden>', path)
    # JS tras const audio
    js = ("/* tempo-mix:js:inicio */" + ADAPTER_ALBUM + JS_CORE
          + "/* tempo-mix:js:fin */")
    s = upsert(s, "/* tempo-mix:js:inicio */", "/* tempo-mix:js:fin */",
               js, 'const audio=$("audio");',
               'const audio=$("audio");\n' + js, path)
    # Hook al sonar canción nueva
    s = edit_once(s, "  audio.play().catch(()=>{});\n  warmNext();\n}",
                  "  tmOnPlay(t);audio.play().catch(()=>{});\n  warmNext();\n}", path)
    # Fila de tempo + Mix: segunda fila del reproductor estático
    s = upsert(s, "<!-- tempo-mix:row:inicio -->", "<!-- tempo-mix:row:fin -->",
               TEMPO_ROW,
               '    <button id="nextBtn" aria-label="Siguiente">',
               '    <button id="nextBtn" aria-label="Siguiente">', path) \
        if "<!-- tempo-mix:row:inicio -->" in s else s
    if "<!-- tempo-mix:row:inicio -->" not in s:
        anchor = "  </div>\n</div>\n<div class=\"toast\""
        assert s.count(anchor) == 1, f"{path}: ancla reproductor no única"
        s = s.replace(anchor, "  </div>\n" + TEMPO_ROW + "\n</div>\n<div class=\"toast\"", 1)
    # El BPM original llega en el álbum y no se descarta al mapear;
    # la firma lo incluye para repintar el tempo cuando aterrice.
    s = edit_once(
        s,
        "durationSecs:t.durationSecs||null,sizeBytes:t.sizeBytes||null,",
        "durationSecs:t.durationSecs||null,sizeBytes:t.sizeBytes||null,bpm:t.bpm!=null?t.bpm:null,",
        path)
    s = edit_once(
        s,
        'const sig=TRACKS.map(t=>t.id+":"+t.sizeBytes+":"+(t.version||1)+":"+t.title+":"+t.artist)',
        'const sig=TRACKS.map(t=>t.id+":"+t.sizeBytes+":"+(t.version||1)+":"+t.title+":"+t.artist+":"+(t.bpm||""))',
        path)
    s = edit_once(
        s,
        'if(sig===loadAlbum._sig){albumLoaded=true;$("loadingAlbum").hidden=true;return true}',
        'paintTempo();\n    if(sig===loadAlbum._sig){albumLoaded=true;$("loadingAlbum").hidden=true;return true}',
        path)
    path.write_text(s, encoding="utf-8")
    print(f"ok álbum {path.relative_to(REPO)} {len(s)} bytes")


def sync_prueba() -> None:
    """tempo-prueba.html = copia de la interna integrada, misma ruta."""
    s = (REPO / "index.html").read_text(encoding="utf-8")
    s = s.replace(
        "<!-- play.dejota.art versión 2026-12-26: optimización KV, offline reemplazo, pestañas cerradas -->",
        "<!-- tempo-prueba: copia de index.html con tempo+Mix solo en el play principal/interna "
        "(27 dic 2026, tools/integrar-tempo-mix.py). Respaldo previo: tag 27dic. -->", 1)
    s = s.replace("<title>Playlist de música — Dejota</title>",
                  "<title>Tempo + Mix prueba — Dejota</title>", 1)
    out = REPO / "tempo-prueba.html"
    out.write_text(s, encoding="utf-8")
    print(f"ok prueba {out.relative_to(REPO)} {len(s)} bytes")


def main() -> None:
    for rel in ["index.html", "espacio.html", "espacio/index.html", "404.html"]:
        integrate_internal(REPO / rel)
    # Álbumes SIN tempo+Mix (corrección Dejota 27 dic 2026: «era el
    # play nada más, mood déjalo como estaba»): no se tocan aquí.
    sync_prueba()


if __name__ == "__main__":
    main()
