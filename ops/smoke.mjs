// Use only the bundled example. This acceptance check makes no provider calls.
import assert from 'node:assert/strict';

const root = new URL(process.argv[2] ?? 'http://127.0.0.1:3001/');
const revision = process.argv[3];
const send = async (url, payload) => {
  const response = await fetch(new URL(url, root), {
    method: payload ? 'POST' : 'GET',
    headers: payload ? { 'content-type': 'application/json' } : {},
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  assert.equal(response.status, 200, url);
  if (url.startsWith('api/')) {
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);
    return response.json();
  }
  return response.text();
};
const health = await send('api/health');
assert.equal(health.service, 'silver-access-city');
assert.equal(health.status, 'ok');
if (revision) {
  assert.equal(health.revision, revision);
  assert.equal(health.liveAmapConfigured, true);
}
const html = await send('./');
assert.match(html, /银龄/);
assert.ok(
  html.includes('name="silver-search" content="' + (health.liveAmapConfigured ? 'live' : 'demo') + '"'),
);
const assets = Array.from(html.matchAll(/(?:href|src)="(\.\/assets\/[^"]+\.(?:js|css))"/g), (m) => m[1]);
assert.ok(assets.length >= 2);
for (const file of assets) assert.ok((await send(file)).length > 1000);
const result = await send('api/evaluate', { address: '翠苑一区', source: 'demo' });
assert.equal(result.dataSourceMode, 'demo');
assert.equal(result.evidence.length, 0);
const clinic = result.walkingAudits.find((r) => r.category === 'community_clinic');
assert.equal(clinic.elderEquivalentMinutes, 14.1);
const reply = await send('api/agent/chat', {
  requestId: result.requestId,
  message: '去社区医院歇三分钟呢？',
});
assert.match(reply.reply, /17\.1 分钟/);
const emergency = await send('api/agent/chat', { message: '妈妈突然胸痛' });
assert.equal(emergency.intent, 'emergency');
assert.match(emergency.reply, /120/);
console.log(
  'PASS',
  root.origin,
  health.version,
  health.revision || 'local',
  assets.join(' '),
  'demo, chat, emergency',
);
