
// Shim GitHub Pages: sin /api. Datos snapshot + Drive directo.
(function(){
var D=window.__DATA||{};
var drive=id=>"https://drive.usercontent.google.com/download?id="+encodeURIComponent(id)+"&export=download&confirm=t";
window.__audioSrc=function(id){var f=(D.audio||{})[String(id)];return f?drive(f):""};
var __fallbackCover=(function(){try{return new URL("assets/portada.jpg",document.currentScript.src).href}catch(e){return "assets/portada.jpg"}})();
window.__coverSrc=function(key){var f=(D.covers||{})[String(key)];return f?drive(f):__fallbackCover};
function json(obj,status){return new Response(JSON.stringify(obj),{status:status||200,headers:{"Content-Type":"application/json"}})}
function notasLocal(){try{var v=JSON.parse(localStorage.getItem("musica_notas")||"null");if(Array.isArray(v))return v}catch(e){}return (D.notas||[]).slice()}
function saveNotas(n){try{localStorage.setItem("musica_notas",JSON.stringify(n))}catch(e){}}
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
      var notes=notasLocal();
      if(method!=="GET"&&body){
        if(body.action==="add"||body.text){notes.push({id:"n"+Date.now(),trackId:body.trackId,author:body.author||"",text:body.text||"",done:false,createdAt:Date.now()})}
        else if(body.action==="toggle"||body.id&&body.done!==undefined){notes=notes.map(n=>String(n.id)===String(body.id)?Object.assign({},n,{done:!!body.done}):n)}
        else if(body.action==="delete"||body.id){notes=notes.filter(n=>String(n.id)!==String(body.id))}
        saveNotas(notes);}
      return Promise.resolve(json({ok:true,notes:notes}));}
    case "/api/actividad":
      if(method==="GET")return Promise.resolve(json({events:[],enlaces:[]}));
      return Promise.resolve(json({ok:true}));
    case "/api/enlaces":
      return Promise.resolve(json({ok:true,general:true}));
    default:return Promise.resolve(json({ok:true}));
  }
};
})();
