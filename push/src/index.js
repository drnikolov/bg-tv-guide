// Пази избраните напомняния и праща известие 15 минути преди началото.
import { DurableObject } from 'cloudflare:workers';
import { encrypt, newKeys, unb64, vapid } from './webpush.js';

const LEAD = 15, MAX_ITEMS = 100, MAX_ROWS = 20000, BATCH = 20, MAX_TRIES = 5;
// само истинските служби за известия, за да не може сървърът да се ползва срещу други адреси
const HOSTS = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const mins = () => Date.now() / 6e4;

export default {
  async fetch(req, env) {
    const cors = {
      'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || '*',
      'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    };
    const reply = (o, status = 200) => Response.json(o, { status, headers: cors });
    const path = new URL(req.url).pathname;
    if (req.method == 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    // вариантът за Google Play: същият адрес за приложението, сървъра и доказателството за собственост
    if (req.method == 'GET' && path == '/.well-known/assetlinks.json') {
      const certs = (env.ANDROID_CERTS || '').split(',').map(s => s.trim()).filter(Boolean);
      return Response.json(certs.length ? [{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: env.ANDROID_PACKAGE, sha256_cert_fingerprints: certs } }] : []);
    }
    if (req.method == 'GET' && path == '/play') return Response.redirect(new URL('/play/', req.url).href, 301);
    if (req.method == 'GET' && /^\/play\/[\w./-]*$/.test(path)) {
      const r = await fetch(env.SITE + path);
      return new Response(r.body, { status: r.status, headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream', 'Cache-Control': 'max-age=300' } });
    }
    const box = env.REMINDERS.get(env.REMINDERS.idFromName('main'));
    if (req.method == 'GET' && path == '/') return reply({ ok: true, name: 'BG TV Guide' });
    if (req.method == 'GET' && path == '/key') return reply({ key: await box.publicKey() });
    if (req.method == 'PUT' && path == '/reminders') {
      const text = await req.text();
      if (text.length > 60000) return reply({ error: 'too large' }, 413);
      let v; try { v = check(JSON.parse(text)); } catch { v = null; }
      if (!v) return reply({ error: 'bad request' }, 400);
      const n = await box.replace(v.sub, v.items);
      return n < 0 ? reply({ error: 'full' }, 503) : reply({ saved: n });
    }
    return reply({ error: 'not found' }, 404);
  },
};

function check({ sub, items }) {
  const u = new URL(sub.endpoint);
  if (u.protocol != 'https:' || u.port || u.username || !HOSTS.test(u.hostname) || sub.endpoint.length > 1000) return null;
  if (unb64(sub.keys.p256dh).length != 65 || unb64(sub.keys.auth).length != 16) return null;
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return null;
  const n = mins(), out = new Map();
  for (const { c, s, t, n: name } of items) {
    if (!Number.isInteger(s) || !/^[a-z0-9]{1,30}$/.test(c) || typeof t != 'string' || typeof name != 'string') return null;
    if (s > n && s < n + 15 * 1440) out.set(c + s, { id: c + s, start: s, title: t.slice(0, 150), channel: name.slice(0, 50) });
  }
  return { sub: { endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth }, items: [...out.values()] };
}

export class Reminders extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS keys(pub TEXT, jwk TEXT);
      CREATE TABLE IF NOT EXISTS rem(endpoint TEXT, id TEXT, p256dh TEXT, auth TEXT, start INTEGER, title TEXT, channel TEXT,
        next REAL, tries INTEGER DEFAULT 0, sent INTEGER DEFAULT 0, PRIMARY KEY(endpoint, id));
      CREATE INDEX IF NOT EXISTS due ON rem(sent, next);`);
    ctx.blockConcurrencyWhile(async () => {
      this.keys = this.sql.exec('SELECT * FROM keys').toArray()[0];
      if (!this.keys) { this.keys = await newKeys(); this.sql.exec('INSERT INTO keys VALUES(?,?)', this.keys.pub, this.keys.jwk); }
    });
  }

  publicKey() { return this.keys.pub; }

  // Телефонът винаги праща целия си списък, затова той заменя стария.
  async replace(sub, items) {
    if (items.length && this.sql.exec('SELECT count(*) n FROM rem').one().n + items.length > MAX_ROWS) return -1;
    this.ctx.storage.transactionSync(() => {
      const keep = new Set(items.map(i => i.id));
      for (const r of this.sql.exec('SELECT id FROM rem WHERE endpoint=?', sub.endpoint).toArray())
        if (!keep.has(r.id)) this.sql.exec('DELETE FROM rem WHERE endpoint=? AND id=?', sub.endpoint, r.id);
      for (const i of items)
        this.sql.exec(`INSERT INTO rem(endpoint,id,p256dh,auth,start,title,channel,next) VALUES(?,?,?,?,?,?,?,?)
          ON CONFLICT(endpoint,id) DO UPDATE SET p256dh=excluded.p256dh, auth=excluded.auth, title=excluded.title`,
          sub.endpoint, i.id, sub.p256dh, sub.auth, i.start, i.title, i.channel, i.start - LEAD);
    });
    await this.plan();
    return items.length;
  }

  async plan() {
    const { t } = this.sql.exec('SELECT min(CASE sent WHEN 1 THEN start ELSE next END) t FROM rem').one();
    if (t == null) await this.ctx.storage.deleteAlarm();
    else await this.ctx.storage.setAlarm(Math.max(t * 6e4, Date.now() + 200));
  }

  async alarm() {
    const n = mins();
    this.sql.exec('DELETE FROM rem WHERE start<=?', n);     // вече започнали
    const due = this.sql.exec('SELECT * FROM rem WHERE sent=0 AND next<=? ORDER BY next LIMIT ?', n + 0.02, BATCH).toArray();
    const auth = new Map();
    await Promise.all(due.map(async r => {
      let status = 0;
      try {
        const o = new URL(r.endpoint).origin;
        if (!auth.has(o)) auth.set(o, vapid(r.endpoint, this.keys, this.env.CONTACT || 'https://github.com'));
        const body = await encrypt(JSON.stringify({ t: r.title, c: r.channel, s: r.start, tag: r.id }), r.p256dh, r.auth);
        const res = await fetch(r.endpoint, {
          method: 'POST', body, redirect: 'manual', signal: AbortSignal.timeout(10000),
          headers: { Authorization: await auth.get(o), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(Math.max(60, Math.round((r.start - n) * 60))), Urgency: 'high' },
        });
        status = res.status; await res.body?.cancel();
      } catch (e) { console.log('push', String(e)); }
      if (status >= 200 && status < 300) this.sql.exec('UPDATE rem SET sent=1 WHERE endpoint=? AND id=?', r.endpoint, r.id);
      else if (status == 404 || status == 410) this.sql.exec('DELETE FROM rem WHERE endpoint=?', r.endpoint);  // приложението е махнато
      else if (r.tries + 1 >= MAX_TRIES) this.sql.exec('DELETE FROM rem WHERE endpoint=? AND id=?', r.endpoint, r.id);
      else this.sql.exec('UPDATE rem SET tries=tries+1, next=? WHERE endpoint=? AND id=?', mins() + 0.5 * 2 ** r.tries, r.endpoint, r.id);
    }));
    await this.plan();
  }
}
