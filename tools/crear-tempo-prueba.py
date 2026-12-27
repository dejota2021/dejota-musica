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
function applyTempo(){applyTempoTo(audio);applyTempoTo(mixVoz);
  /* La pista la ajusta el vigilante de sincronia (micro-velocidad)
     en el mismo instante; su defaultPlaybackRate si es el tempo. */
  if(mixPista){try{mixPista.preservesPitch=true}catch(e){}
    try{mixPista.webkitPreservesPitch=true}catch(e){}
    mixPista.defaultPlaybackRate=tempoRate()}
  if(typeof mixSyncTick==="function")mixSyncTick()}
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
  paintKnob();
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

/* ---------- Mix: voz y pista separadas, un solo reloj maestro ----------
   Separacion 100% MANUAL, cancion por cancion (Dejota, 27 dic 2026:
   "No hacerlo automaticamente. Yo selecciono cada una que necesite
   despues"): aqui nunca se pide una separacion; solo suenan los
   stems que el ya pidio desde el espacio MUSICA. Los stems se cargan
   SIEMPRE desde GitHub Pages (nada de audio pesado por Vercel), igual
   que el audio normal. Dos elementos sincronizados (la voz manda) con
   la ruedita de tempo en BPM en la misma ventana. Al cerrar Mix, la
   cancion principal retoma donde iba.
   El volumen de cada stem va por WebAudio (MediaElementSource ->
   GainNode -> destino), NUNCA por audio.volume: en iOS Safari es de
   solo lectura y los sliders eran decorativos en el iPhone (Dejota,
   27 dic 2026: "se sigue escuchando solo la original"). GitHub Pages
   sirve los stems con Access-Control-Allow-Origin: * (verificado) y
   los elementos llevan crossOrigin="anonymous", asi que WebAudio no
   los silencia por CORS. Al abrir Mix con la cancion sonando, la
   original se pausa y los stems toman el relevo en la misma
   posicion; si estaba en pausa, Mix queda en pausa en ese punto. */
let mixVoz=null,mixPista=null,mixPlaying=false,mixSyncTimer=null,mixTrackId=null;
let vozVol=100,pistaVol=100;
let mixCtx=null,vozGain=null,pistaGain=null,mixKeeper=null,mixResumeMain=false;
let mixStalled=null,mixHardResyncAt=0,mixShownDrift=0;
/* Reloj comun de la mezcla (27 dic 2026, Dejota: "el cambio de tempo
   de voz y pista separado crea conflicto, se desincronizan"): la voz
   manda y la pista la sigue con micro-velocidad (+-8% maximo, pitch
   conservado, sin cortes) revisada cada 100 ms. Corregir buscando
   (currentTime) hacia que la pista se trabara recargando y derivara
   mas. Solo con deriva >350 ms se pausa, se iguala y se reanuda
   juntos; si un stem se queda cargando, el otro se pausa. */
function mixSyncTick(){
  if(!mixVoz||!mixPista)return;
  const tempo=tempoRate();
  if(!mixPlaying||mixStalled){
    if(mixPista.playbackRate!==tempo)mixPista.playbackRate=tempo;
    return;
  }
  if(!audio.paused){ /* la principal arranco: Mix se pausa, nada doble */
    mixVoz.pause();mixPista.pause();
    if(mixKeeper)mixKeeper.pause();
    mixPlaying=false;mixResumeMain=false;paintMixPlay();return;
  }
  const drift=mixVoz.currentTime-mixPista.currentTime;
  const driftMs=Math.round(drift*1000);
  if(Math.abs(driftMs-mixShownDrift)>=3){
    mixShownDrift=driftMs;
    const el=$("#mixDrift");
    if(el)el.textContent="Sincronía voz/pista: "+(driftMs>0?"+":"")+driftMs+" ms";
  }
  if(Math.abs(drift)>0.35&&Date.now()-mixHardResyncAt>2000){
    mixHardResyncAt=Date.now();
    mixVoz.pause();mixPista.pause();
    mixPista.currentTime=mixVoz.currentTime;
    mixPista.playbackRate=tempo;
    Promise.all([mixVoz.play(),mixPista.play()]).catch(()=>{});
    return;
  }
  const factor=Math.abs(drift)<0.008?0:Math.max(-0.08,Math.min(0.08,drift*2));
  const rate=tempo*(1+factor);
  if(Math.abs(mixPista.playbackRate-rate)>0.001)mixPista.playbackRate=rate;
}
function mixWaiting(el){
  if(!mixPlaying||mixStalled)return;
  mixStalled=el;
  (el===mixVoz?mixPista:mixVoz).pause();
}
function mixCanPlay(el){
  if(mixStalled!==el||!mixPlaying)return;
  mixStalled=null;
  mixPista.currentTime=mixVoz.currentTime;
  mixPista.playbackRate=tempoRate();
  Promise.all([mixVoz.play(),mixPista.play()]).catch(()=>{});
}
function mixEls(){
  if(!mixVoz){mixVoz=new Audio();mixVoz.preload="auto";mixVoz.setAttribute("playsinline","");mixVoz.crossOrigin="anonymous";
    mixVoz.addEventListener("waiting",()=>mixWaiting(mixVoz));
    mixVoz.addEventListener("canplay",()=>mixCanPlay(mixVoz))}
  if(!mixPista){mixPista=new Audio();mixPista.preload="auto";mixPista.setAttribute("playsinline","");mixPista.crossOrigin="anonymous";
    mixPista.addEventListener("waiting",()=>mixWaiting(mixPista));
    mixPista.addEventListener("canplay",()=>mixCanPlay(mixPista))}
  return[mixVoz,mixPista];
}
function ensureMixGraph(){
  if(mixCtx)return mixCtx;
  if(!mixVoz||!mixPista)return null;
  const AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  try{
    mixCtx=new AC();
    vozGain=mixCtx.createGain();pistaGain=mixCtx.createGain();
    vozGain.gain.value=vozVol/100;pistaGain.gain.value=pistaVol/100;
    mixCtx.createMediaElementSource(mixVoz).connect(vozGain);
    mixCtx.createMediaElementSource(mixPista).connect(pistaGain);
    vozGain.connect(mixCtx.destination);
    pistaGain.connect(mixCtx.destination);
    return mixCtx;
  }catch(e){mixCtx=null;return null}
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
function pauseMix(){
  if(mixVoz)mixVoz.pause();
  if(mixPista)mixPista.pause();
  if(mixKeeper)mixKeeper.pause();
  mixPlaying=false;paintMixPlay();
}
async function startMix(){
  if(!mixVoz||!mixPista||mixPlaying)return;
  audio.pause();
  const audible=await resumeMixGraph();
  if(!audible){toast("Toca reproducir para escuchar voz y pista.");return}
  keeperEl().play().catch(()=>{});
  mixPista.currentTime=mixVoz.currentTime;
  applyTempo();applyMixVolumes();
  try{
    await Promise.all([mixVoz.play(),mixPista.play()]);
    mixPlaying=true;paintMixPlay();
  }catch(e){
    if(mixKeeper)mixKeeper.pause();
    toast("No se pudo reproducir la mezcla. Toca otra vez.");
  }
}
window.toggleMix=()=>{
  if(!mixVoz||!mixPista)return;
  if(mixPlaying){mixResumeMain=false;pauseMix();return}
  startMix();
};
window.seekMix=v=>{
  if(!mixVoz||!mixPista||!mixVoz.duration)return;
  const t=v/1000*mixVoz.duration;
  mixVoz.currentTime=t;mixPista.currentTime=t;
  mixSyncTick();
};
function stopMix(handBack){
  const resumeMain=mixPlaying||mixResumeMain;
  const pos=mixVoz?mixVoz.currentTime:0;
  if(mixVoz)mixVoz.pause();
  if(mixPista)mixPista.pause();
  if(mixKeeper)mixKeeper.pause();
  mixPlaying=false;mixResumeMain=false;
  if(mixSyncTimer){clearInterval(mixSyncTimer);mixSyncTimer=null}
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
  mixTrackId=t.id;
  p.hidden=false;
  p.onpointerdown=()=>{resumeMixGraph()};
  /* Grafo creado ya, dentro del toque que abre Mix: iOS deja el
     contexto corriendo solo si nace/resume con gesto del usuario. */
  mixEls();ensureMixGraph();resumeMixGraph();
  p.innerHTML=`<div class="mixCol">
   <div class="mixTop">
    <button class="down" onclick="closeMix()" aria-label="Cerrar Mix"><svg viewBox="0 0 24 24"><path d="M5 9l7 7 7-7"/></svg></button>
    <div><div class="mixTitle">Mix</div><div class="mixSub">Voz y pista por separado · tempo sin cambiar el tono</div></div>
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
  let ready=false;
  try{
    const r=await fetch(vozUrl,{method:"HEAD"});
    ready=r.ok;
  }catch(e){ready=false}
  if(String(mixTrackId)!==String(t.id)||p.hidden)return;
  const body=$("#mixBody");
  if(!ready){
    body.innerHTML=`<div class="mixEmpty"><b>Voz y pista aún sin separar</b>
     <p>Toca «Separar voz y pista» en el espacio MUSICA, en Mix,
     cuando quieras separarlas; quedan guardadas para esta canción y
     entran aquí al instante. Nada se separa solo. La reproducción
     normal no se toca.</p></div>
     <div class="knobWrap">
      <div class="knob" id="tempoKnob" role="slider" tabindex="0"
        aria-label="Ruedita de tempo en BPM sin cambiar el tono (pitch)"
        aria-valuemin="40" aria-valuemax="180"
        title="Gira para cambiar el tempo en BPM · doble toque: BPM original"></div>
      <div class="knobLab">TEMPO 40-180 BPM · SIN CAMBIAR EL TONO</div>
     </div>`;
    buildKnob();paintTempo();
    return;
  }
  const[voz,pista]=mixEls();
  ensureMixGraph();
  mixResumeMain=mainWasPlaying;
  voz.src=vozUrl;pista.src=pistaUrl;
  const startAt=audio.currentTime||0;
  let cued=false;
  const cueMix=()=>{
    if(cued||!voz.duration)return;
    cued=true;
    const from=mainWasPlaying?(audio.currentTime||0):startAt;
    const target=Math.min(from,Math.max(0,voz.duration-0.2));
    voz.currentTime=target;pista.currentTime=target;
    const dur=$("#mixDur");if(dur)dur.textContent=fmt(voz.duration);
    if(mainWasPlaying)startMix();
  };
  voz.addEventListener("loadedmetadata",function once(){
    voz.removeEventListener("loadedmetadata",once);
    cueMix();
  });
  if(voz.readyState>=1)cueMix();
  voz.ontimeupdate=()=>{
    const bar=$("#mixSeek"),cur=$("#mixCur");
    if(bar&&document.activeElement!==bar&&voz.duration){
      bar.value=Math.round(voz.currentTime/voz.duration*1000);paintRange(bar);
    }
    if(cur)cur.textContent=fmt(voz.currentTime);
  };
  voz.onended=()=>{
    mixPlaying=false;mixResumeMain=false;paintMixPlay();
    if(mixKeeper)mixKeeper.pause();
    voz.currentTime=0;pista.currentTime=0;
  };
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
   <div class="knobWrap">
    <div class="knob" id="tempoKnob" role="slider" tabindex="0"
      aria-label="Ruedita de tempo en BPM sin cambiar el tono (pitch)"
      aria-valuemin="40" aria-valuemax="180"
      title="Gira para cambiar el tempo en BPM · doble toque: BPM original"></div>
    <div class="knobLab">TEMPO 40-180 BPM · SIN CAMBIAR EL TONO</div>
   </div>
   <div class="mixProg"><span id="mixCur">${fmt(startAt)}</span>
    <input type="range" id="mixSeek" min="0" max="1000" value="0" oninput="seekMix(this.value)" aria-label="Progreso de la mezcla">
    <span id="mixDur">${fmt(t.durationSecs||0)}</span></div>
   <div class="mixPlay"><button id="mixPlayBtn" onclick="toggleMix()" aria-label="Reproducir o pausar la mezcla"></button></div>
   <p class="mixNote">Voz y pista separadas y guardadas para esta canción. Al cerrar Mix, la canción sigue donde iba.</p>
   <p class="mixNote" id="mixDrift" role="status">Sincronía voz/pista: 0 ms</p>`;
  buildKnob();
  applyTempo();applyMixVolumes();paintMixPlay();paintTempo();
  if(mixSyncTimer)clearInterval(mixSyncTimer);
  mixSyncTimer=setInterval(mixSyncTick,100);
};

/* Ruedita de tempo en BPM: dial circular con inercia, rango duro
   40-180, marca en el BPM original y centro con el BPM nuevo exacto
   ("Original X -> Ahora Y BPM" en vivo). Doble toque: original. */
function paintKnob(){
  const knob=$("#tempoKnob");
  if(!knob)return;
  const s=syncTempoTrack();
  const shown=s.target==null?s.original:s.target;
  const angle=shown==null?-135:-135+(shown-BPM_MIN)/(BPM_MAX-BPM_MIN)*270;
  const needle=knob.querySelector(".needle");
  if(needle)needle.style.transform=`translate(-50%,-50%) rotate(${angle}deg) translateY(-52px)`;
  knob.querySelectorAll(".tick").forEach((tick,i)=>{
    const tickBpm=BPM_MIN+i*10;
    tick.classList.toggle("active",shown!=null&&tickBpm<=shown);
    tick.classList.toggle("center",s.original!=null&&tickBpm===s.original);
  });
  const v=knob.querySelector(".readout .v");
  const pctEl=knob.querySelector(".readout .p");
  if(v){
    v.textContent=shown==null?"--":String(shown);
    v.classList.toggle("on",s.target!=null&&s.target!==s.original);
  }
  if(pctEl)pctEl.textContent=s.original!=null&&s.target!=null
    ?"BPM · Original "+s.original+" \u2192 Ahora "+s.target+" BPM"
    :"Analizando BPM\u2026";
  if(shown!=null)knob.setAttribute("aria-valuenow",String(shown));
  knob.setAttribute("aria-valuetext",s.original!=null&&s.target!=null
    ?"Original "+s.original+" BPM, ahora "+s.target+" BPM":"Analizando BPM");
}
function buildKnob(){
  const knob=$("#tempoKnob");
  if(!knob||knob.dataset.built)return;
  knob.dataset.built="1";
  let html="";
  for(let i=0;i<15;i++){
    const tickBpm=BPM_MIN+i*10;
    html+=`<span class="tick" style="width:2px;height:9px;transform:translate(-50%,-50%) rotate(${-135+(tickBpm-BPM_MIN)/(BPM_MAX-BPM_MIN)*270}deg) translateY(-76px)"></span>`;
  }
  html+=`<span class="face"></span><span class="needle"></span>
   <span class="readout"><span class="v"></span><span class="p"></span></span>`;
  knob.innerHTML=html;
  let drag=null,inertia=null;
  const stopInertia=()=>{if(inertia)cancelAnimationFrame(inertia);inertia=null};
  const angleOf=e=>{
    const r=knob.getBoundingClientRect();
    return Math.atan2(e.clientY-(r.top+r.height/2),e.clientX-(r.left+r.width/2))*180/Math.PI;
  };
  knob.addEventListener("pointerdown",e=>{
    const s=syncTempoTrack();
    if(s.target==null)return;
    stopInertia();
    knob.setPointerCapture(e.pointerId);
    drag={last:angleOf(e),bpm:s.target,vel:0,at:performance.now()};
  });
  knob.addEventListener("pointermove",e=>{
    if(!drag)return;
    const angle=angleOf(e);
    let delta=angle-drag.last;
    if(delta>180)delta-=360;
    if(delta<-180)delta+=360;
    drag.last=angle;
    const now=performance.now(),dt=Math.max(1,now-drag.at);
    drag.at=now;
    const next=clampBpm(drag.bpm+delta/270*(BPM_MAX-BPM_MIN));
    drag.vel=(next-drag.bpm)/dt*1000;
    drag.bpm=next;
    setTempoBpm(next);
  });
  const release=()=>{
    if(!drag)return;
    let vel=drag.vel,current=drag.bpm;
    drag=null;
    const settle=()=>{
      const s=syncTempoTrack();
      if(s.original!=null&&Math.abs(current-s.original)<=1)setTempoBpm(s.original);
    };
    if(Math.abs(vel)<8){settle();return}
    let last=performance.now();
    const step=now=>{
      const dt=Math.min(50,now-last)/1000;
      last=now;
      current=clampBpm(current+vel*dt);
      vel*=Math.pow(0.02,dt);
      setTempoBpm(current);
      if(Math.abs(vel)>2&&current>BPM_MIN&&current<BPM_MAX)inertia=requestAnimationFrame(step);
      else{inertia=null;settle()}
    };
    inertia=requestAnimationFrame(step);
  };
  knob.addEventListener("pointerup",release);
  knob.addEventListener("pointercancel",release);
  knob.addEventListener("dblclick",()=>{stopInertia();tempoOriginal()});
  knob.addEventListener("wheel",e=>{
    e.preventDefault();stopInertia();
    const s=syncTempoTrack();
    if(s.target!=null)setTempoBpm(s.target+(e.deltaY<0?1:-1));
  },{passive:false});
  knob.addEventListener("keydown",e=>{
    const s=syncTempoTrack();
    if(s.target==null)return;
    if(e.key==="ArrowUp"||e.key==="ArrowRight"){e.preventDefault();setTempoBpm(s.target+1)}
    else if(e.key==="ArrowDown"||e.key==="ArrowLeft"){e.preventDefault();setTempoBpm(s.target-1)}
    else if(e.key==="Home"){e.preventDefault();tempoOriginal()}
  });
  paintKnob();
}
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
