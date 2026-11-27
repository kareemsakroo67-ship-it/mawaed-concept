// Unit tests for the Mawaed Worker with a fake clock and an in-memory SQLite database (node:sqlite).
// Same Worker code and same schema.sql as production. Run: node --experimental-sqlite unit.mjs
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
const schema = fs.readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const RealDate = Date;
let fakeNow = null; // ms since epoch (UTC)
globalThis.Date = class extends RealDate { constructor(...a) { if (a.length === 0 && fakeNow !== null) super(fakeNow); else super(...a); } static now() { return fakeNow ?? RealDate.now(); } };
const { default: worker } = await import('../src/index.js');
function mkEnv() {
  const db = new DatabaseSync(':memory:'); db.exec(schema);
  const wrap = (sql, args = []) => ({
    bind: (...a) => wrap(sql, a),
    run: async () => { db.prepare(sql).run(...args); return {}; },
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
  });
  return { DB: { prepare: (s) => wrap(s) }, ADMIN_PASSWORD: 'unit-test-password' };
}
const call = async (env, method, path, body, token, ip) => {
  const r = await worker.fetch(new Request('https://x.test' + path, { method, headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip || '10.9.9.9', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined }), env);
  return { status: r.status, body: await r.json() };
};
// Cairo is UTC+2 on these dates (winter time). 2026-11-30 is a Monday.
const at = (iso) => { fakeNow = RealDate.parse(iso); };
let pass = 0, fail = 0; const lines = [];
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; lines.push((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  got ' + JSON.stringify(got) + ' want ' + JSON.stringify(want))); };
const person = { name: 'Unit Tester', phone: '01012345678', note: '' };
let env = mkEnv();

// --- 1. past and too-late slots (Mon 30 Nov 2026, Cairo clock 12:30 = 10:30 UTC)
at('2026-11-30T10:30:00Z');
let s = await call(env, 'GET', '/api/slots?date=2026-11-30');
eq('12:30 Cairo: 10, 11, 12 are past and 13:00 (starts in 30 min) is inside the 60 min notice', s.body.filter((x) => x.reason === 'past').map((x) => x.hour), [10, 11, 12, 13]);
eq('12:30 Cairo: 14:00 is free', s.body.find((x) => x.hour === 14).free, true);
let r = await call(env, 'POST', '/api/bookings', { service: 'portrait', date: '2026-11-30', hour: 11, ...person });
eq('POST past hour today -> 400 past_slot', [r.status, r.body.error], [400, 'past_slot']);
r = await call(env, 'POST', '/api/bookings', { service: 'portrait', date: '2026-11-30', hour: 13, ...person });
eq('POST hour inside the notice window -> 400 past_slot', [r.status, r.body.error], [400, 'past_slot']);
r = await call(env, 'POST', '/api/bookings', { service: 'portrait', date: '2026-11-30', hour: 14, ...person });
eq('POST 14:00 (90 min away) -> 201', r.status, 201);
const code1 = r.body.code;
at('2026-11-30T11:00:00Z'); // 13:00 Cairo
s = await call(env, 'GET', '/api/slots?date=2026-11-30');
eq('13:00 Cairo: 14:00 is exactly 60 min away (allowed) and shows taken, 15:00 is free', [s.body.find((x) => x.hour === 14).reason, s.body.find((x) => x.hour === 15).free], ['taken', true]);
// studio date, not UTC date: 23:30 UTC on 29 Nov is already 01:30 on 30 Nov in Cairo
at('2026-11-29T23:30:00Z');
s = await call(env, 'GET', '/api/slots?date=2026-11-29');
eq('01:30 Cairo on 30 Nov: 29 Nov is yesterday -> 400 bad_date', [s.status, s.body.error], [400, 'bad_date']);
s = await call(env, 'GET', '/api/slots?date=2026-11-30');
eq('01:30 Cairo on 30 Nov: no hour is past (10:00 is 8.5 h away); only 14:00 is taken', s.body.filter((x) => !x.free).map((x) => [x.hour, x.reason]), [[14, 'taken']]);
s = await call(env, 'GET', '/api/slots?date=2026-12-04');
eq('Friday 4 Dec is closed -> bad_date', s.body.error, 'bad_date');

// --- 2. client cancel by code + phone
env = mkEnv(); at('2026-11-30T08:00:00Z'); // 10:00 Cairo
r = await call(env, 'POST', '/api/bookings', { service: 'family', date: '2026-12-01', hour: 12, ...person });
const code = r.body.code;
r = await call(env, 'POST', '/api/bookings/cancel', { code, phone: '01099999999' });
eq('cancel with wrong phone -> 404 not_found', [r.status, r.body.error], [404, 'not_found']);
r = await call(env, 'POST', '/api/bookings/cancel', { code: 'MW-9999', phone: '01012345678' });
eq('cancel unknown code -> same 404 not_found', [r.status, r.body.error], [404, 'not_found']);
r = await call(env, 'POST', '/api/bookings/cancel', { code, phone: '+20 10 1234 5679' });
eq('cancel with a phone that differs in the last digit (international format) -> 404', r.status, 404);
r = await call(env, 'POST', '/api/bookings/cancel', { code: code.toLowerCase(), phone: '+20 10 1234 5678' });
eq('cancel with right code (lowercase) and the same phone written as +20 10 1234 5678 -> 200 cancelled', [r.status, r.body.status, r.body.code], [200, 'cancelled', code]);
eq('cancel reply has no phone or name', Object.keys(r.body).sort(), ['code', 'date', 'hour', 'service', 'status']);
r = await call(env, 'POST', '/api/bookings/cancel', { code, phone: '01012345678' });
eq('cancel twice -> 409 already_cancelled', [r.status, r.body.error], [409, 'already_cancelled']);
s = await call(env, 'GET', '/api/slots?date=2026-12-01');
eq('the cancelled hour is free again', s.body.find((x) => x.hour === 12).free, true);
r = await call(env, 'POST', '/api/bookings', { service: 'family', date: '2026-12-01', hour: 12, ...person });
eq('rebooking the cancelled hour -> 201', r.status, 201);
// too late to cancel: booking for today that already started
env = mkEnv(); at('2026-11-30T07:00:00Z'); // 09:00 Cairo
r = await call(env, 'POST', '/api/bookings', { service: 'portrait', date: '2026-11-30', hour: 11, ...person });
const cl = r.body.code; at('2026-11-30T09:30:00Z'); // 11:30 Cairo, the session has started
r = await call(env, 'POST', '/api/bookings/cancel', { code: cl, phone: person.phone });
eq('cancel after the session started -> 400 too_late', [r.status, r.body.error], [400, 'too_late']);
// rate limit on cancel guesses
env = mkEnv(); at('2026-11-30T08:00:00Z'); let last;
for (let i = 0; i < 12; i++) last = await call(env, 'POST', '/api/bookings/cancel', { code: 'MW-1001', phone: '01000000000' }, null, '10.7.7.7');
eq('11th+ cancel attempt from one address -> 429', last.status, 429);

// --- 3. owner summary
env = mkEnv(); at('2026-11-30T08:00:00Z'); // Mon 10:00 Cairo
const mk = async (date, hour, extra = {}) => (await call(env, 'POST', '/api/bookings', { service: 'portrait', date, hour, ...person, ...extra }, null, '10.0.0.' + Math.floor(Math.random() * 200))).body;
const a = await mk('2026-11-30', 15), b = await mk('2026-11-30', 16), c = await mk('2026-12-02', 12), d = await mk('2026-12-07', 12), e = await mk('2026-12-08', 12), f = await mk('2026-12-01', 11);
const login = await call(env, 'POST', '/api/admin/login', { password: 'unit-test-password' }); const tok = login.body.token;
await call(env, 'PATCH', '/api/admin/bookings/' + a.id, { status: 'confirmed' }, tok);
await call(env, 'PATCH', '/api/admin/bookings/' + c.id, { status: 'confirmed' }, tok);
await call(env, 'PATCH', '/api/admin/bookings/' + f.id, { status: 'cancelled' }, tok);
r = await call(env, 'GET', '/api/admin/summary', null, tok);
// active: a(30 Nov, confirmed) b(30 Nov, pending) c(2 Dec, confirmed) d(7 Dec, pending) e(8 Dec, pending); f cancelled. Week = 30 Nov..6 Dec.
eq('summary: today 2, next 7 days 3, pending 3, confirmed 2', [r.body.today, r.body.week, r.body.pending, r.body.confirmed], [2, 3, 3, 2]);
r = await call(env, 'GET', '/api/admin/summary');
eq('summary without the token -> 401', r.status, 401);
at('2026-12-01T08:00:00Z'); // next day: yesterday's bookings no longer count (tokens last 8 h, so sign in again)
const tok2 = (await call(env, 'POST', '/api/admin/login', { password: 'unit-test-password' })).body.token;
r = await call(env, 'GET', '/api/admin/summary', null, tok2);
eq('next day (Tue 1 Dec): 30 Nov bookings drop out. today 0, next 7 days 2 (2 Dec, 7 Dec), pending 2, confirmed 1', [r.body.today, r.body.week, r.body.pending, r.body.confirmed], [0, 2, 2, 1]);

console.log(lines.join('\n')); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
