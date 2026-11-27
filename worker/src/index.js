// Mawaed API: a Cloudflare Worker with a D1 (SQLite) database. Student concept project.
const ORIGINS = ['https://kareemsakroo67-ship-it.github.io', 'http://localhost:8772', 'http://localhost:5173'];
const SERVICES = ['portrait', 'family', 'product'];
// Studio settings in one place (the first step toward owner-editable settings).
const CONFIG = {
  hours: [10, 11, 12, 13, 14, 15, 16, 17], // opening hours, start of each one-hour slot
  closedWeekdays: [5],                     // 5 = Friday
  windowDays: 14,                          // how far ahead a booking can be made
  minNoticeMinutes: 60,                    // a slot must start at least this long from now
  timeZone: 'Africa/Cairo',
};
const HOURS = CONFIG.hours;
const enc = new TextEncoder();

function cors(req) {
  const o = req.headers.get('Origin');
  return {
    'Access-Control-Allow-Origin': ORIGINS.includes(o) ? o : ORIGINS[0],
    'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type,Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}
const json = (req, data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json', ...cors(req) } });
const fail = (req, status, code) => json(req, { error: code }, status);

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
  return [...sig].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const safeEq = (a, b) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function makeToken(env) { const exp = Date.now() + 8 * 3600 * 1000; return exp + '.' + (await hmac(env.ADMIN_PASSWORD, 'admin.' + exp)); }
async function checkToken(req, env) {
  const t = (req.headers.get('Authorization') || '').replace(/^Bearer /, '');
  const [exp, sig] = t.split('.');
  if (!exp || !sig || Number(exp) < Date.now()) return false;
  return safeEq(sig, await hmac(env.ADMIN_PASSWORD, 'admin.' + exp));
}
async function limited(env, req, max) {
  const ip = req.headers.get('CF-Connecting-IP') || 'local';
  const bucket = Math.floor(Date.now() / 600000); // 10 minute window
  await env.DB.prepare('INSERT INTO hits (ip,bucket,n) VALUES (?,?,1) ON CONFLICT(ip,bucket) DO UPDATE SET n=n+1').bind(ip, bucket).run();
  const r = await env.DB.prepare('SELECT n FROM hits WHERE ip=? AND bucket=?').bind(ip, bucket).first();
  await env.DB.prepare('DELETE FROM hits WHERE bucket < ?').bind(bucket - 1).run();
  return r.n > max;
}
const iso = (d) => d.toISOString().slice(0, 10);
// "Now" in the studio's time zone, so past slots are judged by the studio clock, not the server's.
function studioNow() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: CONFIG.timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { date: parts.year + '-' + parts.month + '-' + parts.day, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}
function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = new Date(s + 'T00:00:00Z'); if (isNaN(t) || iso(t) !== s) return false;
  const today = new Date(studioNow().date + 'T00:00:00Z'); const diff = (t - today) / 86400000;
  return diff >= 0 && diff <= CONFIG.windowDays && !CONFIG.closedWeekdays.includes(t.getUTCDay());
}
// true when the slot starts too soon (or already started) in studio time
function tooLate(date, hour) {
  const n = studioNow();
  if (date !== n.date) return false; // validDate already rejects past days
  return hour * 60 < n.minutes + CONFIG.minNoticeMinutes;
}
const digitsOf = (s) => String(s ?? '').replace(/\D/g, '');
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const out = (b) => ({ id: b.id, code: 'MW-' + (1000 + b.id), service: b.service, date: b.date, hour: b.hour, name: b.name, phone: b.phone, note: b.note, status: b.status });

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
    const url = new URL(req.url);
    const p = url.pathname.replace(/\/+$/, '') || '/';
    try {
      if (p === '/' ) return json(req, { name: 'Mawaed API', note: 'Student concept project, fictional studio.' });
      if (p === '/api/slots' && req.method === 'GET') {
        const date = url.searchParams.get('date') || '';
        if (!validDate(date)) return fail(req, 400, 'bad_date');
        const { results } = await env.DB.prepare("SELECT hour FROM bookings WHERE date=? AND status!='cancelled'").bind(date).all();
        const taken = results.map((r) => r.hour);
        return json(req, HOURS.map((h) => {
          const late = tooLate(date, h), isTaken = taken.includes(h);
          return { hour: h, free: !late && !isTaken, reason: late ? 'past' : isTaken ? 'taken' : null };
        }));
      }
      if (p === '/api/bookings' && req.method === 'POST') {
        if (await limited(env, req, 10)) return fail(req, 429, 'too_many_requests');
        let b; try { b = await req.json(); } catch { return fail(req, 400, 'bad_json'); }
        const name = clean(b.name, 60), phone = clean(b.phone, 20), note = clean(b.note, 200);
        const digits = phone.replace(/\D/g, '');
        if (!SERVICES.includes(b.service)) return fail(req, 400, 'bad_service');
        if (!validDate(b.date)) return fail(req, 400, 'bad_date');
        if (!HOURS.includes(b.hour)) return fail(req, 400, 'bad_hour');
        if (tooLate(b.date, b.hour)) return fail(req, 400, 'past_slot');
        if (name.length < 2) return fail(req, 400, 'bad_name');
        if (digits.length < 8 || digits.length > 15) return fail(req, 400, 'bad_phone');
        try {
          const r = await env.DB.prepare('INSERT INTO bookings (service,date,hour,name,phone,note) VALUES (?,?,?,?,?,?) RETURNING *')
            .bind(b.service, b.date, b.hour, name, phone, note).first();
          return json(req, out(r), 201);
        } catch (e) {
          if (String(e).includes('UNIQUE')) return fail(req, 409, 'taken');
          throw e;
        }
      }
      // Client cancels their own booking with the code and the phone number used to book it.
      if (p === '/api/bookings/cancel' && req.method === 'POST') {
        if (await limited(env, req, 10)) return fail(req, 429, 'too_many_requests');
        let b; try { b = await req.json(); } catch { return fail(req, 400, 'bad_json'); }
        const m = String(b.code ?? '').trim().toUpperCase().match(/^MW-(\d{4,9})$/);
        const phone = digitsOf(b.phone);
        if (!m || phone.length < 8) return fail(req, 404, 'not_found');
        const row = await env.DB.prepare('SELECT * FROM bookings WHERE id=?').bind(Number(m[1]) - 1000).first();
        // same answer for "no such code" and "wrong phone", so codes cannot be guessed and checked
        if (!row || digitsOf(row.phone).slice(-10) !== phone.slice(-10)) return fail(req, 404, 'not_found');
        if (row.status === 'cancelled') return fail(req, 409, 'already_cancelled');
        if (tooLate(row.date, row.hour) || row.date < studioNow().date) return fail(req, 400, 'too_late');
        const r = await env.DB.prepare("UPDATE bookings SET status='cancelled' WHERE id=? AND status!='cancelled' RETURNING *").bind(row.id).first();
        return r ? json(req, { code: 'MW-' + (1000 + r.id), service: r.service, date: r.date, hour: r.hour, status: r.status }) : fail(req, 409, 'already_cancelled');
      }
      if (p === '/api/admin/login' && req.method === 'POST') {
        if (await limited(env, req, 10)) return fail(req, 429, 'too_many_requests');
        let b; try { b = await req.json(); } catch { return fail(req, 400, 'bad_json'); }
        const a = await hmac('cmp', String(b.password ?? '')), c = await hmac('cmp', env.ADMIN_PASSWORD);
        if (!safeEq(a, c)) return fail(req, 401, 'bad_password');
        return json(req, { token: await makeToken(env) });
      }
      if (p.startsWith('/api/admin/')) {
        if (!(await checkToken(req, env))) return fail(req, 401, 'unauthorized');
        if (p === '/api/admin/bookings' && req.method === 'GET') {
          const { results } = await env.DB.prepare('SELECT * FROM bookings ORDER BY date, hour').all();
          return json(req, results.map(out));
        }
        if (p === '/api/admin/summary' && req.method === 'GET') {
          const n = studioNow(), weekEnd = iso(new Date(new Date(n.date + 'T00:00:00Z').getTime() + 6 * 86400000));
          const r = await env.DB.prepare(
            "SELECT COALESCE(SUM(date=?1),0) AS today, COALESCE(SUM(date<=?2),0) AS week, COALESCE(SUM(status='pending'),0) AS pending, COALESCE(SUM(status='confirmed'),0) AS confirmed FROM bookings WHERE status!='cancelled' AND date>=?1"
          ).bind(n.date, weekEnd).first();
          return json(req, { today: r.today, week: r.week, pending: r.pending, confirmed: r.confirmed, from: n.date, weekTo: weekEnd });
        }
        const m = p.match(/^\/api\/admin\/bookings\/(\d+)$/);
        if (m && req.method === 'PATCH') {
          let b; try { b = await req.json(); } catch { return fail(req, 400, 'bad_json'); }
          if (!['pending', 'confirmed', 'cancelled'].includes(b.status)) return fail(req, 400, 'bad_status');
          try {
            const r = await env.DB.prepare('UPDATE bookings SET status=? WHERE id=? RETURNING *').bind(b.status, Number(m[1])).first();
            return r ? json(req, out(r)) : fail(req, 404, 'not_found');
          } catch (e) { if (String(e).includes('UNIQUE')) return fail(req, 409, 'taken'); throw e; }
        }
      }
      return fail(req, 404, 'not_found');
    } catch (e) {
      return fail(req, 500, 'server_error');
    }
  },
};
