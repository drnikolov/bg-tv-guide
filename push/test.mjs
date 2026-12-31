// Пуска сървъра в симулатора на Cloudflare с имитация на службата за известия.
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import * as ece from 'http_ece';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const got = []; let answer = () => 201;
const mf = new Miniflare(convertV4MiniflareOptions({
  modules: [{ type: 'ESModule', path: 'src/index.js', contents: fs.readFileSync('src/index.js', 'utf8') }, { type: 'ESModule', path: 'src/webpush.js', contents: fs.readFileSync('src/webpush.js', 'utf8') }],
  modulesRoot: '.', compatibilityDate: '2026-01-01',
  durableObjects: { REMINDERS: { className: 'Reminders', useSQLite: true } },
  bindings: { SITE: 'https://sait.test/app', ANDROID_PACKAGE: 'a.b', ANDROID_CERTS: 'AA:BB, CC:DD' },
  outboundService: async r => { if (r.url.startsWith('https://sait.test')) return new Response(r.url, { status: r.url.endsWith('nyama') ? 404 : 200, headers: { 'Content-Type': 'text/html' } }); const e = { url: r.url, h: r.headers, body: Buffer.from(await r.arrayBuffer()) }; got.push(e); return new Response(null, { status: answer(e) }); },
}));
const wait = async (f, ms = 8000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw Error('изтече времето'); await new Promise(r => setTimeout(r, 50)); } };
const pause = ms => new Promise(r => setTimeout(r, ms));
const phone = host => { const e = crypto.createECDH('prime256v1'); e.generateKeys(); const a = crypto.randomBytes(16);
  return { e, a, sub: { endpoint: `https://${host}/send/${crypto.randomUUID()}`, keys: { p256dh: e.getPublicKey('base64url'), auth: a.toString('base64url') } } }; };
const put = async (sub, items) => { const r = await mf.dispatchFetch('http://x/reminders', { method: 'PUT', body: JSON.stringify({ sub, items }) }); return [r.status, await r.json()]; };
const now = Math.floor(Date.now() / 6e4);
const item = (s, c = 'btv', t = 'Новините „Днес“ & <b>') => ({ c, s, t, n: 'bTV' });
const read = (p, g) => JSON.parse(ece.decrypt(g.body, { version: 'aes128gcm', privateKey: p.e, authSecret: p.a.toString('base64url') }));
const of = p => got.filter(g => g.url == p.sub.endpoint);
const ok = s => console.log('ок:', s);
try {
  const { key } = await (await mf.dispatchFetch('http://x/key')).json();
  assert.equal(Buffer.from(key, 'base64url').length, 65);

  const a = phone('fcm.googleapis.com');
  assert.deepEqual(await put(a.sub, [item(now + 10), item(now + 500, 'nova')]), [200, { saved: 2 }]);
  await wait(() => of(a).length);
  assert.deepEqual(read(a, of(a)[0]), { t: 'Новините „Днес“ & <b>', c: 'bTV', s: now + 10, tag: 'btv' + (now + 10) });
  ok('известието пристига и се разшифрова');

  const [, jwt, k] = of(a)[0].h.get('authorization').match(/^vapid t=(.+), k=(.+)$/);
  const [h, b, s] = jwt.split('.'), raw = Buffer.from(k, 'base64url');
  const pub = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: raw.subarray(1, 33).toString('base64url'), y: raw.subarray(33).toString('base64url') } });
  assert.ok(crypto.verify('sha256', Buffer.from(h + '.' + b), { key: pub, dsaEncoding: 'ieee-p1363' }, Buffer.from(s, 'base64url')));
  const claims = JSON.parse(Buffer.from(b, 'base64url')); assert.equal(claims.aud, 'https://fcm.googleapis.com'); assert.equal(k, key);
  ok('подписът е валиден');

  await put(a.sub, [item(now + 10), item(now + 500, 'nova')]); await pause(700); assert.equal(of(a).length, 1);
  ok('повторно изпращане на списъка не праща второ известие; бъдещите чакат');

  // точен момент: 15 мин преди началото се пада след около 2-3 секунди чрез следващата минута
  const left = 6e4 - Date.now() % 6e4;
  if (left < 25000) { const t = phone('web.push.apple.com'); await put(t.sub, [item(Math.floor(Date.now() / 6e4) + 16)]); await pause(300); assert.equal(of(t).length, 0);
    await wait(() => of(t).length, left + 5000); assert.ok(Date.now() % 6e4 < 5000); ok('идва точно на минутата, не по-рано'); } else ok('(точната минута е пропусната при това пускане)');

  const c = phone('web.push.apple.com'); await put(c.sub, [item(now + 17)]); assert.deepEqual(await put(c.sub, []), [200, { saved: 0 }]);
  const gone = phone('updates.push.services.mozilla.com'); answer = e => e.url == gone.sub.endpoint ? 410 : 201;
  await put(gone.sub, [item(now + 9), item(now + 400, 'axn')]); await wait(() => of(gone).length); await pause(500); assert.equal(of(gone).length, 1);
  ok('махнато приложение не се търси повече');

  const bad = phone('fcm.googleapis.com'); let n = 0; answer = () => ++n > 1 ? 201 : 500;
  await put(bad.sub, [item(now + 9)]); await wait(() => of(bad).length); await pause(500); assert.equal(of(bad).length, 1);
  ok('при грешка изчаква преди нов опит');

  for (const host of ['localhost', '169.254.169.254', 'evil.com', 'fcm.googleapis.com.evil.com', 'evilpush.apple.com.x.y']) assert.equal((await put(phone(host).sub, [item(now + 20)]))[0], 400, host);
  const p = phone('fcm.googleapis.com').sub;
  assert.equal((await put({ ...p, endpoint: p.endpoint.replace('https', 'http') }, []))[0], 400);
  assert.equal((await put(p, Array.from({ length: 101 }, (_, i) => item(now + 20 + i))))[0], 400);
  assert.equal((await put(p, [{ c: 'x y', s: now + 20, t: 'a', n: 'b' }]))[0], 400);
  assert.equal((await put(null, []))[0], 400);
  assert.deepEqual(await put(p, [item(now - 5)]), [200, { saved: 0 }]);
  ok('грешни и чужди адреси се отказват');
  const o = await mf.dispatchFetch('http://x/reminders', { method: 'OPTIONS' }); assert.equal(o.status, 204); assert.equal(o.headers.get('access-control-allow-methods'), 'GET, PUT, OPTIONS');
  const g = async (u, o) => { const r = await mf.dispatchFetch('http://x' + u, o); return [r.status, await r.text()]; };
  assert.deepEqual(await g('/play/'), [200, 'https://sait.test/app/play/']); assert.equal((await g('/play/nyama'))[0], 404);
  assert.equal((await g('/play/../README.md'))[0], 404); assert.equal((await g('/play', { redirect: 'manual' }))[0], 301);
  const al = JSON.parse((await g('/.well-known/assetlinks.json'))[1]); assert.deepEqual(al[0].target, { namespace: 'android_app', package_name: 'a.b', sha256_cert_fingerprints: ['AA:BB', 'CC:DD'] });
  ok('вариантът за Google Play се подава');
  console.log('Всички проверки минаха');
} finally { await mf.dispose(); }
