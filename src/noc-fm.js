// FM pull for the Android app. You log in to FM yourself (username, password, captcha) in an in-app
// browser window. The first time, press Export once in FM: the app records that export request
// (address, filters). From then on it repeats the same export every 10 minutes while the app is open,
// inside the FM window, so your login never leaves FM. Each file goes through the normal upload path.
(function () {
  const isApp = () => !!(window.cordova && cordova.InAppBrowser);
  const LS = { url: 'noc_fm_url', tpl: 'noc_fm_tpl', auto: 'noc_fm_auto' };
  const EVERY = 10 * 60 * 1000;
  let ref = null, timer = null, lastPull = null, busy = false, status = 'FM not connected';

  // Runs inside the FM page: records the export request and the latest login header the page uses.
  const HOOK = `(function(){if(window.__noc)return;window.__noc={};
   var isApi=function(u){return /\\/api\\//i.test(u||'')};
   var keep=function(u,m,h,b){try{var L=window.__noc.log=window.__noc.log||[];L.push((m||'GET')+' '+String(u||'').replace(/^https?:\\/\\/[^\\/]+/,'').slice(0,90));if(L.length>12)L.shift()}catch(e){}
     if(/exportAlarm(\\?|$)/i.test(u||'')||(/export/i.test(u||'')&&!/\\/count|\\.(js|css|png|svg)(\\?|$)/i.test(u||''))){var hh={};for(var k in h){if(!/^authorization$/i.test(k))hh[k]=h[k]}
     window.__noc.tpl={m:m||'POST',u:new URL(u,location.href).href,h:hh,b:(typeof b==='string')?b:null,b64:(b&&typeof b!=='string'&&(b instanceof ArrayBuffer||ArrayBuffer.isView(b)))?(function(){var a=new Uint8Array(b.buffer?b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength):b),s='';for(var i=0;i<a.length;i++)s+=String.fromCharCode(a[i]);return btoa(s)})():null,at:Date.now()}}
     for(var k in h){if(/^authorization$/i.test(k)&&isApi(u)){window.__noc.authKey=k;window.__noc.auth=h[k]}}};
   var oo=XMLHttpRequest.prototype.open,os=XMLHttpRequest.prototype.send,oh=XMLHttpRequest.prototype.setRequestHeader;
   XMLHttpRequest.prototype.open=function(m,u){this.__m=m;this.__u=u;this.__h={};return oo.apply(this,arguments)};
   XMLHttpRequest.prototype.setRequestHeader=function(k,v){if(this.__h)this.__h[k]=v;return oh.apply(this,arguments)};
   XMLHttpRequest.prototype.send=function(b){var x=this;try{keep(x.__u,x.__m,x.__h||{},b);if(/export/i.test(x.__u||''))x.addEventListener('loadend',function(){var t='';try{if(!x.responseType||x.responseType==='text')t=(x.responseText||'').slice(0,160)}catch(e){}window.__noc.exp={s:x.status,ct:x.getResponseHeader('content-type'),t:t}})}catch(e){}return os.apply(this,arguments)};
   var of=window.fetch;if(of)window.fetch=function(i,o){try{o=o||{};var u=typeof i==='string'?i:i.url;var h={};
     var src=o.headers||{};if(src.forEach)src.forEach(function(v,k){h[k]=v});else for(var k in src)h[k]=src[k];keep(u,o.method,h,o.body)}catch(e){}return of.apply(this,arguments)};
  })();`;


  // Inside FM: desktop-width layout that you can pinch to zoom, and open Alarm Query once after login.
  const VIEW = `(function(){try{var W=1366,sc=Math.max(0.2,Math.min(1,(screen.width||400)/W));
   var m=document.querySelector('meta[name=viewport]');if(!m){m=document.createElement('meta');m.name='viewport';(document.head||document.documentElement).appendChild(m)}
   m.content='width='+W+', initial-scale='+sc+', minimum-scale=0.2, maximum-scale=5, user-scalable=yes';
   document.documentElement.style.touchAction='auto';document.body&&(document.body.style.touchAction='auto');
   }catch(e){}})();`;

  // FM may run its pages inside iframes: hook those too and copy what they record to the top page.
  const FRAMES = () => `(function(){if(window.__nocF)return;window.__nocF=1;var H=${JSON.stringify(HOOK)};
   setInterval(function(){var t=window.__noc||(window.__noc={});[].forEach.call(document.querySelectorAll('iframe'),function(f){try{var w=f.contentWindow,d=f.contentDocument;if(!d)return;
     if(!w.__noc){var sc=d.createElement('script');sc.text=H;(d.head||d.documentElement).appendChild(sc)}var n=w.__noc;if(!n)return;
     if(n.tpl&&(!t.tpl||n.tpl.at>t.tpl.at))t.tpl=n.tpl;if(n.auth){t.auth=n.auth;t.authKey=n.authKey}if(n.exp)t.exp=n.exp;if(n.log)t.flog=n.log}catch(e){}})},2000)})();`;

  // Green button inside FM that hides the FM window (keeps the login alive) and shows the NOC page.
  const BTN = `(function(){
   try{if(!document.getElementById('__nocbar')){var bar=document.createElement('div');bar.id='__nocbar';
     bar.style.cssText='position:fixed;left:50%;top:38px;transform:translateX(-50%);z-index:2147483647;display:flex;gap:8px';
     var mk=function(txt,fn){var b=document.createElement('button');b.textContent=txt;b.style.cssText='padding:10px 14px;border:0;border-radius:8px;background:#00463c;color:#fff;font:bold 14px sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.4)';b.onclick=fn;bar.appendChild(b);return b};
     mk('◀ NOC',function(){try{cordova_iab.postMessage(JSON.stringify({noc:'hide'}))}catch(e){}});
     var clk=function(t){t.scrollIntoView&&t.scrollIntoView({block:'center'});['mouseover','mousedown','mouseup','click'].forEach(function(k){t.dispatchEvent(new MouseEvent(k,{bubbles:true}))})};
     var vis=function(e){return !e.closest('#__nocbar')&&e.offsetParent!==null};
     var btn=function(){var c=[].slice.call(document.querySelectorAll('button,input[type=button],input[type=submit]')).filter(function(e){return vis(e)&&!e.disabled&&/^\\s*export\\s*$/i.test(e.value||e.textContent||'')});return c[c.length-1]};
     var icon=function(){return [].slice.call(document.querySelectorAll('[title],[aria-label],i,span,svg,a,button,img,use')).filter(function(e){var cn=typeof e.className==='string'?e.className:(e.className&&e.className.baseVal)||'';
       return vis(e)&&/export/i.test((e.getAttribute('title')||'')+' '+(e.getAttribute('aria-label')||'')+' '+cn+' '+(e.getAttribute('src')||'')+' '+(e.getAttribute('href')||e.getAttribute('xlink:href')||''))})[0]};
     var say=function(t){ex.textContent=t;setTimeout(function(){ex.textContent='Export'},3000)};
     var ex=mk('Export',function(){var b=btn();if(b){clk(b);say('Export pressed');return}
       var ic=icon();if(!ic){say('Tap FM export icon');return}clk(ic);
       setTimeout(function(){var b2=btn();if(b2){clk(b2);say('Export pressed')}else say('Tap Export in FM')},1500)});
     document.body.appendChild(bar)}}catch(e){}
  })();`;

  // Runs inside the FM page: repeats the recorded export with the page's current login.
  const PULL = tpl => `(function(){var t=${JSON.stringify(tpl)};var n=window.__noc||{};window.__noc_r={busy:1};
   var h={};for(var k in t.h)h[k]=t.h[k];if(n.auth)h[n.authKey||'Authorization']=n.auth;
   var body=t.b;
   if(typeof body==='string'&&t.at){var d=Date.now()-t.at,lim=60*864e5,p2=function(x){return(x<10?'0':'')+x};
     var fmt=function(ms,withT){var z=new Date(ms+5*3600e3);return z.getUTCFullYear()+'-'+p2(z.getUTCMonth()+1)+'-'+p2(z.getUTCDate())+(withT?'T':' ')+p2(z.getUTCHours())+':'+p2(z.getUTCMinutes())+':'+p2(z.getUTCSeconds())};
     body=body.replace(/\\b1[6-9]\\d{11}\\b/g,function(m){var v=+m;return Math.abs(v-t.at)<lim?String(v+d):m})
       .replace(/\\b(\\d{4})-(\\d{2})-(\\d{2})([ T])(\\d{2}):(\\d{2}):(\\d{2})\\b/g,function(m,Y,M,D,sep,h,mi,se){var v=Date.UTC(+Y,+M-1,+D,+h,+mi,+se)-5*3600e3;return Math.abs(v-t.at)<lim?fmt(v+d,sep==='T'):m})}
   if(t.b64){var bs=atob(t.b64),ua=new Uint8Array(bs.length);for(var j=0;j<bs.length;j++)ua[j]=bs.charCodeAt(j);body=ua}
   fetch(t.u,{method:t.m,headers:h,body:/^(GET|HEAD)$/i.test(t.m)?undefined:body,credentials:'include'}).then(function(r){
     if(!r.ok){window.__noc_r={err:'FM answered '+r.status+(r.status==401||r.status==403?' (login expired)':'')};return}
     return r.arrayBuffer().then(function(buf){var a=new Uint8Array(buf),s='';for(var i=0;i<a.length;i+=32768)s+=String.fromCharCode.apply(null,a.subarray(i,i+32768));
       window.__noc_r={ok:1,b64:btoa(s),type:r.headers.get('content-type')||''}})})
   .catch(function(e){window.__noc_r={err:String(e)}})})();`;

  const exec = code => new Promise(ok => ref ? ref.executeScript({ code }, r => ok(r && r[0])) : ok(undefined));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  // FM username/password: typed by you once on the FM login page, kept only in this app's storage on
  // this phone (never sent anywhere else), and filled in on the next login. The captcha stays manual.
  const CRED = 'noc_fm_cred';
  const getCred = () => { try { return JSON.parse(localStorage.getItem(CRED) || 'null'); } catch (e) { return null; } };
  const FILL = c => `(function(){try{var c=${JSON.stringify(c)};
   var vis=function(){return [].slice.call(document.querySelectorAll('input')).filter(function(e){return e.type!=='hidden'&&e.offsetParent!==null})};
   var pair=function(){var pw=document.querySelector('input[type=password]');if(!pw)return null;var ins=vis(),i=ins.indexOf(pw);return {u:i>0?ins[i-1]:null,p:pw}};
   var put=function(el,v){if(!el||!v||el.value)return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);
     el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}))};
   var f=pair();if(c&&f){put(f.u,c.u);put(f.p,c.p)}
   if(!window.__nocCred){window.__nocCred=1;var send=function(){var g=pair();if(g&&g.u&&g.u.value&&g.p.value){try{cordova_iab.postMessage(JSON.stringify({noc:'cred',u:g.u.value,p:g.p.value}))}catch(e){}}};
     document.addEventListener('click',function(e){var b=e.target&&e.target.closest&&e.target.closest('button,input[type=submit],a');if(b&&/log ?in|sign ?in/i.test(b.textContent||b.value||''))send()},true);
     document.addEventListener('keydown',function(e){if(e.key==='Enter')send()},true)}}catch(e){}})();`;

  const getTpl = () => { try { return JSON.parse(localStorage.getItem(LS.tpl) || 'null'); } catch (e) { return null; } };
  const fmUrl = () => localStorage.getItem(LS.url) || 'https://fm.zong.com.pk:8888/webgem/?a=b';
  const hm = d => d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Karachi' });

  function set(s) { status = s; paint(); if (box && /failed|elsewhere|could not/i.test(s)) box.style.display = ''; }

  function openFM() {
    if (ref) { ref.show(); return; }
    ref = cordova.InAppBrowser.open(fmUrl(), '_blank', 'location=no,fullscreen=no,hidden=no,clearcache=no,clearsessioncache=no,hidenavigationbuttons=no,zoom=yes,usewideviewport=yes,closebuttoncaption=Close FM');
    ref.addEventListener('message', e => { const d = e && e.data; if (!d) return; if (d.noc === 'hide') { ref.hide(); paint(); } if (d.noc === 'cred' && d.u && d.p) { localStorage.setItem(CRED, JSON.stringify({ u: d.u, p: d.p })); paint(); } });
    ref.addEventListener('loadstop', () => exec(HOOK + FRAMES() + BTN + VIEW + FILL(getCred())));
    const dl = e => { const u = e && e.url; if (u && /export/i.test(u) && !getTpl()) { localStorage.setItem(LS.tpl, JSON.stringify({ m: 'GET', u, h: {}, b: null, at: Date.now() })); localStorage.setItem(LS.auto, '1'); set('Export recorded (download link). Auto-pull is on.'); schedule(); pull(); } };
    ref.addEventListener('download', dl);
    ref.addEventListener('loadstart', dl);
    ref.addEventListener('loaderror', e => set('FM page failed to load: ' + (e && e.message || 'unknown error') + (e && e.sslerror != null ? ' (certificate problem ' + e.sslerror + ')' : '') + '. Check you are on the Zong network.'));
    ref.addEventListener('exit', () => { ref = null; clearInterval(timer); set('FM was closed, so auto-pull stopped. Tap FM login and sign in again. Next time use the green NOC button to leave FM.'); });
    set('Log in to FM and type the captcha. ' + (getTpl() ? 'Then tap the green NOC button (top).' : 'One-time setup: open Alarm Query, set Active only, Alarm Category = Commercial Power Failure + Rectifier Input Failure + Site Down, Sub region = Central-1 + Central-6, then tap Export. After that, logging in is all you do.'));
    watchForTemplate();
  }

  async function watchForTemplate() {
    for (let i = 0; ref; i++) {
      await sleep(3000);
      try {
      const busyMsg = await exec('/already logged in elsewhere/i.test(document.body&&document.body.innerText||"")');
      if (busyMsg === true && !/elsewhere/.test(status)) set('FM says this user is still logged in elsewhere. Log out of FM on your PC (or the other phone), or wait about 30 minutes for the old session to expire, then type a new captcha and log in again.');
      const tpl = await readPageTpl();
      const authed = String(await exec('!!(window.__noc||{}).auth')) === 'true';
      if (tpl && (!getTpl() || tpl.at > (getTpl().at || 0))) {
        localStorage.setItem(LS.tpl, JSON.stringify(tpl));
        set('Export recorded with your filters. From now on just log in: the app pulls every 10 min by itself.'); 
        localStorage.setItem(LS.auto, '1'); schedule(); if (await pull() && ref) ref.hide(); paint();
        return;
      }
      if (authed && getTpl()) { localStorage.setItem(LS.auto, '1'); set('FM logged in. Pulling now; auto-pull every 10 min.'); schedule(); if (await pull() && ref) ref.hide(); paint(); return; }
      } catch (e) { /* keep watching */ }
    }
  }

  // Log out properly so FM frees the single login (otherwise FM blocks the next login as "logged in elsewhere").
  async function logoutFM() {
    if (!ref) return;
    clearInterval(timer); ref.show(); set('Logging out of FM…');
    await exec(`(function(){var c=[].slice.call(document.querySelectorAll('a,button,span,li,div,i')).filter(function(e){var t=((e.textContent||'')+' '+(e.title||'')).trim();return /^(log ?out|sign ?out|logout|exit)$/i.test(t)||/log ?out|sign ?out/i.test(e.title||'')});
      if(c.length){var t=c[0];['mouseover','mousedown','mouseup','click'].forEach(function(k){t.dispatchEvent(new MouseEvent(k,{bubbles:true}))});return true}return false})()`);
    await sleep(3000);
    set('If FM is still logged in, open its user menu (top right) and tap Logout, then tap the green NOC button.');
  }

  async function readPageTpl() {
    try { const j = await exec('JSON.stringify((window.__noc||{}).tpl||null)'); const t = typeof j === 'string' ? JSON.parse(j) : j; return t && t.u ? t : null; } catch (e) { return null; }
  }
  async function adoptPageTpl() {
    const t = await readPageTpl();
    if (t && (!getTpl() || t.at > (getTpl().at || 0))) { localStorage.setItem(LS.tpl, JSON.stringify(t)); localStorage.setItem(LS.auto, '1'); schedule(); return true; }
    return false;
  }

  async function diagnose() {
    if (ref && await adoptPageTpl()) { set('Export saved from FM. Auto-pull is on. Pulling now…'); await pull(); }
    const saved = getTpl();
    let info = 'FM window: ' + (ref ? 'open' : 'not open') + '. Saved export: ' + (saved ? saved.m + ' ' + saved.u.replace(/^https?:\/\/[^/]+/, '').slice(0, 60) : 'none') + '. Auto: ' + (localStorage.getItem(LS.auto) === '1' ? 'on' : 'off') + (lastPull ? '. Last pull ' + hm(lastPull) : '. No pull yet') + '.';
    if (ref) {
      const r = await exec('JSON.stringify({auth:!!(window.__noc||{}).auth,tpl:!!(window.__noc||{}).tpl,exp:(window.__noc||{}).exp||null,log:((window.__noc||{}).log||[]).slice(-5),flog:((window.__noc||{}).flog||[]).slice(-5),frames:document.querySelectorAll("iframe").length,page:location.pathname+location.hash})');
      try { const d = JSON.parse(r); info += ' Logged in: ' + (d.auth ? 'yes' : 'no') + '. Export seen: ' + (d.tpl ? 'yes' : 'no') + (d.exp ? ' (FM answered ' + d.exp.s + ' ' + (d.exp.ct || '') + ' ' + (d.exp.t || '') + ')' : '') + '. Frames: ' + d.frames + '. Page: ' + d.page + '. Recent: ' + d.log.concat(d.flog).join(' | '); } catch (e) { info += ' (could not read FM page)'; }
    }
    set(info);
  }

  async function pull() {
    if (busy) return;
    if (!getTpl() && ref) await adoptPageTpl();
    const tpl = getTpl();
    if (!tpl) { set('Press Export once in FM so the app can learn the export.'); return; }
    if (!ref) { set('FM is not open. Tap FM login.'); return; }
    busy = true; set('Pulling alarms from FM…');
    try {
      await exec(PULL(tpl));
      let r = null;
      for (let i = 0; i < 60; i++) { await sleep(2000); const s = await exec('JSON.stringify(window.__noc_r||null)'); r = s && JSON.parse(s); if (r && !r.busy) break; }
      if (!r || r.busy) throw new Error('FM did not answer in 2 minutes');
      if (r.err) throw new Error(r.err);
      if (!r.b64.startsWith('UEsD')) throw new Error('FM sent something that is not an Excel file (' + (r.type || 'unknown') + ')');
      const bin = atob(r.b64), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const now = new Date();
      const name = `FM_auto_${now.toISOString().slice(0, 16).replace(/[-:T]/g, '')}.xlsx`;
      const file = new File([u8], name, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      if (typeof window.nocImportFM !== 'function') throw new Error('Dashboard importer unavailable');
      await window.nocImportFM(file);
      lastPull = now; set(`Last pull ${hm(now)} PKT. Next at ${hm(new Date(now.getTime() + EVERY))}.`); return true;
    } catch (e) {
      set('FM pull failed at ' + hm(new Date()) + ': ' + e.message + (/expired|401|403/.test(e.message) ? '. Tap FM login and sign in again.' : ''));
    return false;
    } finally { busy = false; }
  }

  function schedule() { clearInterval(timer); if (localStorage.getItem(LS.auto) === '1') timer = setInterval(pull, EVERY); }

  // Small FM panel above the uploader badge.
  let box;
  function paint() {
    if (!box) return;
    const auto = localStorage.getItem(LS.auto) === '1';
    box.innerHTML = `<b>FM auto-pull</b><div style="margin:4px 0;opacity:.9">${status}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button data-fm="open">FM login</button><button data-fm="pull">Pull now</button>
        <button data-fm="auto">${auto ? 'Auto: on (10 min)' : 'Auto: off'}</button><button data-fm="url">FM address</button>
        ${getTpl() ? '<button data-fm="reset">Re-learn export</button>' : ''}${ref ? '<button data-fm="logout">Log out FM</button>' : ''}${getCred() ? '<button data-fm="forget">Forget FM login</button>' : ''}<button data-fm="diag">Check</button></div>`;
  }
  document.addEventListener('deviceready', () => {
    if (!isApp()) return;
    box = document.createElement('div');
    box.style.cssText = 'position:fixed;right:8px;bottom:calc(44px + var(--noc-nav, 0px));z-index:40;background:#0b1512;color:#fff;font:12.5px Inter,system-ui,sans-serif;padding:8px 10px;border-radius:10px;max-width:min(360px,92vw);opacity:.95';
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-fm]'); if (!b) return;
      const k = b.dataset.fm;
      if (k === 'open') openFM();
      else if (k === 'pull') pull();
      else if (k === 'auto') { localStorage.setItem(LS.auto, localStorage.getItem(LS.auto) === '1' ? '0' : '1'); schedule(); paint(); }
      else if (k === 'url') { const v = prompt('FM address', fmUrl()); if (v) localStorage.setItem(LS.url, v.trim()); paint(); }
      else if (k === 'logout') logoutFM();
      else if (k === 'diag') diagnose();
      else if (k === 'forget') { localStorage.removeItem(CRED); set('Saved FM username and password removed from this phone.'); }
      else if (k === 'reset') { localStorage.removeItem(LS.tpl); set('Open FM and press Export once to record it again.'); }
    });
    const st = document.createElement('style'); st.textContent = '[data-fm]{min-height:32px;padding:4px 8px;font-size:12.5px;background:#00463c;color:#fff;border:0;border-radius:6px}';
    document.head.appendChild(st);
    document.body.appendChild(box); paint(); schedule();
    // Tab bar: NOC dashboard, FM (in-app login and session), Auto-pull status panel.
    box.style.display = 'none';
    document.documentElement.style.setProperty('--noc-nav', '58px');
    document.body.style.paddingBottom = '70px';
    const nav = document.createElement('nav');
    nav.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:58px;z-index:45;display:flex;background:#0b1512;border-top:1px solid #1f3a33;font:600 13px Inter,system-ui,sans-serif;padding-bottom:env(safe-area-inset-bottom)';
    const tabs = [['noc', '\u{1F4CA}', 'NOC'], ['fm', '\u{1F4E1}', 'FM'], ['auto', '⏱', 'Auto-pull']];
    nav.innerHTML = tabs.map(([k, i, t]) => `<button data-tab="${k}" style="flex:1;background:none;border:0;color:#cfe;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;font:inherit"><span style="font-size:18px">${i}</span><span>${t}</span></button>`).join('');
    const mark = k => nav.querySelectorAll('[data-tab]').forEach(b => { b.style.color = b.dataset.tab === k ? '#7fffd4' : '#cfe'; });
    nav.addEventListener('click', e => {
      const b = e.target.closest('[data-tab]'); if (!b) return;
      const k = b.dataset.tab;
      if (k === 'noc') { box.style.display = 'none'; window.scrollTo({ top: 0, behavior: 'smooth' }); mark('noc'); }
      else if (k === 'fm') { openFM(); mark('fm'); setTimeout(() => mark('noc'), 1500); }
      else { box.style.display = box.style.display === 'none' ? '' : 'none'; mark(box.style.display === 'none' ? 'noc' : 'auto'); }
    });
    document.body.appendChild(nav); mark('noc');
  });
})();
