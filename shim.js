// Shim GitHub Pages: sin /api. Datos snapshot del espejo + Drive directo.
// Audio: Drive directo export=media (inline, Range 206), cero bytes por hosting.
// OJO: Drive manda CORP same-site + attachment con export=download: el <audio>
// cross-site sin CORS queda bloqueado y no suena. Por eso export=media y
// crossorigin=anonymous en el <audio> (ACAO * de Drive lo permite).
// Portadas: miniatura liviana de Drive (w512), no el JPG completo.
(function(){
var D=window.__DATA||{};
var drive=id=>"https://drive.usercontent.google.com/download?id="+encodeURIComponent(id)+"&export=media";
/* Audio ligero AAC en la propia repo (mismo origen, CDN de GitHub Pages):
   arranque tipo Spotify, sin CORP de Drive y cero Usage de Vercel.
   Drive queda solo como respaldo si falta el archivo local. */
var __base=(function(){try{return new URL(".",document.currentScript.src).href}catch(e){return ""}})();
window.__audioSrc=function(id){return (D.audio||{})[String(id)]?__base+"audio/"+encodeURIComponent(id)+".m4a":""};
window.__audioFallback=function(id){var f=(D.audio||{})[String(id)];return f?drive(f):""};
var __fallbackCover=(function(){try{return new URL("assets/portada.jpg",document.currentScript.src).href}catch(e){return "assets/portada.jpg"}})();
window.__coverSrc=function(key){var f=(D.covers||{})[String(key)];
  return f?"https://drive.google.com/thumbnail?id="+encodeURIComponent(f)+"&sz=w512":__fallbackCover};
function json(obj,status){return new Response(JSON.stringify(obj),{status:status||200,headers:{"Content-Type":"application/json"}})}
/* Notas: la base es siempre el espejo fresco (lo borrado en el espacio
   desaparece y nunca se reincorpora); en este navegador solo se guarda
   el diff local: añadidas aquí, checks y borradas aquí. */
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
/* Tiempo real: refresca data.js solo, sin recargar ni cortar el audio. */
var __dataSig=JSON.stringify(D);
window.__pollData=function(){
  if(document.hidden)return;
  fetch(__base+"data.js?t="+Date.now(),{cache:"no-store"})
    .then(function(r){return r.ok?r.text():""})
    .then(function(t){
      var m=t.match(/^window\.__DATA=([\s\S]*);?\s*$/);if(!m)return;
      var nd;try{nd=JSON.parse(m[1].replace(/;$/,""))}catch(e){return}
      var sig=JSON.stringify(nd);
      if(sig!==__dataSig){__dataSig=sig;D=nd;window.__DATA=nd;
        document.dispatchEvent(new Event("musica-data"))}
    }).catch(function(){})};
setInterval(window.__pollData,20000);
document.addEventListener("visibilitychange",function(){if(!document.hidden)window.__pollData()});
var realFetch=window.fetch.bind(window);
window.fetch=function(input,opts){
  var url=typeof input==="string"?input:(input&&input.url)||"";
  var u;try{u=new URL(url,location.origin)}catch(e){return realFetch(input,opts)}
  if(u.origin!==location.origin||!u.pathname.startsWith("/api/"))return realFetch(input,opts);
  var method=((opts&&opts.method)||"GET").toUpperCase();
  var body=null;try{body=opts&&opts.body?JSON.parse(opts.body):null}catch(e){}
  switch(u.pathname){
    case "/api/album":{
      if(u.searchParams.get("enlace"))return Promise.resolve(json({error:"enlace_no_existe"},404));
      var slug=u.searchParams.get("album")==="sony-camps"?"sony-camps":"2027-mood";
      return Promise.resolve(json(D.albums[slug]));}
    case "/api/lyrics":return Promise.resolve(json(D.lyrics||{tracks:[]}));
    case "/api/espacio":
      if(method==="GET")return Promise.resolve(json({library:D.library,lyrics:D.lyrics||{tracks:[]},notas:notasLocal()}));
      return Promise.resolve(json({ok:true}));
    case "/api/notas":{
      if(method!=="GET"&&body){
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
        saveDiff(d);}
      return Promise.resolve(json({ok:true,notes:notasLocal()}));}
    case "/api/actividad":
      if(method==="GET")return Promise.resolve(json({events:[],enlaces:[]}));
      return Promise.resolve(json({ok:true}));
    case "/api/enlaces":
      return Promise.resolve(json({ok:true,general:true}));
    default:return Promise.resolve(json({ok:true}));
  }
};
})();
