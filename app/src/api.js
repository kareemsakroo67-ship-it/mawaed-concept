const API=(import.meta.env.VITE_API_URL||'').replace(/\/$/,'');
export const LIVE=!!API;
async function call(path,opt={},token){
 let r;try{r=await fetch(API+path,{...opt,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}})}catch{const e=new Error('network');e.code='network';throw e}
 let j=null;try{j=await r.json()}catch{}
 if(!r.ok){const e=new Error((j&&j.error)||'error');e.code=(j&&j.error)||'error';e.status=r.status;throw e}
 return j}
const real={
 listSlots:d=>call('/api/slots?date='+d),
 createBooking:p=>call('/api/bookings',{method:'POST',body:JSON.stringify({service:p.service,date:p.date,hour:p.hour,name:p.name,phone:p.phone,note:p.note})}),
 adminLogin:async pw=>(await call('/api/admin/login',{method:'POST',body:JSON.stringify({password:pw})})).token,
 listBookings:(_,t)=>call('/api/admin/bookings',{},t),
 cancelBooking:p=>call('/api/bookings/cancel',{method:'POST',body:JSON.stringify({code:p.code,phone:p.phone})}),
 summary:(t)=>call('/api/admin/summary',{},t),
 setStatus:(id,s,t)=>call('/api/admin/bookings/'+id,{method:'PATCH',body:JSON.stringify({status:s})},t)};
// Data layer. This version is a MOCK that stores data in the browser (localStorage).
// Every function is async and has the same shape the real REST API will have,
// so the React code does not change when the Cloudflare Worker + D1 backend replaces it.
const KEY='mawaed_demo_v1';
export const SERVICES=[{id:'portrait',minutes:45},{id:'family',minutes:60},{id:'product',minutes:90}];
export const HOURS=[10,11,12,13,14,15,16,17];
const wait=()=>new Promise(r=>setTimeout(r,250));
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||seed()}catch{return seed()}};
const save=d=>{try{localStorage.setItem(KEY,JSON.stringify(d))}catch{}};
export const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
// "Today" in the studio's time zone (Cairo), so the day list matches what the server accepts.
const cairoToday=()=>{const p=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(x=>[x.type,x.value]));return new Date(Date.UTC(+p.year,+p.month-1,+p.day))};
export function days(){const o=[];const d=cairoToday();for(let i=0;o.length<7;i++){const x=new Date(d.getTime()+i*864e5);if(x.getUTCDay()!==5)o.push(x.toISOString().slice(0,10))}return o}
function seed(){const d=days().slice(1);const b=[
 {id:1,code:'MW-1001',service:'portrait',date:d[0],hour:11,name:'Demo Client A',phone:'0100000001',note:'',status:'confirmed'},
 {id:2,code:'MW-1002',service:'family',date:d[0],hour:14,name:'Demo Client B',phone:'0100000002',note:'',status:'pending'},
 {id:3,code:'MW-1003',service:'product',date:d[1],hour:10,name:'Demo Client C',phone:'0100000003',note:'',status:'pending'}];
 const x={next:4,bookings:b};save(x);return x}
async function m_listSlots(date){await wait();const d=load();const taken=d.bookings.filter(b=>b.date===date&&b.status!=='cancelled').map(b=>b.hour);return HOURS.map(h=>({hour:h,free:!taken.includes(h),reason:taken.includes(h)?'taken':null}))}
async function m_cancel(p){await wait();const d=load();const m=String(p.code||'').trim().toUpperCase().match(/^MW-(\d+)$/);const dg=s=>String(s||'').replace(/\D/g,'');
 const b=m&&d.bookings.find(x=>x.id===Number(m[1])-1000&&dg(x.phone)===dg(p.phone));
 if(!b){const e=new Error('not_found');e.code='not_found';throw e}
 if(b.status==='cancelled'){const e=new Error('already_cancelled');e.code='already_cancelled';throw e}
 b.status='cancelled';save(d);return{code:b.code,service:b.service,date:b.date,hour:b.hour,status:b.status}}
async function m_summary(){await wait();const d=load();const t=days()[0];const w=new Date(Date.parse(t)+6*864e5).toISOString().slice(0,10);const a=d.bookings.filter(b=>b.status!=='cancelled'&&b.date>=t);
 return{today:a.filter(b=>b.date===t).length,week:a.filter(b=>b.date<=w).length,pending:a.filter(b=>b.status==='pending').length,confirmed:a.filter(b=>b.status==='confirmed').length}}
async function m_createBooking(p){await wait();const d=load();
 if(d.bookings.some(b=>b.date===p.date&&b.hour===p.hour&&b.status!=='cancelled')){const e=new Error('taken');e.code='taken';throw e}
 const id=d.next++;const b={id,code:'MW-'+(1000+id),service:p.service,date:p.date,hour:p.hour,name:p.name.trim().slice(0,60),phone:p.phone.trim().slice(0,20),note:(p.note||'').trim().slice(0,200),status:'pending'};
 d.bookings.push(b);save(d);return b}
async function m_adminLogin(pw){await wait();if(pw==='demo')return 'demo-token';const e=new Error('bad');e.code='bad';throw e}
async function m_listBookings(){await wait();return load().bookings.slice().sort((a,b)=>(a.date+String(a.hour).padStart(2,'0')).localeCompare(b.date+String(b.hour).padStart(2,'0')))}
async function m_setStatus(id,status){await wait();const d=load();const b=d.bookings.find(x=>x.id===id);if(b)b.status=status;save(d);return b}
async function m_resetDemo(){localStorage.removeItem(KEY);seed()}

export const listSlots=(...a)=>LIVE?real.listSlots(...a):m_listSlots(...a);
export const createBooking=(...a)=>LIVE?real.createBooking(...a):m_createBooking(...a);
export const adminLogin=(...a)=>LIVE?real.adminLogin(...a):m_adminLogin(...a);
export const listBookings=(_,t)=>LIVE?real.listBookings(_,t):m_listBookings();
export const setStatus=(id,s,t)=>LIVE?real.setStatus(id,s,t):m_setStatus(id,s);
export const cancelBooking=(...a)=>LIVE?real.cancelBooking(...a):m_cancel(...a);
export const summary=(t)=>LIVE?real.summary(t):m_summary();
export const resetDemo=()=>LIVE?Promise.resolve():m_resetDemo();
