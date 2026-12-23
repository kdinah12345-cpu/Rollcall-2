// On-device storage, PIN lock, backup and restore
(()=>{
const mem=new Map(),subs={};let idb,me;
const req=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const ready=(async()=>{const o=indexedDB.open('rollcall',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');idb=await req(o);
  const s=idb.transaction('kv').objectStore('kv'),[k,v]=await Promise.all([req(s.getAllKeys()),req(s.getAll())]);k.forEach((x,i)=>mem.set(x,v[i]));navigator.storage?.persist?.()})();
const put=(k,v)=>new Promise((ok,no)=>{const t=idb.transaction('kv','readwrite');t.objectStore('kv').put(v,k);t.oncomplete=()=>{mem.set(k,v);ok()};t.onerror=t.onabort=()=>no(t.error)});
const snap=c=>({docs:[...mem].filter(([k])=>k.startsWith(c+'/')).map(([k,v])=>({id:k.slice(c.length+1),exists:true,data:()=>v}))});
const emit=c=>(subs[c]||[]).forEach(f=>f(snap(c)));
const doc=p=>{const c=p.split('/')[0];const set=async v=>{await put(p,{...v,u:Date.now()});emit(c)};
  return{get:async()=>({exists:mem.has(p),data:()=>mem.get(p)}),set,update:v=>set({...mem.get(p),...v})}};
const query=(c,tests)=>({where:(f,op,x)=>query(c,[...tests,d=>op=='>='?d[f]>=x:d[f]<=x]),get:async()=>({docs:snap(c).docs.filter(d=>tests.every(t=>t(d.data())))})});
const db={doc,collection:c=>({...query(c,[]),doc:id=>doc(c+'/'+id),onSnapshot:f=>{if(c=='staff')return f({docs:[{id:me.name,data:()=>me}]});(subs[c]||=[]).push(f);f(snap(c))}})};
const hash=async t=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(t)))].join('.');
const unlock=ready.then(()=>new Promise(done=>{
  const u=mem.get('device/user'),el=document.createElement('form');
  el.style.cssText='position:fixed;inset:0;background:var(--bg);padding:48px 24px;z-index:9;overflow:auto';
  el.innerHTML=(u?'<h1>Enter your PIN</h1>':'<h1>Register this device</h1><p><input name="n" placeholder="Your name" required></p><p><select name="r"><option value="teacher">Class teacher</option><option value="matron">Matron</option><option value="warden">Warden</option></select></p><p><label>Class (teachers) <select name="c">'+[1,2,3,4,5,6].map(n=>`<option value="${n}">S${n}</option>`).join('')+'</select></label></p>')+'<p><input name="p" type="password" inputmode="numeric" minlength="4" placeholder="PIN, 4 or more digits" required></p><button class="on">Continue</button><p role="alert"></p>';
  document.body.append(el);
  el.onsubmit=async e=>{e.preventDefault();const v=Object.fromEntries(new FormData(el)),pin=await hash(v.p);
    if(u&&u.pin!=pin)return el.querySelector('[role=alert]').textContent='Wrong PIN.';
    me=u||{name:v.n.trim(),role:v.r,c:v.c,pin};if(!u)await put('device/user',me);el.remove();tools();done()};
}));
async function save(filename,data){
  const file=new File([data],filename,{type:filename.endsWith('.csv')?'text/csv':'application/json'});
  if(/Android|iPhone|iPad/.test(navigator.userAgent)&&navigator.canShare?.({files:[file]}))return navigator.share({files:[file]});
  const a=document.createElement('a');a.href=URL.createObjectURL(file);a.download=filename;a.click();
}
function tools(){
  const d=document.createElement('div');d.className='row';d.style.cssText='max-width:760px;margin:24px auto;padding:0 16px';
  d.innerHTML='<button>Back up / share data</button><label>Restore or merge a backup <input type="file" accept=".json,application/json"></label>';
  document.body.append(d);
  d.querySelector('button').onclick=()=>save(`rollcall_${me.name}_${new Date().toISOString().slice(0,10)}.json`,JSON.stringify([...mem].filter(([k])=>/^(learners|roll)\//.test(k)))).catch(()=>{});
  d.querySelector('input').onchange=async e=>{try{let n=0;
    for(const[k,v]of JSON.parse(await e.target.files[0].text()))if(/^(learners|roll)\//.test(k)&&(v.u||0)>(mem.get(k)?.u||0)){await put(k,v);n++}
    emit('learners');alert(n+' records added or updated.')}catch{alert('That file could not be read.')}e.target.value=''};
}
const api={db,user:{id:async()=>me.name,isOwner:async()=>false,profiles:async ids=>Object.fromEntries(ids.map(i=>[i,{name:i}]))},
  assets:{upload:b=>new Promise(ok=>{const r=new FileReader();r.onload=()=>ok({id:r.result});r.readAsDataURL(b)}),delete:async()=>{}},
  downloads:{save:({filename,data})=>save(filename,data)}};
window.claude={use:async n=>{await unlock;return api[n]}};
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
})();
