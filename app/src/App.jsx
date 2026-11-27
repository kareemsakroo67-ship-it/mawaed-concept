import React,{useEffect,useRef,useState} from 'react';
import {T} from './i18n.js';
import * as api from './api.js';
const PORT='https://kareemsakroo67-ship-it.github.io/';
function useLang(){const [l,setL]=useState(()=>{try{return localStorage.getItem('ks_lang')||'en'}catch{return 'en'}});
 useEffect(()=>{const d=document.documentElement;d.lang=l;d.dir=l==='ar'?'rtl':'ltr';try{localStorage.setItem('ks_lang',l)}catch{}},[l]);return [l,setL]}
const nf=(l,n)=>new Intl.NumberFormat(l==='ar'?'ar-EG':'en-US',{useGrouping:false}).format(n);
const fmtDay=(l,s)=>new Intl.DateTimeFormat(l==='ar'?'ar-EG':'en-GB',{weekday:'short',day:'numeric',month:'short'}).format(new Date(s+'T12:00:00'));
const fmtHour=(l,h)=>l==='ar'?'\u2068'+nf(l,h>12?h-12:h)+' '+(h>=12?'م':'ص')+'\u2069':nf(l,h>12?h-12:h)+':00 '+(h>=12?'PM':'AM');
const L=({children})=><bdi dir="ltr">{children}</bdi>;
function Book({l,t}){
 const [svc,setSvc]=useState(null),[day,setDay]=useState(null),[slots,setSlots]=useState(null),[hour,setHour]=useState(null);
 const [f,setF]=useState({name:'',phone:'',note:''}),[err,setErr]=useState(''),[done,setDone]=useState(null),[busy,setBusy]=useState(false);
 const D=api.days();const live=useRef(null);
 useEffect(()=>{setHour(null);setSlots(null);if(!day)return;let on=true;api.listSlots(day).then(s=>on&&setSlots(s));return()=>{on=false}},[day]);
 async function submit(e){e.preventDefault();setErr('');
  const digits=f.phone.replace(/\D/g,'');
  if(!svc||!day||hour===null){setErr(t.errSlot);return}
  if(f.name.trim().length<2){setErr(t.errName);return}
  if(digits.length<8||digits.length>15){setErr(t.errPhone);return}
  setBusy(true);try{const b=await api.createBooking({service:svc,date:day,hour,...f});setDone(b)}
  catch(x){setErr(x.code==='taken'?t.errTaken:x.code==='past_slot'?t.errPast:x.code==='too_many_requests'?t.errRate:x.code==='network'?t.errNet:t.errGeneric);if(x.code==='taken'||x.code==='past_slot'){setHour(null);setSlots(await api.listSlots(day))}}setBusy(false)}
 if(done)return <section className="card ok" aria-live="polite"><h2>✓ {t.ok} <L>{done.code}</L></h2><p>{t.services[done.service][0]} · {fmtDay(l,done.date)} · {fmtHour(l,done.hour)}</p><p className="muted">{t.okNote}</p><p className="save">{t.saveCode}</p><button className="btn" onClick={()=>{setDone(null);setSvc(null);setDay(null);setF({name:'',phone:'',note:''})}}>{t.newBooking}</button></section>;
 return <form onSubmit={submit} noValidate>
  <fieldset className="card"><legend>{t.s1}</legend><div className="grid">{api.SERVICES.map(s=><button type="button" key={s.id} className={'opt'+(svc===s.id?' on':'')} aria-pressed={svc===s.id} onClick={()=>setSvc(s.id)}><b>{t.services[s.id][0]}</b><span>{t.services[s.id][1]}</span><small>{nf(l,s.minutes)} {t.dur}</small></button>)}</div></fieldset>
  <fieldset className="card"><legend>{t.s2}</legend><div className="row">{D.map(d=><button type="button" key={d} className={'chip'+(day===d?' on':'')} aria-pressed={day===d} onClick={()=>setDay(d)}>{fmtDay(l,d)}</button>)}</div></fieldset>
  <fieldset className="card"><legend>{t.s3}</legend>{!day?<p className="muted">{t.pick}</p>:!slots?<p className="muted" role="status">…</p>:<div className="row">{slots.map(s=><button type="button" key={s.hour} disabled={!s.free} className={'chip'+(hour===s.hour?' on':'')} aria-pressed={hour===s.hour} onClick={()=>setHour(s.hour)}><span className="tm">{fmtHour(l,s.hour)}</span>{!s.free&&<small> · {s.reason==='past'?t.past:t.full}</small>}</button>)}</div>}</fieldset>
  <fieldset className="card"><legend>{t.s4}</legend>
   <label htmlFor="nm">{t.name}</label><input id="nm" autoComplete="name" value={f.name} onChange={e=>setF({...f,name:e.target.value})} maxLength={60}/>
   <label htmlFor="ph">{t.phone}</label><input id="ph" type="tel" inputMode="tel" autoComplete="tel" dir="ltr" value={f.phone} onChange={e=>setF({...f,phone:e.target.value})} maxLength={20}/>
   <label htmlFor="nt">{t.note}</label><input id="nt" value={f.note} onChange={e=>setF({...f,note:e.target.value})} maxLength={200}/>
   <p className="err" role="alert">{err}</p>
   <button className="btn" disabled={busy}>{t.submit}</button></fieldset></form>}
function Manage({t}){
 const [f,setF]=useState({code:'',phone:''}),[err,setErr]=useState(''),[done,setDone]=useState(null),[busy,setBusy]=useState(false);
 async function go(e){e.preventDefault();setErr('');setDone(null);
  if(!/^mw-\d{4,9}$/i.test(f.code.trim())||f.phone.replace(/\D/g,'').length<8){setErr(t.errNotFound);return}
  setBusy(true);try{setDone(await api.cancelBooking(f))}catch(x){setErr(x.code==='already_cancelled'?t.errAlready:x.code==='too_late'?t.errLate:x.code==='too_many_requests'?t.errRate:x.code==='network'?t.errNet:x.code==='not_found'?t.errNotFound:t.errGeneric)}setBusy(false)}
 return <form className="card" onSubmit={go} noValidate><h2>{t.mgH}</h2><p className="muted">{t.mgSub}</p>
  <label htmlFor="mc">{t.mgCode}</label><input id="mc" dir="ltr" autoComplete="off" placeholder="MW-1001" value={f.code} onChange={e=>setF({...f,code:e.target.value})} maxLength={14}/>
  <label htmlFor="mp">{t.mgPhone}</label><input id="mp" type="tel" inputMode="tel" dir="ltr" autoComplete="tel" value={f.phone} onChange={e=>setF({...f,phone:e.target.value})} maxLength={20}/>
  <p className="err" role="alert">{err}</p>
  {done&&<p className="okmsg" role="status">✓ <L>{done.code}</L> · {t.mgDone}</p>}
  <button className="btn" disabled={busy}>{t.mgBtn}</button></form>}
function Owner({l,t}){
 const [tok,setTok]=useState(null),[pw,setPw]=useState(''),[bad,setBad]=useState(false),[rows,setRows]=useState(null),[sm,setSm]=useState(null);
 const refresh=()=>{api.summary(tok).then(setSm).catch(()=>{});return api.listBookings(null,tok).then(setRows).catch(()=>setTok(null))};
 useEffect(()=>{if(tok)refresh()},[tok]);
 async function login(e){e.preventDefault();setBad(false);try{setTok(await api.adminLogin(pw))}catch(x){setBad(x.code==='network'?'net':x.code==='too_many_requests'?'rate':'bad')}}
 if(!tok)return <form className="card" onSubmit={login}><h2>{t.ownerH}</h2><p className="muted">{api.LIVE?t.ownerLive:t.ownerSub}</p><label htmlFor="pw">{t.pass}</label><input id="pw" type="password" autoComplete="off" dir="ltr" value={pw} onChange={e=>setPw(e.target.value)}/>{!api.LIVE&&<p className="muted">{t.hint}</p>}<p className="err" role="alert">{bad==='net'?t.errNet:bad==='rate'?t.errRate:bad?t.bad:''}</p><button className="btn">{t.login}</button></form>;
 const set=async(id,s)=>{await api.setStatus(id,s,tok);refresh()};
 return <section className="card"><div className="spread"><h2>{t.ownerH}</h2><span>{!api.LIVE&&<button className="btn o" onClick={()=>{api.resetDemo().then(refresh)}}>{t.reset}</button>} <button className="btn o" onClick={()=>setTok(null)}>{t.logout}</button></span></div>
  {sm&&<><ul className="sum" aria-label={t.ownerH}>{['today','week','pending','confirmed'].map(k=><li key={k}><b>{nf(l,sm[k])}</b><span>{t.sum[k]}</span></li>)}</ul><p className="muted">{t.sumNote}</p></>}
  {!rows?<p role="status">…</p>:!rows.length?<p>{t.empty}</p>:<ul className="bl">{rows.map(b=><li key={b.id} className="bk"><div className="spread"><b className="nw"><L>{b.code}</L></b><span className={'st '+b.status}>{t.status[b.status]}</span></div><div>{t.services[b.service][0]}</div><div className="muted">{fmtDay(l,b.date)} · {fmtHour(l,b.hour)}</div><div>{b.name} · <small dir="ltr" className="nw">{b.phone}</small></div><div>{b.status==='pending'&&<button className="btn s" onClick={()=>set(b.id,'confirmed')}>{t.confirm}</button>} {b.status!=='cancelled'&&<button className="btn s o" onClick={()=>set(b.id,'cancelled')}>{t.cancel}</button>}</div></li>)}</ul>}</section>}
export default function App(){
 const [l,setL]=useLang();const t=T[l];const [v,setV]=useState('book');
 return <><a className="skip" href="#main">Skip to content</a><header><a className="back" href={PORT}>← {t.back}</a><strong className="brand"><span className="logo" aria-hidden="true">M</span>{t.brand}</strong>
  <nav aria-label="Main"><button className={v==='book'?'on':''} aria-current={v==='book'?'page':undefined} onClick={()=>setV('book')}>{t.nav_book}</button><button className={v==='manage'?'on':''} aria-current={v==='manage'?'page':undefined} onClick={()=>setV('manage')}>{t.nav_manage}</button><button className={v==='owner'?'on':''} aria-current={v==='owner'?'page':undefined} onClick={()=>setV('owner')}>{t.nav_owner}</button></nav>
  <button className="lg" aria-label={t.langLabel} onClick={()=>setL(l==='en'?'ar':'en')}>{t.lang}</button></header>
  <main id="main"><span className="tag">{t.tag}</span>{v==="book"&&<><h1>{t.h1}</h1><p className="lead">{t.sub}</p></>}
   <p className="mock" role="note">{api.LIVE?t.live:t.mock}</p>
   {v==='book'?<Book l={l} t={t}/>:v==='manage'?<Manage t={t}/>:<Owner l={l} t={t}/>}</main>
  <footer>{t.footer}</footer></>}
