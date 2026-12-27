#!/usr/bin/env python3
"""Genera tempo-prueba.html desde index.html (prueba 27 dic 2026).

La versión de prueba vive en su propia ruta para no pisar
play.dejota.art ni /espacio: misma página interna con PIN, mismos
datos y audio, más el control de tempo sin cambio de pitch y la
pestaña Mix (voz/pista separadas con MDX-Net en la computadora de
PATRICIA, stems ligeros en audio/stems/). Nada de esto va a Vercel
sin el «va para vercel» de Dejota.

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
.knob .readout .p{margin-top:5px;font-size:11px;font-weight:600;color:var(--dim);font-variant-numeric:tabular-nums}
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
/* ---------- Tempo sin cambio de pitch + Mix (prueba 27 dic 2026) ----------
   preservesPitch (webkit/moz en navegadores viejos) estira o comprime
   el tiempo conservando el tono: nada de chipmunk ni voz grave.
   Rango 0.50x-1.50x, se mantiene al cambiar de canción y queda
   guardado en este navegador. La posición real (currentTime) manda,
   así la letra sincronizada y el progreso siguen el tempo solos. */
let tempo=(()=>{try{const v=parseFloat(localStorage.getItem("dejota-tempo"));return isFinite(v)?Math.min(1.5,Math.max(0.5,Math.round(v*100)/100)):1}catch(e){return 1}})();
function applyTempoTo(el){
  if(!el)return;
  try{el.preservesPitch=true}catch(e){}
  try{el.webkitPreservesPitch=true}catch(e){}
  try{el.mozPreservesPitch=true}catch(e){}
  el.defaultPlaybackRate=tempo;
  if(el.playbackRate!==tempo)el.playbackRate=tempo;
}
function applyTempo(){applyTempoTo(audio);applyTempoTo(mixVoz);applyTempoTo(mixPista)}
function paintTempo(){
  const pct=(tempo-0.5)*100;
  [["#tempoRange",false],["#lyTempoRange",true]].forEach(([sel,light])=>{
    const el=$(sel);if(!el)return;
    if(document.activeElement!==el)el.value=Math.round(tempo*100);
    el.style.background=`linear-gradient(90deg,${light?"#fff":"var(--accent)"} ${pct}%,${light?"rgba(255,255,255,.3)":"var(--border)"} ${pct}%)`;
  });
  document.querySelectorAll(".tempoVal").forEach(el=>{
    el.textContent=tempo.toFixed(2)+"×";
    el.classList.toggle("on",tempo!==1);
  });
  document.querySelectorAll(".tempoChip").forEach(el=>{
    el.classList.toggle("on",Math.abs(parseFloat(el.dataset.tempo)-tempo)<0.001);
  });
  paintKnob();
}
window.setTempo=v=>{
  tempo=Math.min(1.5,Math.max(0.5,Math.round(parseFloat(v)*100)/100||1));
  try{localStorage.setItem("dejota-tempo",String(tempo))}catch(e){}
  applyTempo();paintTempo();
};
audio.addEventListener("loadedmetadata",applyTempo);

/* ---------- Mix: voz y pista separadas, un solo reloj maestro ----------
   Los stems los separa MDX-Net en la computadora de PATRICIA bajo
   demanda y quedan ligeros en audio/stems/<id>-voz.m4a y -pista.m4a.
   Aquí suenan en dos elementos sincronizados (la voz manda, la pista
   se realinea si se desfasa) con la ruedita de tempo en la misma
   ventana. Al cerrar Mix, la canción principal retoma donde iba. */
let mixVoz=null,mixPista=null,mixPlaying=false,mixSyncTimer=null,mixTrackId=null;
let vozVol=100,pistaVol=100;
function mixEls(){
  if(!mixVoz){mixVoz=new Audio();mixVoz.preload="auto";mixVoz.setAttribute("playsinline","")}
  if(!mixPista){mixPista=new Audio();mixPista.preload="auto";mixPista.setAttribute("playsinline","")}
  return[mixVoz,mixPista];
}
function applyMixVolumes(){
  if(mixVoz)mixVoz.volume=vozVol/100;
  if(mixPista)mixPista.volume=pistaVol/100;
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
window.toggleMix=()=>{
  if(!mixVoz||!mixPista)return;
  if(mixPlaying){
    mixVoz.pause();mixPista.pause();mixPlaying=false;paintMixPlay();return;
  }
  audio.pause();
  mixPista.currentTime=mixVoz.currentTime;
  applyTempo();applyMixVolumes();
  Promise.all([mixVoz.play(),mixPista.play()])
    .then(()=>{mixPlaying=true;paintMixPlay()})
    .catch(()=>toast("No se pudo reproducir la mezcla. Toca otra vez."));
};
window.seekMix=v=>{
  if(!mixVoz||!mixPista||!mixVoz.duration)return;
  const t=v/1000*mixVoz.duration;
  mixVoz.currentTime=t;mixPista.currentTime=t;
};
function stopMix(handBack){
  const wasPlaying=mixPlaying;
  const pos=mixVoz?mixVoz.currentTime:0;
  if(mixVoz)mixVoz.pause();
  if(mixPista)mixPista.pause();
  mixPlaying=false;
  if(mixSyncTimer){clearInterval(mixSyncTimer);mixSyncTimer=null}
  if(handBack&&mixTrackId!=null&&String(mixTrackId)===String(currentId)){
    if(audio.duration)audio.currentTime=Math.min(pos,audio.duration);
    if(wasPlaying)audio.play().catch(()=>{});
  }
  mixTrackId=null;
}
window.closeMix=()=>{stopMix(true);$("#mixPanel").hidden=true};
window.openMix=async()=>{
  const t=trackById(currentId);
  if(!t){toast("Elige una canción primero");return}
  const a=albumById(t.albumId),p=$("#mixPanel");
  stopMix(false);
  mixTrackId=t.id;
  p.hidden=false;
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
  const vozUrl="audio/stems/"+t.id+"-voz.m4a";
  const pistaUrl="audio/stems/"+t.id+"-pista.m4a";
  let ready=false;
  try{
    const r=await fetch(vozUrl,{method:"HEAD"});
    ready=r.ok;
  }catch(e){ready=false}
  if(String(mixTrackId)!==String(t.id)||p.hidden)return;
  const body=$("#mixBody");
  if(!ready){
    body.innerHTML=`<div class="mixEmpty"><b>Voz y pista aún sin separar</b>
     <p>Se separan una sola vez en la computadora de PATRICIA y quedan
     guardadas para esta canción. Pídela desde el espacio MUSICA, en
     Mix, y al terminar entra aquí al instante. La reproducción normal
     no se toca.</p></div>`;
    return;
  }
  const[voz,pista]=mixEls();
  voz.src=vozUrl;pista.src=pistaUrl;
  const startAt=audio.currentTime||0;
  voz.addEventListener("loadedmetadata",function once(){
    voz.removeEventListener("loadedmetadata",once);
    if(voz.duration){
      const target=Math.min(startAt,Math.max(0,voz.duration-0.2));
      voz.currentTime=target;pista.currentTime=target;
      const dur=$("#mixDur");if(dur)dur.textContent=fmt(voz.duration);
    }
  });
  voz.ontimeupdate=()=>{
    const bar=$("#mixSeek"),cur=$("#mixCur");
    if(bar&&document.activeElement!==bar&&voz.duration){
      bar.value=Math.round(voz.currentTime/voz.duration*1000);paintRange(bar);
    }
    if(cur)cur.textContent=fmt(voz.currentTime);
  };
  voz.onended=()=>{
    mixPlaying=false;paintMixPlay();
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
      aria-label="Ruedita de tempo sin cambiar el tono (pitch)"
      aria-valuemin="0.5" aria-valuemax="1.5" aria-valuenow="${tempo}"
      title="Gira para cambiar el tempo · doble toque: 1.00×"></div>
    <div class="knobLab">TEMPO · SIN CAMBIAR EL TONO</div>
   </div>
   <div class="mixProg"><span id="mixCur">${fmt(startAt)}</span>
    <input type="range" id="mixSeek" min="0" max="1000" value="0" oninput="seekMix(this.value)" aria-label="Progreso de la mezcla">
    <span id="mixDur">${fmt(t.durationSecs||0)}</span></div>
   <div class="mixPlay"><button id="mixPlayBtn" onclick="toggleMix()" aria-label="Reproducir o pausar la mezcla"></button></div>
   <p class="mixNote">Voz y pista separadas automáticamente. Al cerrar Mix, la canción sigue donde iba.</p>`;
  buildKnob();
  applyTempo();applyMixVolumes();paintMixPlay();paintTempo();
  if(mixSyncTimer)clearInterval(mixSyncTimer);
  mixSyncTimer=setInterval(()=>{
    if(!mixPlaying||!mixVoz||!mixPista)return;
    if(!audio.paused){ /* la principal arrancó: Mix se pausa, nada doble */
      mixVoz.pause();mixPista.pause();mixPlaying=false;paintMixPlay();return;
    }
    if(Math.abs(mixVoz.currentTime-mixPista.currentTime)>0.08)
      mixPista.currentTime=mixVoz.currentTime;
  },500);
};

/* Ruedita de tempo: dial circular con inercia, centro en 1.00x. */
function paintKnob(){
  const knob=$("#tempoKnob");
  if(!knob)return;
  const angle=-135+(tempo-0.5)*270;
  const needle=knob.querySelector(".needle");
  if(needle)needle.style.transform=`translate(-50%,-50%) rotate(${angle}deg) translateY(-52px)`;
  knob.querySelectorAll(".tick").forEach((tick,i)=>{
    const tickAngle=-135+i*27;
    tick.classList.toggle("active",
      (tempo>=1&&tickAngle>=0&&tickAngle<=angle)||
      (tempo<1&&tickAngle<=0&&tickAngle>=angle));
  });
  const v=knob.querySelector(".readout .v");
  const pctEl=knob.querySelector(".readout .p");
  const pct=Math.round((tempo-1)*100);
  if(v){v.textContent=tempo.toFixed(2)+"×";v.classList.toggle("on",tempo!==1)}
  if(pctEl)pctEl.textContent=pct===0?"tempo normal":(pct>0?"+":"")+pct+"% velocidad";
  knob.setAttribute("aria-valuenow",String(tempo));
}
function buildKnob(){
  const knob=$("#tempoKnob");
  if(!knob||knob.dataset.built)return;
  knob.dataset.built="1";
  let html="";
  for(let i=0;i<11;i++){
    const center=i===5;
    html+=`<span class="tick${center?" center":""}" style="width:${center?3:2}px;height:${center?13:9}px;transform:translate(-50%,-50%) rotate(${-135+i*27}deg) translateY(-76px)"></span>`;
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
    stopInertia();
    knob.setPointerCapture(e.pointerId);
    drag={last:angleOf(e),tempo:tempo,vel:0,at:performance.now()};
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
    const next=Math.min(1.5,Math.max(0.5,drag.tempo+delta/270));
    drag.vel=(next-drag.tempo)/dt*1000;
    drag.tempo=next;
    setTempo(next);
  });
  const release=()=>{
    if(!drag)return;
    let vel=drag.vel,current=drag.tempo;
    drag=null;
    const settle=()=>{if(Math.abs(current-1)<0.008)setTempo(1)};
    if(Math.abs(vel)<0.08){settle();return}
    let last=performance.now();
    const step=now=>{
      const dt=Math.min(50,now-last)/1000;
      last=now;
      current=Math.min(1.5,Math.max(0.5,current+vel*dt));
      vel*=Math.pow(0.02,dt);
      setTempo(current);
      if(Math.abs(vel)>0.02&&current>0.5&&current<1.5)inertia=requestAnimationFrame(step);
      else{inertia=null;settle()}
    };
    inertia=requestAnimationFrame(step);
  };
  knob.addEventListener("pointerup",release);
  knob.addEventListener("pointercancel",release);
  knob.addEventListener("dblclick",()=>{stopInertia();setTempo(1)});
  knob.addEventListener("wheel",e=>{
    e.preventDefault();stopInertia();
    setTempo(tempo+(e.deltaY<0?0.01:-0.01));
  },{passive:false});
  knob.addEventListener("keydown",e=>{
    if(e.key==="ArrowUp"||e.key==="ArrowRight"){e.preventDefault();setTempo(tempo+0.01)}
    else if(e.key==="ArrowDown"||e.key==="ArrowLeft"){e.preventDefault();setTempo(tempo-0.01)}
    else if(e.key==="Home"){e.preventDefault();setTempo(1)}
  });
  paintKnob();
}
applyTempo();
"""
rep('const audio=$("#audio");', 'const audio=$("#audio");' + JS)

# Reafirmar el tempo antes de cada play de canción nueva.
rep(
    "  audio.play().catch(()=>{});\n  if(view.name===",
    "  applyTempo();audio.play().catch(()=>{});\n  if(view.name===",
)

# Fila de tempo + botón Mix en el reproductor flotante.
TEMPO_ROW = """
   <div class="tempoRow">
    <span class="tLab">Tempo</span><span class="tNote">sin cambiar el tono</span>
    <input type="range" id="tempoRange" min="50" max="150" step="1" value="${Math.round(tempo*100)}" oninput="setTempo(this.value/100)" aria-label="Tempo sin cambiar el tono (pitch)">
    <button class="tempoChip" data-tempo="0.75" onclick="setTempo(0.75)" aria-label="Tempo 0.75 por">0.75×</button>
    <button class="tempoChip" data-tempo="1.25" onclick="setTempo(1.25)" aria-label="Tempo 1.25 por">1.25×</button>
    <button class="tempoVal" onclick="setTempo(1)" aria-label="Volver el tempo a 1.00 por">${tempo.toFixed(2)}×</button>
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
     <input type="range" id="lyTempoRange" min="50" max="150" step="1" value="${Math.round(tempo*100)}" oninput="setTempo(this.value/100)" aria-label="Tempo sin cambiar el tono (pitch)">
     <button class="tempoVal" onclick="setTempo(1)" aria-label="Volver el tempo a 1.00 por">${tempo.toFixed(2)}×</button>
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
