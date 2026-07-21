// SPDX-License-Identifier: MIT
// Bridge JS + window chrome injected into every index.html served by winx-jr.
// Defines globalThis.__winxBridge (calls /winx-rpc) and adds a 32px title bar.

const BRIDGE_JS = /* js */ `
(function(){"use strict";
/* ─── Bridge ──────────────────────────────────────────────────────────── */
function rpc(m,p){
  return fetch('/winx-rpc',{
    method:'POST',
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify({jsonrpc:'2.0',id:1,method:m,params:p||{}})
  }).then(function(r){return r.json();}).then(function(d){
    if(d.error){var e=new Error(d.error.message);e.code=d.error.code;throw e;}
    return d.result;
  });
}
/* stream(method,params): el cliente @winxos/aki usa aki.stream("process.output")
 * para el terminal. El bridge es request/response, así que el streaming se
 * implementa por POLLING del buffer del PTY (process.poll) y se entrega como
 * async-generator de chunks {data,type} hasta que el proceso termina. */
async function* streamGen(method,params){
  if(method==="process.output"){
    var sid=params&&params.sessionId;
    while(true){
      var r;
      try{ r=await rpc("process.poll",{sessionId:sid}); }catch(_){ return; }
      if(r&&r.data) yield {data:r.data,type:r.type||"stdout"};
      if(r&&r.done) return;
      await new Promise(function(res){setTimeout(res,40);});
    }
  } else if(method==="installer.progress"){
    /* Progreso del instalador (winxos-installerd) por polling de installer.poll:
     * reemite cada evento como {type:"progress",event} y termina con
     * {type:"done",ok,error}. Lo consume winx-installer-gui. */
    var isid=params&&params.sessionId;
    while(true){
      var ir;
      try{ ir=await rpc("installer.poll",{sessionId:isid}); }catch(_){ return; }
      if(ir&&ir.events) for(var i=0;i<ir.events.length;i++) yield {type:"progress",event:ir.events[i]};
      if(ir&&ir.done){ yield {type:"done",ok:ir.ok,error:ir.error}; return; }
      await new Promise(function(res){setTimeout(res,120);});
    }
  } else {
    var one=await rpc(method,params); if(one!==undefined&&one!==null) yield one;
  }
}
/* Exponer call E invoke (alias) + stream: tras la migración @winxos algunas
 * apps/SDK llaman __winxBridge.invoke(...) y otras .call(...). Sin el alias, el
 * terminal falla con "Q.invoke is not a function"; sin stream, "AKI stream unavailable". */
globalThis.__winxBridge={call:rpc,invoke:rpc,stream:streamGen};
/* @winxos/web-bridge (stub) busca window.__WINXOS_AKI_BRIDGE__ para el modo
 * NATIVO; sin él, createAkiBridge() cae a un WebSocket inexistente (wss://.../api/aki)
 * y RECHAZA → el TERMINAL (que usa aki.invoke("process.spawn") + aki.stream(
 * "process.output")) nunca obtenía puente, no creaba sesión y se quedaba
 * "esperando seleccionar terminal" sin prompt. Exponerlo con la MISMA impl nativa
 * (invoke=rpc, stream=streamGen) + disconnect no-op. */
globalThis.__WINXOS_AKI_BRIDGE__={invoke:rpc,stream:streamGen,disconnect:function(){}};

/* ─── Click synthesizer ───────────────────────────────────────────────────
 * cog/WPE WebKit (2.48) delivers pointerdown/pointerup/mousedown/mousemove to
 * the DOM but does NOT synthesize the 'click' event from press+release, so no
 * onClick handler ever fires (the desktop felt "dead" to the mouse). Synthesize
 * 'click' ourselves on pointerup when the pointer didn't move (a real click) and
 * no native click arrived. Marked __winxSynth so we self-disable on platforms
 * where native clicks DO work. Applies to every winx-jr page (panel + apps). */
(function(){
  var dx0=0,dy0=0,nativeClick=false,nativeCtx=false,ctxDone=false;
  /* nativeButtons: si el navegador reporta ALGUNA vez un botón != 0 en un evento
   * de puntero, distingue botones por sí mismo (host/dev) → NUNCA consultamos al
   * compositor. Solo cog/WPE 2.48 en VM aplana todo a button=0 y necesita el RPC.
   * Así el 99% de las plataformas evita el round-trip por click. */
  var nativeButtons=false;
  /* Sintetiza 'contextmenu' UNA vez por gesto (y nunca sobre uno nativo). */
  function synthCtx(x,y,t){
    if(ctxDone||nativeCtx) return; ctxDone=true;
    t=t||document.elementFromPoint(x,y); if(!t) return;
    var ev=new MouseEvent('contextmenu',{bubbles:true,cancelable:true,view:window,clientX:x,clientY:y,button:2});
    ev.__winxSynth=true; t.dispatchEvent(ev);
  }
  function synthClick(x,y,t){
    if(nativeClick) return;
    var ev=new MouseEvent('click',{bubbles:true,cancelable:true,view:window,clientX:x,clientY:y,button:0});
    ev.__winxSynth=true; t.dispatchEvent(ev);
  }
  window.addEventListener('click',function(e){ if(!e.__winxSynth) nativeClick=true; },true);
  window.addEventListener('contextmenu',function(e){ if(!e.__winxSynth) nativeCtx=true; },true);
  window.addEventListener('pointerdown',function(e){
    if(e.button!==0) nativeButtons=true;
    dx0=e.clientX; dy0=e.clientY;
    // Track native click/contextmenu per gesture; a previous native event
    // must not disable synthetic fallback for the rest of the session.
    nativeClick=false; nativeCtx=false; ctxDone=false;
    /* Plataformas que SI reportan el boton: sintetizar contextmenu directo. */
    if(e.button===2){
      var x=e.clientX,y=e.clientY,t=e.target||document.elementFromPoint(x,y);
      setTimeout(function(){ synthCtx(x,y,t); },0);
    }
  },true);
  /* En cog/WPE 2.48 (VM) TODOS los botones llegan como button=0. La única fuente
   * fiable es el COMPOSITOR: solo en ese caso (nativeButtons===false) consultamos
   * input.lastButton {code,ageMs} y sintetizamos click (272) o contextmenu (273).
   * ageMs acota la carrera: si el último press del compositor es viejo (>400ms),
   * no corresponde a este tap → no forzamos contextmenu. */
  window.addEventListener('pointerup',function(e){
    if(Math.abs(e.clientX-dx0)>6||Math.abs(e.clientY-dy0)>6) return;  /* drag, not a tap */
    /* Dispatch on the pointerup's real target (same element a native event would
     * use) so it bubbles through React's root, not elementFromPoint which can
     * land on a MUI portal (tooltip) outside #root. */
    var x=e.clientX,y=e.clientY,t=e.target||document.elementFromPoint(x,y);
    if(!t) return;
    if(nativeButtons){
      /* Plataforma con botones reales: el click/contextmenu nativo ya llega;
       * solo sintetizamos el click que WPE no genera para el botón izquierdo. */
      if(e.button===0) setTimeout(function(){ if(!nativeCtx) synthClick(x,y,t); },0);
      return;
    }
    rpc('input.lastButton',{}).catch(function(){return null;}).then(function(r){
      var code=r&&typeof r.code==='number'?r.code:0;
      var age=r&&typeof r.ageMs==='number'?r.ageMs:0;
      if(code===273 && age<=400){ synthCtx(x,y,t); return; }
      if(e.button===0 && !nativeClick && !nativeCtx){
        setTimeout(function(){ synthClick(x,y,t); },0);
      }
    });
  },true);
})();

/* ─── Window chrome ────────────────────────────────────────────────────── */
/* Nombre EXPUESTO sin prefijo de producto (winx/jarwinx/winxos no se muestran). */
function _wxName(n){return (n||"").replace(/^(winxos|winx|jarwinx)[-\\s]+/i,"").trim()||n;}
var AN=_wxName("__APPNAME__");
function injectChrome(){
  if(document.getElementById('_wjrc'))return;
  var s=document.createElement('style');
  s.textContent=[
    '#_wjrc{position:fixed;top:0;left:0;right:0;height:32px;',
    'background:rgba(26,31,43,.96);backdrop-filter:blur(8px);',
    'display:flex;align-items:center;padding:0 8px;z-index:2147483647;',
    'user-select:none;font:13px/32px system-ui,sans-serif;color:#c8cdd8;',
    'border-bottom:1px solid rgba(255,255,255,.08);}',
    '#_wjrc .wico{width:24px;height:24px;border-radius:5px;display:flex;',
    'align-items:center;justify-content:center;cursor:pointer;font-size:13px;}',
    '#_wjrc .wico:hover{background:rgba(255,255,255,.12);}',
    '#_wjrc .wt{flex:1;overflow:hidden;white-space:nowrap;',
    'text-overflow:ellipsis;padding-left:6px;}',
    '#_wjrc .wb{display:flex;gap:4px;}',
    '#_wjrc button{width:28px;height:24px;border:0;border-radius:4px;',
    'background:transparent;color:#c8cdd8;cursor:pointer;',
    'font-size:15px;line-height:1;padding:0;}',
    '#_wjrc button:hover{background:rgba(255,255,255,.1);}',
    '#_wjrc .wclose:hover{background:#c0392b;color:#fff;}',
    /* Menú de ventana (sistema), abierto desde el icono de la izquierda */
    '#_wjrm{position:fixed;top:32px;left:6px;min-width:184px;z-index:2147483647;',
    'background:rgba(26,31,43,.98);backdrop-filter:blur(12px);',
    'border:1px solid rgba(255,255,255,.1);border-radius:9px;padding:4px;',
    'box-shadow:0 10px 34px rgba(0,0,0,.55);font:13px system-ui,sans-serif;}',
    '#_wjrm.hidden{display:none;}',
    '#_wjrm .wmi{padding:6px 10px;border-radius:6px;cursor:pointer;color:#c8cdd8;}',
    '#_wjrm .wmi:hover{background:rgba(255,255,255,.12);}',
    '#_wjrm .wmsep{height:1px;background:rgba(255,255,255,.08);margin:4px 6px;}',
    /* Reservar el alto del chrome: padding para contenido en flujo normal y
     * variable CSS para layouts position:fixed (AppShell la consume como top).
     * Sin la variable, cualquier raiz fixed inset:0 queda TAPADA por la barra. */
    ':root{--winx-chrome-h:32px;}',
    'body{padding-top:32px!important;box-sizing:border-box;}'
  ].join('');
  document.head.appendChild(s);
  var d=document.createElement('div');
  d.id='_wjrc';
  d.innerHTML='<div class="wico" title="Menú de ventana">&#x25A6;</div>'+
    '<span class="wt">'+AN+'</span>'+
    '<div class="wb">'+
    '<button title="Minimizar">&#x2013;</button>'+
    '<button title="Maximizar">&#x25A1;</button>'+
    '<button class="wclose" title="Cerrar">&#x2715;</button>'+
    '</div>';
  document.body.prepend(d);
  /* Arrastrar la ventana desde la barra: pointerdown en la zona de titulo
   * (no botones/icono) -> window.beginMove; el compositor engancha el grab
   * nativo del cursor (el boton sigue pulsado) y lo suelta en el release. */
  d.addEventListener('pointerdown',function(e){
    if(e.button!==0) return;
    var t=e.target;
    if(t&&t.closest&&t.closest('button,.wico')) return;
    rpc('window.beginMove',{});
  });
  var maxed=false;
  var bt=d.querySelectorAll('button');
  bt[0].onclick=function(){rpc('window.minimize',{});};
  bt[1].onclick=function(){maxed=!maxed;rpc(maxed?'window.maximize':'window.restore',{});};
  bt[2].onclick=function(){rpc('window.close',{});};
  // Menú de ventana (sistema) en el icono izquierdo (ADR-0090)
  var menu=document.createElement('div');
  menu.id='_wjrm';menu.className='hidden';
  menu.innerHTML=[
    '<div class="wmi" data-a="restore">Restaurar</div>',
    '<div class="wmi" data-a="min">Minimizar</div>',
    '<div class="wmi" data-a="max">Maximizar</div>',
    '<div class="wmsep"></div>',
    '<div class="wmi" data-a="left">Mitad izquierda</div>',
    '<div class="wmi" data-a="right">Mitad derecha</div>',
    '<div class="wmi" data-a="center">Centrar</div>',
    '<div class="wmsep"></div>',
    '<div class="wmi" data-a="close">Cerrar</div>'
  ].join('');
  document.body.appendChild(menu);
  var ico=d.querySelector('.wico');
  ico.onclick=function(e){e.stopPropagation();menu.classList.toggle('hidden');};
  menu.onclick=function(e){
    var a=e.target&&e.target.getAttribute&&e.target.getAttribute('data-a');
    if(!a)return; menu.classList.add('hidden');
    if(a==='restore'){maxed=false;rpc('window.restore',{});}
    else if(a==='min')rpc('window.minimize',{});
    else if(a==='max'){maxed=true;rpc('window.maximize',{});}
    else if(a==='close')rpc('window.close',{});
    else rpc('window.tile',{mode:a});
  };
  window.addEventListener('click',function(){menu.classList.add('hidden');});
  // Keep title in sync with document.title
  new MutationObserver(function(){
    var t=_wxName(document.title);
    if(t&&t!==AN){d.querySelector('.wt').textContent=t;AN=t;}
  }).observe(document.head,{subtree:true,childList:true,characterData:true});
}
if(__CHROME__){
  if(document.readyState==='loading'){
    document.addEventListener('DOMContentLoaded',injectChrome);
  }else{
    injectChrome();
  }
}
})();
`;

/**
 * Injects __winxBridge (+ optional window chrome) into an index.html string.
 * The shell panel runs fullscreen as OS chrome and must NOT get a title bar
 * (it draws its own top-bar/dock), so callers pass withChrome=false for it.
 */
export function injectBridge(html: string, appName: string, withChrome = true): string {
  const safeAppName = appName.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
  const js     = BRIDGE_JS
    .replace(/__APPNAME__/g, safeAppName)
    .replace(/__CHROME__/g, withChrome ? "true" : "false");
  const script = `<script>${js}</script>`;
  const tag    = html.includes("</head>") ? "</head>" : "</body>";
  return html.replace(tag, script + tag);
}
