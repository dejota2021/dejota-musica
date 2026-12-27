#!/usr/bin/env python3
"""Genera tempo-prueba.html desde index.html (prueba 27 dic 2026).

La versión de prueba vive en su propia ruta para no pisar
play.dejota.art ni /espacio: misma página interna con PIN, mismos
datos y audio, más el control de tempo sin cambio de pitch y la
pestaña Mix (voz/pista separadas con MDX-Net en la computadora de
PATRICIA, stems ligeros en audio/stems/). Tempo en BPM 40-180 con el
BPM original analizado automaticamente en el espacio (llega en la
biblioteca; mapa de respaldo por id+tamano mientras sincroniza).
Separacion voz/pista 100% manual: nada se separa solo. Los stems se
cargan SIEMPRE desde GitHub Pages, nunca desde Vercel (nada de audio
pesado por Vercel). Dejota autorizo publicar en Vercel el 27 dic 2026
(«Actualizar vercel. Al finalizar. Todo. Los ajustes nuevos»).

Uso: python3 tools/crear-tempo-prueba.py
"""
from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
s = (REPO / "index.html").read_text(encoding="utf-8")


def rep(old: str, new: str) -> None:
    global s
    assert old in s, f"no encontrado: {old[:90]!r}"
    s = s.replace(old, new, 1)


rep(
    "<!-- play.dejota.art versión 2026-12-26: optimización KV, offline reemplazo, pestañas cerradas -->",
    "<!-- VERSIÓN DE PRUEBA tempo+Mix (27 dic 2026): generada por tools/crear-tempo-prueba.py desde index.html. "
    "No reemplaza play.dejota.art ni /espacio; respaldo previo: tag backup-2026-12-27-antes-tempo. -->",
)
rep("<title>Playlist de música — Dejota</title>", "<title>Tempo + Mix prueba — Dejota</title>")

CSS = """
/* Tempo sin cambio de pitch + Mix (prueba 27 dic 2026) */
.wrap{padding-bottom:228px}
.tempoRow{display:flex;align-items:center;gap:8px;padding:4px 10px 2px;font-size:12px;color:var(--dim)}
.tempoRow .tLab{font-weight:800;color:var(--text);flex:none}
.tempoRow .tNote{flex:none;font-size:11px}
@media(max-width:560px){.tempoRow .tNote{display:none}}
.tempoRow input[type=range]{min-width:0}
.tempoRow input[type=range]::-webkit-slider-thumb{width:16px;height:16px}
.tempoRow input[type=range]::-moz-range-thumb{width:16px;height:16px}
.tempoChip{flex:none;min-height:28px;padding:2px 8px;border:1px solid var(--border);border-radius:999px;font-size:11px;font-weight:700;color:var(--dim);font-variant-numeric:tabular-nums}
.tempoChip.on{background:var(--accent);border-color:var(--accent);color:#fff}
.tempoVal{flex:none;min-height:28px;padding:2px 8px;border-radius:999px;font-size:13px;font-weight:800;color:var(--text);font-variant-numeric:tabular-nums}
.tempoVal.on{color:var(--accent)}
.mixBtn{flex:none;min-height:28px;padding:2px 12px;border:1px solid var(--accent);border-radius:999px;font-size:12px;font-weight:800;color:var(--accent)}
.lyTempoRow{display:flex;align-items:center;gap:8px;padding:6px 2px 0;font-size:12px;color:rgba(255,255,255,.7)}
.lyTempoRow .tLab{font-weight:800;color:#fff;flex:none}
.lyTempoRow input[type=range]{min-width:0;background:rgba(255,255,255,.3)}
.lyTempoRow input[type=range]::-webkit-slider-thumb{width:16px;height:16px;background:#fff}
.lyTempoRow input[type=range]::-moz-range-thumb{width:16px;height:16px;background:#fff}
.lyTempoRow .tempoVal{color:#fff}
.lyTempoRow .tempoVal.on{color:var(--accent)}
.mixPanel{position:fixed;inset:0;z-index:46;background:var(--bg);overflow-y:auto}
.mixCol{max-width:560px;margin:0 auto;padding:calc(14px + env(safe-area-inset-top)) 20px calc(24px + env(safe-area-inset-bottom))}
.mixTop{display:flex;align-items:center;gap:10px}
.mixTop .down{width:40px;height:40px;min-height:40px;border-radius:50%;background:var(--surface-2);color:var(--text);display:grid;place-items:center;flex:none}
.mixTop .down svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
.mixTitle{font-size:15px;font-weight:800}
.mixSub{font-size:12px;color:var(--dim)}
.mixHead{display:flex;align-items:center;gap:12px;margin-top:18px}
.mixHead img,.mixHead .ph{width:52px;height:52px;border-radius:12px;object-fit:cover;flex:none;display:grid;place-items:center;font-size:20px}
.mixCard{margin-top:18px;border:1px solid var(--border);background:var(--surface);border-radius:18px;padding:18px 16px;display:flex;flex-direction:column;gap:18px}
.mixSlider{display:flex;align-items:center;gap:12px}
.mixSlider .lab{width:48px;flex:none;font-size:15px;font-weight:800}
.mixSlider input[type=range]{min-width:0}
.mixSlider input[type=range]::-webkit-slider-thumb{width:18px;height:18px}
.mixSlider input[type=range]::-moz-range-thumb{width:18px;height:18px}
.mixSlider .val{width:48px;flex:none;text-align:right;font-size:14px;font-weight:700;color:var(--dim);font-variant-numeric:tabular-nums}
.mixPresets{display:flex;flex-wrap:wrap;gap:6px}
.mixPresets button{min-height:32px;padding:4px 14px;border:1px solid var(--border);border-radius:999px;font-size:13px;font-weight:700;color:var(--dim)}
.mixPresets button.on{background:var(--accent);border-color:var(--accent);color:#fff}
.knobWrap{display:flex;flex-direction:column;align-items:center;margin-top:22px}
.knob{position:relative;width:168px;height:168px;border-radius:50%;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;background:radial-gradient(circle at 35% 30%,var(--surface-2),var(--surface) 62%,#000 130%);border:1px solid var(--border);box-shadow:0 14px 34px rgba(0,0,0,.55),inset 0 1px 0 rgba(255,255,255,.08)}
.knob:active{cursor:grabbing}
.knob .tick{position:absolute;left:50%;top:50%;border-radius:999px;background:var(--border)}
.knob .tick.center{background:var(--accent)}
.knob .tick.active{background:var(--text)}
.knob .face{position:absolute;left:50%;top:50%;width:118px;height:118px;border-radius:50%;transform:translate(-50%,-50%);background:radial-gradient(circle at 38% 32%,rgba(255,255,255,.10),rgba(0,0,0,.28) 70%);border:1px solid rgba(255,255,255,.07)}
.knob .needle{position:absolute;left:50%;top:50%;width:5px;height:22px;border-radius:999px;background:var(--accent);box-shadow:0 0 10px rgba(225,6,0,.65)}
.knob .readout{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none}
.knob .readout .v{font-size:30px;font-weight:800;line-height:1;font-variant-numeric:tabular-nums}
.knob .readout .v.on{color:var(--accent)}
.knob .readout .p{margin-top:5px;max-width:104px;text-align:center;line-height:1.3;font-size:11px;font-weight:600;color:var(--dim);font-variant-numeric:tabular-nums}
.knobLab{margin-top:10px;font-size:11px;font-weight:800;letter-spacing:.08em;color:var(--dim)}
.mixProg{display:flex;align-items:center;gap:8px;margin-top:22px;font-size:12px;color:var(--dim);font-variant-numeric:tabular-nums}
.mixPlay{display:grid;place-items:center;margin-top:14px}
.mixPlay button{width:64px;height:64px;min-height:64px;border-radius:50%;background:var(--accent);color:#fff;display:grid;place-items:center}
.mixPlay svg{width:30px;height:30px;fill:currentColor}
.mixNote{margin-top:16px;text-align:center;font-size:12px;color:var(--dim)}
.mixEmpty{margin-top:22px;border:1px solid var(--border);background:var(--surface);border-radius:18px;padding:26px 20px;text-align:center}
.mixEmpty p{color:var(--dim);font-size:14px;margin-top:6px}
"""
rep("/* letra a pantalla completa */", CSS + "/* letra a pantalla completa */")

# Panel Mix en el cuerpo, junto al panel de letra.
rep(
    '<div class="lyricsPanel" id="lyricsPanel" hidden></div>',
    '<div class="lyricsPanel" id="lyricsPanel" hidden></div>\n'
    '<div class="mixPanel" id="mixPanel" hidden></div>',
)

JS = r"""
/* ---------- Tempo en BPM sin cambio de pitch (27 dic 2026) ----------
   Dejota: "que el tempo funcione con bpm y no con 1.00x... tempo de
   40 a 180 no pasan" y "al cambiar tempo sepamos en que tempo nuevo
   esta". El BPM original se analiza AUTOMATICO con todas en el
   espacio y llega en la biblioteca (t.bpm); el mapa de respaldo
   (id+tamano, analizado el 27 dic 2026) cubre mientras sincroniza.
   Velocidad = BPM nuevo / BPM original, rango duro 40-180, pitch
   intacto con preservesPitch. Cada cancion arranca en su BPM
   original. La posicion real manda: letra y progreso siguen solos. */
const BPM_MIN=40,BPM_MAX=180;
const BPM_FALLBACK={"10-6370560":103,"12-6370560":97,"13-6370560":104,"14-6370560":119,"15-6370560":100,"16-7040640":120,"17-4800000":136,"18-5637120":109,"19-5297280":116,"20-4481280":88,"21-5290560":98,"24-5680320":120,"26-6857280":98,"27-4464960":92,"28-4693440":90,"30-8079360":100,"32-5853381":107,"33-6328320":130,"34-4800000":92,"36-7079965":107,"38-6268800":85,"41-3498388":112,"42-2304009":100,"43-2690183":154,"44-1455846":110};
function clampBpm(v){v=Math.round(Number(v));return isFinite(v)?Math.min(BPM_MAX,Math.max(BPM_MIN,v)):BPM_MIN}
function originalBpm(t){
  if(!t)return null;
  if(t.bpm!=null&&isFinite(t.bpm)&&t.bpm>=BPM_MIN&&t.bpm<=BPM_MAX)return clampBpm(t.bpm);
  const fb=BPM_FALLBACK[t.id+"-"+t.sizeBytes];
  return fb?clampBpm(fb):null;
}
let tempoBpm=null,tempoTrackId=null;
function syncTempoTrack(){
  let t=null;
  try{t=trackById(currentId)}catch(e){t=null}
  const orig=originalBpm(t);
  if(String(tempoTrackId)!==String(currentId)){
    tempoTrackId=currentId;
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
  const target=s.target==null?BPM_MIN:s.target;
  const pct=(target-BPM_MIN)/(BPM_MAX-BPM_MIN)*100;
  [["#tempoRange",false],["#lyTempoRange",true]].forEach(([sel,light])=>{
    const el=$(sel);if(!el)return;
    el.disabled=s.original==null;
    if(document.activeElement!==el)el.value=target;
    el.style.background=`linear-gradient(90deg,${light?"#fff":"var(--accent)"} ${pct}%,${light?"rgba(255,255,255,.3)":"var(--border)"} ${pct}%)`;
  });
  document.querySelectorAll(".tempoVal").forEach(el=>{
    el.textContent=s.original!=null&&s.target!=null
      ?s.original+" \u2192 "+s.target+" BPM":"Analizando BPM\u2026";
    el.classList.toggle("on",s.target!=null&&s.target!==s.original);
  });
  document.querySelectorAll(".tempoChip").forEach(el=>{
    const bpm=s.original==null?null:clampBpm(s.original+Number(el.dataset.delta||0));
    el.classList.toggle("on",bpm!=null&&s.target===bpm);
  });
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

/* ---------- Mix: voz y pista separadas, un solo reloj ----------
   Separacion 100% MANUAL, cancion por cancion (Dejota, 27 dic 2026:
   "No hacerlo automaticamente. Yo selecciono cada una que necesite
   despues"): aqui nunca se pide una separacion; solo suenan los
   stems que el ya pidio desde el espacio MUSICA. Los stems se cargan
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
  const vv=$("#vozVal"),pv=$("#pistaVal");
  if(vv)vv.textContent=vozVol+"%";
  if(pv)pv.textContent=pistaVol+"%";
  document.querySelectorAll(".mixPresets button").forEach(b=>{
    b.classList.toggle("on",Number(b.dataset.voz)===vozVol&&Number(b.dataset.pista)===pistaVol);
  });
}
window.setVozVol=v=>{vozVol=Math.min(100,Math.max(0,Math.round(Number(v)||0)));applyMixVolumes()};
window.setPistaVol=v=>{pistaVol=Math.min(100,Math.max(0,Math.round(Number(v)||0)));applyMixVolumes()};
window.mixPreset=(voz,pista)=>{
  vozVol=voz;pistaVol=pista;
  const vs=$("#vozRange"),ps=$("#pistaRange");
  if(vs)vs.value=voz;
  if(ps)ps.value=pista;
  applyMixVolumes();
};
function paintMixPlay(){
  const b=$("#mixPlayBtn");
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
  const bar=$("#mixSeek"),cur=$("#mixCur");
  const pos=mixPositionNow();
  if(bar&&document.activeElement!==bar&&mixDuration){
    bar.value=Math.round(pos/mixDuration*1000);paintRange(bar);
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
  if(handBack&&mixTrackId!=null&&String(mixTrackId)===String(currentId)){
    if(audio.duration)audio.currentTime=Math.min(pos,audio.duration);
    if(resumeMain)audio.play().catch(()=>{});
  }
  mixTrackId=null;
}
window.closeMix=()=>{stopMix(true);$("#mixPanel").hidden=true};
window.openMix=async()=>{
  const t=trackById(currentId);
  if(!t){toast("Elige una canción primero");return}
  const a=albumById(t.albumId),p=$("#mixPanel");
  const mainWasPlaying=!audio.paused&&!audio.ended;
  stopMix(false);
  const openGen=mixOpenGen;
  mixTrackId=t.id;
  p.hidden=false;
  p.onpointerdown=()=>{resumeMixGraph()};
  ensureMixGraph();resumeMixGraph();
  p.innerHTML=`<div class="mixCol">
   <div class="mixTop">
    <button class="down" onclick="closeMix()" aria-label="Cerrar Mix"><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg></button>
    <div><div class="mixTitle">Mix</div><div class="mixSub">Voz y pista por separado · tiempo original</div></div>
   </div>
   <div class="mixHead">
    ${a&&a.coverKey?`<img src="${coverUrl(a)}" alt="" decoding="async" onerror="this.outerHTML='<div class=ph>♪</div>'">`:`<div class="ph" style="${phStyle(t.title)}">${esc((t.title||"?")[0])}</div>`}
    <div style="min-width:0"><div style="font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.title)}${vbadge(t)}</div>
    <div class="mixSub" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.artist||(a&&a.artist)||"")}</div></div>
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
      const body=$("#mixBody");
      if(body)body.innerHTML=`<div class="mixEmpty"><b>No se pudieron cargar voz y pista</b>
       <p>Cierra Mix y vuelve a abrirlo para reintentar. La reproducción
       normal no se toca.</p></div>`;
    }
    if(!notSeparated)return;
  }
  if(openGen!==mixOpenGen||String(mixTrackId)!==String(t.id)||p.hidden)return;
  const body=$("#mixBody");
  if(notSeparated||!vozBuf||!pistaBuf){
    body.innerHTML=`<div class="mixEmpty"><b>Voz y pista aún sin separar</b>
     <p>Toca «Separar voz y pista» en el espacio MUSICA, en Mix,
     cuando quieras separarlas; quedan guardadas para esta canción y
     entran aquí al instante. Nada se separa solo. La reproducción
     normal no se toca.</p></div>
     </div>`;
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
   <p class="mixNote">Voz y pista separadas y guardadas para esta canción, a tiempo original. Al cerrar Mix, la canción sigue donde iba.</p>`;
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
rep('const audio=$("#audio");', 'const audio=$("#audio");' + JS)

# Reafirmar el tempo antes de cada play de canción nueva.
rep(
    "  audio.play().catch(()=>{});\n  if(view.name===",
    "  syncTempoTrack();applyTempo();paintTempo();audio.play().catch(()=>{});\n  if(view.name===",
)

# Fila de tempo + botón Mix en el reproductor flotante.
TEMPO_ROW = """
   <div class="tempoRow">
    <span class="tLab">Tempo</span><span class="tNote">sin cambiar el tono</span>
    <input type="range" id="tempoRange" min="40" max="180" step="1" value="40" oninput="setTempoBpm(this.value)" aria-label="Tempo en BPM sin cambiar el tono (pitch)">
    <button class="tempoChip" data-delta="-10" onclick="tempoDelta(-10)" aria-label="Tempo 10 BPM menos que el original">-10</button>
    <button class="tempoChip" data-delta="10" onclick="tempoDelta(10)" aria-label="Tempo 10 BPM mas que el original">+10</button>
    <button class="tempoVal" onclick="tempoOriginal()" aria-label="Volver al tempo original en BPM">BPM</button>
    <button class="mixBtn" onclick="openMix()" aria-label="Abrir Mix: voz y pista por separado">Mix</button>
   </div>`;"""
rep(
    """   </div></div>`;
  paintRange($("#seek"));syncLyPlay();""",
    """   </div></div>""" + TEMPO_ROW + """
  paintRange($("#seek"));paintTempo();syncLyPlay();""",
)

# Fila de tempo en la pantalla de letra.
LY_ROW = """
    <div class="lyTempoRow">
     <span class="tLab">Tempo</span>
     <input type="range" id="lyTempoRange" min="40" max="180" step="1" value="40" oninput="setTempoBpm(this.value)" aria-label="Tempo en BPM sin cambiar el tono (pitch)">
     <button class="tempoVal" onclick="tempoOriginal()" aria-label="Volver al tempo original en BPM">BPM</button>
    </div></div></div>`;"""
rep(
    """     <button class="stroke ${repeat?"on":""}" onclick="repeat=!repeat;if(repeat)followAlbum=false;this.classList.toggle('on',repeat);renderPlayer()" aria-label="Repetir"><svg viewBox="0 0 24 24"><path d="M17 2l3 3-3 3M7 22l-3-3 3-3M20 5H8a4 4 0 0 0-4 4v1M4 19h12a4 4 0 0 0 4-4v-1"/></svg></button>
    </div></div></div>`;
  paintRange($("#lySeek"),true);syncLyPlay();syncLyric(true)}""",
    """     <button class="stroke ${repeat?"on":""}" onclick="repeat=!repeat;if(repeat)followAlbum=false;this.classList.toggle('on',repeat);renderPlayer()" aria-label="Repetir"><svg viewBox="0 0 24 24"><path d="M17 2l3 3-3 3M7 22l-3-3 3-3M20 5H8a4 4 0 0 0-4 4v1M4 19h12a4 4 0 0 0 4-4v-1"/></svg></button>
    </div>""" + LY_ROW + """
  paintRange($("#lySeek"),true);paintTempo();syncLyPlay();syncLyric(true)}""",
)

out = REPO / "tempo-prueba.html"
out.write_text(s, encoding="utf-8")
print(f"ok {out} {len(s)} bytes")
