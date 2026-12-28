// Shim página música: TODO EN VIVO DESDE EL BACKEND (25 dic 2026,
// Dejota eligió esta opción: «segundos»). El snapshot data.js (espejo)
// solo pinta el primer instante y sirve de respaldo sin conexión; en
// cuanto el backend responde, biblioteca, orden, fotos, letras y notas
// mandan desde ahí, sin esperar espejo ni redespliegue.
// Vivo: https://dejota-musica.vercel.app/api (JSON liviano, CORS abierto,
// mismo PIN de siempre capturado de las llamadas de la propia página).
// Sondeo inteligente (26 dic 2026, KV al 90%): al abrir, volver a la
// pestaña, enfocar, recuperar conexión, dar play y respaldo cada 45 s
// solo con la pestaña visible. Si cambió biblioteca
// (orden, fotos coverKey, canciones nuevas/borradas), notas/comentarios
// con check o letras, se actualiza D y se dispara "musica-data"; la
// página re-renderiza sin tocar el <audio> (no corta la reproducción).
// Si el vivo falla o viene vacío/viejo, se sigue con data.js tal cual.
// Audio NUNCA por Vercel: m4a ligero del propio origen (GitHub Pages);
// en origen vercel.app, Drive directo; /api/audio solo redirige 302 a
// GitHub Pages. Portadas: miniatura Drive; si el coverKey vivo es más
// nuevo que el del espejo, /api/cover?v=coverKey (imagen liviana,
// caché immutable) para que la foto cambie al instante.
(function(){
var D=window.__DATA||{};
var LIVE="https://dejota-musica.vercel.app";
var realFetch=window.fetch.bind(window);
var drive=id=>"https://drive.usercontent.google.com/download?id="+encodeURIComponent(id)+"&export=media";
var __base=(function(){try{return new URL(".",document.currentScript.src).href}catch(e){return ""}})();
var __enVercel=/(\.vercel\.app|^play\.dejota\.art)$/.test(location.hostname);
var snapshotTrackSig={};
function trackSig(t){return t?String(t.sizeBytes||"")+":"+(t.version||1):""}
function snapshotSigs(lib){var m={};((lib&&lib.tracks)||[]).forEach(function(t){
  if(t&&t.id!=null)m[String(t.id)]=trackSig(t)});return m}
snapshotTrackSig=snapshotSigs(D.library);
function vQuery(t){
  // ?v=tamaño-versión (26 dic 2026): sin esto el iPhone servía de su
  // caché la versión anterior de «UN MUNDO PA LOS 2» aunque la fila ya
  // decía Versión 3. GitHub Pages/jsDelivr/raw ignoran la query y
  // sirven el archivo; la clave de caché cambia con cada versión.
  return t&&typeof t==="object"&&t.sizeBytes
    ?"?v="+encodeURIComponent(t.sizeBytes+"-"+(t.version||1)):""}
function githubAudio(id,t){
  // Primario GitHub Pages (Fastly, 206 + CORS verificados 25 dic 2026):
  // jsDelivr quedaba lento/pegado en el navegador de Dejota y la música
  // «no cargaba» aunque el archivo existía. jsDelivr/raw/backend quedan
  // como cadena de respaldo automática (ver __audioFallback y watchdog).
  // Siempre absoluto a GitHub Pages: en musica.dejota.art el mismo
  // origen quedaba atrapado por la caché/SW viejo y solo sonaba lo
  // guardado offline (25 dic 2026).
  return "https://dejota2021.github.io/dejota-musica/audio/"+
    encodeURIComponent(id)+".m4a"+vQuery(t)}
function backendAudio(t){
  var id=t&&typeof t==="object"?t.id:t;
  var v=t&&typeof t==="object"&&t.sizeBytes?t.sizeBytes+"-"+(t.version||1):"";
  return LIVE+"/api/audio?id="+encodeURIComponent(id)+(v?"&v="+encodeURIComponent(v):"")}
window.__audioSrc=function(t){
  var id=t&&typeof t==="object"?t.id:t;
  // Guardada offline: suena de la copia completa en este equipo
  // (sw.js sirve /api/audio desde caché, también en modo avión).
  if(t&&typeof t==="object"&&window.OfflineMusic&&OfflineMusic.isSaved(t))
    return OfflineMusic.canonicalUrl(t);
  // Ya espejada en GitHub con ESTA versión: gratis, sin Usage. Nueva o
  // versión cambiada (aún sin espejo): backend en vivo, suena ya en vez
  // de 404 y saltar a la siguiente (Barboza, 25 dic 2026).
  var espejada=t&&typeof t==="object"&&D.audio&&D.audio[String(id)]&&
    snapshotTrackSig[String(id)]===trackSig(t);
  return espejada?githubAudio(id,t):backendAudio(t)};
window.__audioFallback=function(t,src){
  var id=t&&typeof t==="object"?t.id:t;
  // Cadena completa, nunca un solo intento: Pages -> jsDelivr -> raw ->
  // backend -> Pages. Cada error/atasco avanza al siguiente eslabón.
  src=String(src||"");
  if(src.indexOf("dejota2021.github.io")>-1)
    return "https://cdn.jsdelivr.net/gh/dejota2021/dejota-musica@main/audio/"+
      encodeURIComponent(id)+".m4a"+vQuery(t);
  if(src.indexOf("cdn.jsdelivr.net")>-1)
    return "https://raw.githubusercontent.com/dejota2021/dejota-musica/main/audio/"+
      encodeURIComponent(id)+".m4a"+vQuery(t);
  if(src.indexOf("raw.githubusercontent.com")>-1)
    return backendAudio(t);
  if(src.indexOf("/api/audio")>-1)
    return githubAudio(id,t);
  return githubAudio(id,t)};
/* Watchdog de reproducción (25 dic 2026, «no carga la música»): si el
   <audio> queda pegado cargando sin avanzar, se cambia solo de CDN y se
   reintenta, sin que Dejota tenga que recargar. La página ya maneja el
   primer error; esto cubre el atasco silencioso y errores posteriores. */
(function(){
  var lastSrc="",lastTime=-1,stuckSince=0,tries={};
  function avanzar(audio){
    var src=audio.dataset.src||audio.src||"";
    var m=src.match(/audio\/(\d+)\.m4a/)||src.match(/[?&]id=(\d+)/);
    if(!m)return false;
    var id=m[1];
    tries[id]=(tries[id]||0)+1;
    if(tries[id]>4)return false;
    var next=window.__audioFallback({id:id},src);
    if(!next||next===src)return false;
    var at=audio.currentTime||0;
    audio.dataset.src=next;audio.dataset.fallback="1";
    audio.src=next;
    if(at>1)audio.addEventListener("loadedmetadata",function once(){
      audio.removeEventListener("loadedmetadata",once);
      try{audio.currentTime=Math.min(at,audio.duration||at)}catch(e){}
    });
    audio.play().catch(function(){});
    lastSrc=next;lastTime=-1;stuckSince=Date.now();
    return true;
  }
  document.addEventListener("error",function(e){
    var a=e.target;
    if(!a||a.tagName!=="AUDIO")return;
    // La página maneja el primer error (dataset.fallback aún vacío);
    // si ya lo intentó y sigue fallando, avanzamos la cadena aquí.
    if(a.dataset.fallback==="1")setTimeout(function(){avanzar(a)},50);
  },true);
  setInterval(function(){
    var a=document.getElementById("audio");
    if(!a||a.paused||a.ended||!a.src)return;
    var src=a.dataset.src||a.src;
    if(src!==lastSrc){lastSrc=src;lastTime=a.currentTime;stuckSince=Date.now();return}
    if(a.currentTime>lastTime+0.05){
      lastTime=a.currentTime;stuckSince=Date.now();
      var mm=src.match(/audio\/(\d+)\.m4a/)||src.match(/[?&]id=(\d+)/);
      if(mm)delete tries[mm[1]];
      return}
    if(Date.now()-stuckSince>6000){stuckSince=Date.now();avanzar(a)}
  },1000);
})();
var __fallbackCover=(function(){try{return new URL("assets/portada.jpg",document.currentScript.src).href}catch(e){return "assets/portada.jpg"}})();
var snapshotCoverKeys={},liveCoverKeys={};
function coverKeysDe(lib){var m={};((lib&&lib.albums)||[]).forEach(function(a){
  if(a&&a.id!=null&&a.coverKey)m[String(a.id)]=a.coverKey});return m}
snapshotCoverKeys=coverKeysDe(D.library);
window.__coverSrc=function(key){
  var k=String(key),lv=liveCoverKeys[k];
  // Foto viva del backend apenas se conoce su coverKey: cambiar la
  // portada en el espacio se ve en la página en el siguiente sondeo,
  // sin esperar a que el espejo copie la foto a Drive/GitHub.
  if(lv)return LIVE+"/api/cover?albumId="+encodeURIComponent(k)+"&v="+encodeURIComponent(lv);
  var f=(D.covers||{})[k];
  if(f)return "https://drive.google.com/thumbnail?id="+encodeURIComponent(f)+"&sz=w512";
  return __fallbackCover};
function json(obj,status){return new Response(JSON.stringify(obj),{status:status||200,headers:{"Content-Type":"application/json"}})}
/* Notas: la base es el espejo/vivo fresco (lo borrado desaparece y nunca
   se reincorpora); en este navegador solo se guarda el diff local de lo
   que no se pudo mandar al vivo: añadidas aquí, checks y borradas aquí. */
var NKEY="musica_notas_diff_v2";
function notaDiff(){try{var v=JSON.parse(localStorage.getItem(NKEY)||"null");
  if(v&&typeof v==="object")return{added:Array.isArray(v.added)?v.added:[],
    done:v.done||{},deleted:Array.isArray(v.deleted)?v.deleted:[]}}catch(e){}
  return{added:[],done:{},deleted:[]}}
function saveDiff(d){try{localStorage.setItem(NKEY,JSON.stringify(d))}catch(e){}}
function notasLocal(){
  var d=notaDiff(),del={},out=[];
  d.deleted.forEach(function(id){del[String(id)]=1});
  (D.notas||[]).forEach(function(n){if(del[String(n.id)])return;
    var c=Object.assign({},n);
    if(Object.prototype.hasOwnProperty.call(d.done,String(n.id)))c.done=!!d.done[String(n.id)];
    out.push(c)});
  d.added.forEach(function(n){if(!del[String(n.id)])out.push(Object.assign({},n))});
  return out}
function notaLocalOp(body){
  var d=notaDiff(),op=body.op||body.action||"";
  if(op==="add"||body.text){d.added.push({id:"n"+Date.now(),trackId:body.trackId,
    author:body.author||"",text:body.text||"",done:false,createdAt:Date.now()})}
  else if(op==="toggle"||body.id&&body.done!==undefined){
    var i=d.added.findIndex(function(n){return String(n.id)===String(body.id)});
    if(i>=0)d.added[i].done=!!body.done;else d.done[String(body.id)]=!!body.done}
  else if(op==="delete"||body.id){
    d.added=d.added.filter(function(n){return String(n.id)!==String(body.id)});
    if(d.deleted.indexOf(String(body.id))<0)d.deleted.push(String(body.id));
    delete d.done[String(body.id)]}
  saveDiff(d);return notasLocal()}
/* ---------- estado vivo ---------- */
var lastPin="",mode=null,albumSlugSeen="2027-mood",enlaceSeen="";
var liveLibUpdatedAt=0,liveNotasUpdatedAt=0,liveAplicado=false,libAplicada=false,vivoResponde=false,liveColoresAplicado=false;
var snapshotNotas=(D.notas||[]).slice();
function notasMaxTs(notas){var m=0;(notas||[]).forEach(function(n){
  m=Math.max(m,Number(n.updatedAt||n.createdAt||0))});return m}
var baseNotasTs=notasMaxTs(D.notas);
function libSig(lib){if(!lib)return"";
  return JSON.stringify({a:lib.albums||[],t:lib.tracks||[],p:lib.playlists||[]})}
var __sig=JSON.stringify({l:libSig(D.library),n:D.notas||[],c:D.colores||[],y:D.lyrics||{},al:D.albums||{}});
function quizaDespachar(){
  var sig=JSON.stringify({l:libSig(D.library),n:D.notas||[],c:D.colores||[],y:D.lyrics||{},al:D.albums||{}});
  if(sig!==__sig){__sig=sig;window.__DATA=D;
    document.dispatchEvent(new Event("musica-data"));return true}
  return false}
function aplicarNotas(notas,updatedAt){
  if(!Array.isArray(notas))return;
  var ts=Number(updatedAt||0);
  // Almacén vivo vacío/viejo no pisa el espejo: solo manda si su documento
  // es al menos tan nuevo como la nota más nueva del snapshot.
  if(ts&&ts<baseNotasTs)return;
  if(!ts&&liveAplicado)return;
  if(!ts&&!(notas.length)&&baseNotasTs)return;
  if(libAplicada){D.notas=notas}
  else{ // transición: el vivo aún no tiene la biblioteca del espacio;
    // se fusiona con el espejo para no esconder notas existentes.
    var ids={};notas.forEach(function(n){ids[String(n.id)]=1});
    D.notas=notas.concat(snapshotNotas.filter(function(n){
      return !ids[String(n.id)]}))}
  if(ts){liveNotasUpdatedAt=Math.max(liveNotasUpdatedAt,ts);baseNotasTs=Math.max(baseNotasTs,ts)}
  liveAplicado=true}
function fusionarLetras(vivas){
  // La letra viva manda; el snapshot solo rellena una lista que el
  // backend aún no tenga (respaldo), nunca pisa progreso ni edición.
  if(!vivas||!Array.isArray(vivas.tracks))return D.lyrics;
  var porId={},out=[];
  vivas.tracks.forEach(function(t){if(t&&t.id!=null){porId[String(t.id)]=1;out.push(t)}});
  ((D.lyrics||{}).tracks||[]).forEach(function(t){
    if(t&&t.id!=null&&!porId[String(t.id)]&&(t.lines||[]).length)out.push(t)});
  return {tracks:out}}
function fusionarStems(tracks){
  /* hasStems (28 dic 2026): si el vivo no lo trae, se hereda del espejo
     solo si es la MISMA versión exacta (tamaño+versión); versión nueva
     sin stems confirmados = sin puntico y Mix no usa stems viejos. */
  var snap={};(((D.library||{}).tracks)||[]).forEach(function(t){
    if(t&&t.id!=null)snap[String(t.id)]=t});
  (tracks||[]).forEach(function(t){
    if(!t||t.id==null||typeof t.hasStems==="boolean")return;
    var p=snap[String(t.id)];
    t.hasStems=!!(p&&p.hasStems&&trackSig(p)===trackSig(t))});
  return tracks}
function aplicarEspacio(d){
  if(!d||typeof d!=="object")return;
  var lib=d.library;
  if(lib)fusionarStems(lib.tracks);
  if(lib&&((lib.albums||[]).length||(lib.tracks||[]).length)){
    var upd=Number(lib.updatedAt||0),cur=Number((D.library||{}).updatedAt||0);
    // Backend en vivo = fuente de verdad. Antes se rechazaba si el
    // espejo traía un updatedAt mayor y la página quedaba con la foto
    // y el orden viejos («sigue sin actualizar imagen», 25 dic 2026).
    if(libSig(lib)!==libSig(D.library)&&upd<=cur)
      lib=Object.assign({},lib,{updatedAt:cur+1});
    D.library=lib;libAplicada=true;liveLibUpdatedAt=Math.max(liveLibUpdatedAt,upd);
    liveCoverKeys=Object.assign({},liveCoverKeys,coverKeysDe(lib));
    liveAplicado=true}
  if(d.lyrics&&Array.isArray(d.lyrics.tracks))D.lyrics=fusionarLetras(d.lyrics);
  // Colores de prioridad del vivo (28 dic 2026): antes se perdían aquí
  // y gh/play nunca reflejaba el color puesto en el espacio.
  if(Array.isArray(d.colores)){D.colores=d.colores;liveColoresAplicado=true}
  aplicarNotas(d.notas,d.notasUpdatedAt);
  quizaDespachar()}
function aplicarAlbum(slug,album){
  if(!album||!Array.isArray(album.tracks))return;
  fusionarStems(album.tracks);
  if(!(album.tracks.length)&&((D.albums||{})[slug]||{}).tracks&&D.albums[slug].tracks.length)return;
  D.albums=D.albums||{};D.albums[slug]=album;
  if(album.coverAlbumId!=null&&album.coverKey)
    liveCoverKeys[String(album.coverAlbumId)]=album.coverKey;
  liveAplicado=true;quizaDespachar()}
/* Migración del diff local: anotaciones hechas en la página cuando el
   vivo no respondía (p. ej. «ANOTACION DE PRUEBA» antes de existir el
   backend) se suben solas al vivo en cuanto responde, y salen del diff
   solo cuando el vivo confirma. Así nada queda atrapado en el navegador. */
var migrando=false;
function migrarDiffLocal(){
  if(migrando||!lastPin||!vivoResponde)return;
  var d=notaDiff();
  var ops=[];
  d.added.forEach(function(n){ops.push({op:"add",trackId:n.trackId,text:n.text,
    author:n.author||"",_localId:String(n.id)})});
  Object.keys(d.done||{}).forEach(function(id){
    ops.push({op:"toggle",id:id,done:!!d.done[id],author:"",_doneId:id})});
  (d.deleted||[]).forEach(function(id){
    if(!d.added.some(function(n){return String(n.id)===String(id)}))
      ops.push({op:"delete",id:id,author:"",_delId:id})});
  if(!ops.length)return;
  migrando=true;
  var cadena=Promise.resolve(),hubo=false;
  ops.forEach(function(op){
    cadena=cadena.then(function(){
      var cuerpo={op:op.op,trackId:op.trackId,text:op.text,id:op.id,
        done:op.done,author:op.author};
      return realFetch(LIVE+"/api/notas",{method:"POST",
          headers:{"x-pin":lastPin,"Content-Type":"application/json"},
          body:JSON.stringify(cuerpo)})
        .then(function(r){return r.ok?r.json():null})
        .then(function(j){
          if(!j||!Array.isArray(j.notes))return;
          hubo=true;aplicarNotas(j.notes,j.notasUpdatedAt||Date.now());
          var dd=notaDiff();
          if(op._localId)dd.added=dd.added.filter(function(n){
            return String(n.id)!==op._localId});
          if(op._doneId)delete dd.done[op._doneId];
          if(op._delId)dd.deleted=dd.deleted.filter(function(x){
            return String(x)!==op._delId});
          saveDiff(dd)})
        .catch(function(){})})});
  cadena.then(function(){migrando=false;
    if(hubo){__sig="";quizaDespachar()}},function(){migrando=false})}
var sondeando=false,__espacioEtag="";
function sondearVivo(){
  if(document.hidden||sondeando||!mode)return;
  sondeando=true;
  var cab=lastPin?{"x-pin":lastPin}:{};
  if(__espacioEtag)cab["If-None-Match"]=__espacioEtag;
  var fin=function(){sondeando=false};
  if(mode==="espacio"){
    if(!lastPin)return fin();
    realFetch(LIVE+"/api/espacio",{headers:cab,cache:"no-cache"})
      .then(function(r){if(r.status===304)return null;
        var et=r.headers.get("ETag");if(et)__espacioEtag=et;
        return r.ok?r.json():null})
      .then(function(d){if(d){vivoResponde=true;aplicarEspacio(d);migrarDiffLocal()}})
      .catch(function(){}).then(fin,fin);
  }else{ // álbum público: lectura SOLO desde GitHub (26 dic 2026,
    // «salida inmediata» aprobada por Dejota tras KV al 90%): escuchar
    // no golpea Cloudflare KV. Biblioteca, letras y notas vienen del
    // data.js que el espejo publica solo; el backend solo recibe
    // escrituras (anotación, actividad en lote, clave de enlace).
    fin();window.__pollData();
  }}
window.__pollLive=sondearVivo;
/* Sin lecturas cada 3 s (25 dic 2026, Dejota: nada de comprar
   suscripciones, automatizar gratis): se lee al abrir, al volver
   a la pestaña, al enfocar y al recuperar conexión. Las escrituras
   (anotaciones, actividad) ya disparan solo cuando suceden. */
/* Tiempo real espejo: refresca data.js solo, sin recargar ni cortar el
   audio. Lo vivo más nuevo que el snapshot se conserva encima. */
var __dataSig=JSON.stringify(D),__pollDataAt=0;
window.__pollData=function(){
  if(document.hidden)return;
  var ahora=Date.now();
  if(ahora-__pollDataAt<20000)return; // foco/visibilidad en ráfaga no martilla GitHub
  __pollDataAt=ahora;
  // Sin ?t=: el navegador revalida con ETag y GitHub/Fastly responde
  // 304 sin bajar los ~56 KB si data.js no cambió.
  realFetch("https://dejota2021.github.io/dejota-musica/data.js",{cache:"no-cache"})
    .then(function(r){return r.ok?r.text():""})
    .then(function(t){
      var m=t.match(/^window\.__DATA=([\s\S]*);?\s*$/);if(!m)return;
      var nd;try{nd=JSON.parse(m[1].replace(/;$/,""))}catch(e){return}
      var sig=JSON.stringify(nd);
      if(sig===__dataSig)return;
      __dataSig=sig;
      snapshotCoverKeys=coverKeysDe(nd.library);snapshotNotas=(nd.notas||[]).slice();
      snapshotTrackSig=snapshotSigs(nd.library);
      var libViva=D.library,notasVivas=D.notas,lyricsVivas=D.lyrics,coloresVivos=D.colores;
      D=nd;
      if(mode==="espacio"&&liveColoresAplicado)D.colores=coloresVivos;
      // Solo el espacio interno conserva lo vivo encima del espejo; en
      // público manda el data.js recién publicado (si no, una nota
      // escrita aquí congelaba biblioteca y letras viejas).
      if(mode==="espacio"&&liveAplicado)D.library=libViva;
      if(liveAplicado&&liveNotasUpdatedAt>=notasMaxTs(nd.notas))D.notas=notasVivas;
      else baseNotasTs=Math.max(baseNotasTs,notasMaxTs(nd.notas));
      if(mode==="espacio"&&liveAplicado&&((lyricsVivas||{}).tracks||[]).length>
         ((nd.lyrics||{}).tracks||[]).length)D.lyrics=lyricsVivas;
      window.__DATA=D;quizaDespachar();
    }).catch(function(){})};

document.addEventListener("visibilitychange",function(){
  if(!document.hidden){sondearVivo();window.__pollData()}});
window.addEventListener("focus",function(){sondearVivo();window.__pollData()});
window.addEventListener("online",function(){sondearVivo();window.__pollData()});
document.addEventListener("play",function(e){
  if(e.target&&e.target.tagName==="AUDIO"){sondearVivo();window.__pollData()}},true);
/* Respaldo lento: 45 s solo visible (antes el diseño era cada 3 s =
   1.200 lecturas/hora por pestaña; ahora máximo 80/hora y en público
   van a GitHub, cero KV). */
setInterval(function(){
  if(!document.hidden){sondearVivo();window.__pollData()}},45000);
function pinDe(opts){
  try{var h=opts&&opts.headers;if(!h)return"";
    if(typeof h.get==="function")return h.get("x-pin")||"";
    if(Array.isArray(h)){for(var i=0;i<h.length;i++)
      if(String(h[i][0]).toLowerCase()==="x-pin")return h[i][1]}
    return h["x-pin"]||h["X-Pin"]||""}catch(e){return""}}
function tipoDe(opts){
  try{var h=opts&&opts.headers;if(!h)return"application/json";
    if(typeof h.get==="function")return h.get("Content-Type")||"application/json";
    return h["Content-Type"]||h["content-type"]||"application/json"}
  catch(e){return"application/json"}}

/* Actividad pública en lote (26 dic 2026): entrada/plays se acumulan
   y se escriben en UNA sola operación (máx. 30 s, 8 eventos, o al
   ocultar/salir de la página), en vez de leer+escribir KV por play.
   Backend viejo sin lote responde 400 sin tocar KV y se reenvía uno a
   uno: nada se pierde antes del despliegue a Vercel. El espacio
   interno sigue registrando al instante. */
var __ruta=location.pathname.replace(/^\/dejota-musica/,"");
var __interno=/^\/(espacio|actividad)(\.html)?(\/|$)/.test(__ruta)||
  __ruta==="/"||__ruta==="/index.html"||__ruta==="";
var __actCola=[],__actTimer=null;
function __actFlush(){
  if(__actTimer){clearTimeout(__actTimer);__actTimer=null}
  if(!__actCola.length)return;
  var lote=__actCola.splice(0,__actCola.length);
  realFetch(LIVE+"/api/actividad",{method:"POST",keepalive:true,
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({eventos:lote})})
    .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
      if(r.ok&&j.batch)return;
      lote.forEach(function(ev){realFetch(LIVE+"/api/actividad",
        {method:"POST",keepalive:true,headers:{"Content-Type":"application/json"},
         body:JSON.stringify(ev)}).catch(function(){})})})})
    .catch(function(){__actCola=lote.concat(__actCola)})}
document.addEventListener("visibilitychange",function(){
  if(document.hidden)__actFlush()});
window.addEventListener("pagehide",__actFlush);
window.fetch=function(input,opts){
  var url=typeof input==="string"?input:(input&&input.url)||"";
  var u;try{u=new URL(url,location.origin)}catch(e){return realFetch(input,opts)}
  if(u.origin!==location.origin||!u.pathname.startsWith("/api/"))return realFetch(input,opts);
  var method=((opts&&opts.method)||"GET").toUpperCase();
  var pin=pinDe(opts);if(pin)lastPin=pin;
  var body=null;try{body=opts&&opts.body&&typeof opts.body==="string"?JSON.parse(opts.body):null}catch(e){}
  switch(u.pathname){
    case "/api/audio":
      // Audio guardado offline: lo sirve sw.js desde caché (rangos).
      return realFetch(input,opts);
    case "/api/espacio":{
      mode="espacio";
      if(method==="GET"){
        sondearVivo();
        return Promise.resolve(json({library:D.library,lyrics:D.lyrics||{tracks:[]},
          notas:notasLocal(),colores:D.colores||[],notasUpdatedAt:liveNotasUpdatedAt}))}
      // Escritura (biblioteca, letra, reproduciendo, foto): al vivo con
      // el PIN de la página; si el vivo no responde, ok local como antes.
      return realFetch(LIVE+"/api/espacio"+u.search,{method:"POST",
          headers:{"x-pin":pin||lastPin,"Content-Type":tipoDe(opts)},
          body:opts&&opts.body})
        .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
          if(r.ok){
            if(body&&body.action==="library"&&body.library){
              D.library=Object.assign({},body.library,{updatedAt:j.updatedAt||Date.now()});
              liveLibUpdatedAt=Math.max(liveLibUpdatedAt,Number(j.updatedAt||0));
              liveCoverKeys=Object.assign({},liveCoverKeys,coverKeysDe(D.library));
              __sig=JSON.stringify({l:libSig(D.library),n:D.notas||[],c:D.colores||[],y:D.lyrics||{},al:D.albums||{}})}
            return json(j,200)}
          if(r.status===403||r.status===401)return json(j,r.status);
          // Editar letra (26 dic 2026): el fallo real se devuelve para
          // que la página encole la letra y la suba al responder KV.
          if(body&&body.action==="lyricsEntry")return json(j,r.status||502);
          return json({ok:true})})})
        .catch(function(){
          if(body&&body.action==="lyricsEntry")
            return json({error:"sin_conexion"},502);
          return json({ok:true})});}
    case "/api/album":{
      if(mode!=="espacio")mode="album";
      var enlace=u.searchParams.get("enlace");
      if(enlace){enlaceSeen=enlace;
        // Enlaces de álbum conocidos: se pintan del data.js sin tocar
        // KV (26 dic 2026). Solo un código personalizado desconocido
        // necesita resolver en el backend, una vez al entrar.
        var idsConocidos={"2027mood":2,"sony":3,"catalogo":4,"3m3":5};
        if(idsConocidos[enlace]){
          var libE=D.library||{},albE=(libE.albums||[]).find(function(x){
            return String(x.id)===String(idsConocidos[enlace])});
          if(albE){var tsE=(libE.tracks||[]).filter(function(t){
              return String(t.albumId)===String(albE.id)})
            .sort(function(x,y){return (x.position||0)-(y.position||0)});
            if(tsE.length){window.__pollData();
              return Promise.resolve(json({slug:enlace,title:albE.title,
                artist:albE.artist||"Dejota",coverKey:albE.coverKey||null,
                coverAlbumId:albE.id,tracks:tsE,lists:(libE.playlists||[])
                .filter(function(p){return String(p.albumId)===String(albE.id)})}))}}}
        return realFetch(LIVE+"/api/album?enlace="+encodeURIComponent(enlace),{cache:"no-store"})
          .then(function(r){return r.ok?r.json():null})
          .then(function(a){
            if(a&&(a.tracks||[]).length)return json(a);
            // Anti-vacío: backend sin biblioteca (cuota) no deja el link
            // en 0 canciones; se pinta desde el espejo data.js.
            var ids={"2027mood":2,"sony":3,"catalogo":4,"3m3":5};
            var lib=D.library||{},alb=(lib.albums||[]).find(function(x){
              return String(x.id)===String(ids[enlace])});
            if(alb){var ts=(lib.tracks||[]).filter(function(t){
                return String(t.albumId)===String(alb.id)})
              .sort(function(x,y){return (x.position||0)-(y.position||0)});
              if(ts.length)return json({slug:enlace,title:alb.title,
                artist:alb.artist||"Dejota",coverKey:alb.coverKey||null,
                coverAlbumId:alb.id,tracks:ts,lists:(lib.playlists||[])
                .filter(function(p){return String(p.albumId)===String(alb.id)})})}
            return a?json(a):json({error:"enlace_no_existe"},404)})
          .catch(function(){return json({error:"enlace_no_existe"},404)})}
      albumSlugSeen=u.searchParams.get("album")==="sony-camps"?"sony-camps":"2027-mood";
      sondearVivo();
      return Promise.resolve(json((D.albums||{})[albumSlugSeen]||{tracks:[]}));}
    case "/api/lyrics":
      if(mode!=="espacio"){window.__pollData();
        return Promise.resolve(json(D.lyrics||{tracks:[]}))}
      return realFetch(LIVE+"/api/lyrics",{cache:"no-store"})
        .then(function(r){return r.ok?r.json():null})
        .then(function(j){
          if(j&&Array.isArray(j.tracks)){D.lyrics=fusionarLetras(j);return json(D.lyrics)}
          return json(D.lyrics||{tracks:[]})})
        .catch(function(){return json(D.lyrics||{tracks:[]})});
    case "/api/notas":{
      if(method==="GET"){
        if(mode!=="espacio"){mode="album";
          if(u.searchParams.get("enlace"))enlaceSeen=u.searchParams.get("enlace")}
        sondearVivo();
        return Promise.resolve(json({ok:true,notes:notasLocal(),colors:D.colores||[]}))}
      if(body){
        var esLocal=body.id&&notaDiff().added.some(function(n){
          return String(n.id)===String(body.id)});
        if(esLocal)return Promise.resolve(json({ok:true,notes:notaLocalOp(body),colors:D.colores||[]}));
        // Comentario/check al vivo al instante; sin vivo, diff local.
        return realFetch(LIVE+"/api/notas"+u.search,{method:"POST",
            headers:{"x-pin":pin||lastPin,"Content-Type":"application/json"},
            body:JSON.stringify(body)})
          .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
            if(r.ok&&Array.isArray(j.notes)){vivoResponde=true;
              if(Array.isArray(j.colors)){D.colores=j.colors;liveColoresAplicado=true}
              aplicarNotas(j.notes,j.notasUpdatedAt||Date.now());
              if((body.op==="delete")&&body.id){var dd=notaDiff();
                if(dd.deleted.indexOf(String(body.id))<0)dd.deleted.push(String(body.id));
                saveDiff(dd)}
              __sig=JSON.stringify({l:libSig(D.library),n:D.notas||[],c:D.colores||[],y:D.lyrics||{},al:D.albums||{}});
              migrarDiffLocal();
              return json({ok:true,notes:notasLocal(),colors:D.colores||[]})}
            if(r.status===400||r.status===401)return json(j,r.status);
            return json({ok:true,notes:notaLocalOp(body),colors:D.colores||[]})})})
          .catch(function(){return json({ok:true,notes:notaLocalOp(body),colors:D.colores||[]})});}
      return Promise.resolve(json({ok:true,notes:notasLocal()}));}
    case "/api/actividad":
      if(method==="POST"&&!__interno&&body&&(body.evento==="play"||body.evento==="entrada")){
        __actCola.push(body);
        if(__actCola.length>=8)__actFlush();
        else if(!__actTimer)__actTimer=setTimeout(__actFlush,30000);
        return Promise.resolve(json({ok:true,enCola:true}))}
      // cae al paso al backend de abajo
    case "/api/enlaces":{
      // Actividad y verificación de clave van al backend en vivo:
      // ingreso/play de cada link por álbum llega al espacio Actividad.
      var cab2={"Content-Type":"application/json"};
      if(pin||lastPin)cab2["x-pin"]=pin||lastPin;
      return realFetch(LIVE+u.pathname+u.search,{method:method,headers:cab2,
          body:method==="GET"?undefined:(opts&&opts.body),keepalive:true})
        .then(function(r){return r.json().catch(function(){return{}}).then(function(j){
          return json(j,r.status)})})
        .catch(function(){
          if(u.pathname==="/api/actividad"&&method==="GET")
            return json({events:[],enlaces:[]});
          return json({ok:true})});}
    default:return Promise.resolve(json({ok:true}));
  }
};
})();
