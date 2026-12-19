// A local file for the stage demo. Production continues to use separate, server-served assets.
import assert from 'node:assert/strict';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { JSDOM, VirtualConsole } from 'jsdom';
import { setTimeout as wait } from 'node:timers/promises';

const read = (name) => readFileSync('dist/client/' + name, 'utf8');
const embed = (name) =>
  'data:image/svg+xml;base64,' + readFileSync('dist/client/' + name).toString('base64');
const template = read('index.html');
const script = template.match(
  /<script type="module" crossorigin src="\.\/(assets\/index-[\w-]+\.js)"><\/script>/,
);
const styles = template.match(
  /<link rel="stylesheet" crossorigin href="\.\/(assets\/index-[\w-]+\.css)">/,
);
assert.ok(script && styles, 'Expected one client script and stylesheet');
const js = read(script[1]).replaceAll('./mark.svg', embed('mark.svg'));
const css = read(styles[1]).replaceAll('../neighbourhood.svg', embed('neighbourhood.svg'));
assert.doesNotMatch(js, /<\/script|\bimport(?:\(|\.meta)|\bexport\s*\{/i);
assert.doesNotMatch(css, /<\/style|url\((?!data:)/i);
const html = template
  .replace(script[0], '')
  .replace(styles[0], () => '<style>' + css + '</style>')
  .replaceAll('./mark.svg', embed('mark.svg'))
  .replace(
    '<head>',
    `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'none'; form-action 'none'; base-uri 'none'">
    <meta name="silver-search" content="demo">`,
  )
  .replace(
    '<body>',
    `<body>
    <div style="background:#103f34;color:white;text-align:center;font-size:1rem;padding:6px 12px">离线体验 · 固定示例与本机计算，不提供实时检索</div>`,
  )
  .replace('</body>', () => '<script>(()=>{\n' + js + '\n})();</script></body>');
assert.doesNotMatch(
  html,
  /AMAP_WEB_KEY|VITE_AMAP|[="'(]\.\.?\/(?:assets\/|mark\.svg|neighbourhood\.svg)/,
);

// Execute the self-contained bundle without a network, access to local storage or provider keys.
const errors = [];
let requests = 0;
const dom = new JSDOM(html, {
  url: 'file:///silver-offline.html',
  runScripts: 'dangerously',
  pretendToBeVisual: true,
  virtualConsole: new VirtualConsole().on('jsdomError', (e) => errors.push(e.message)),
  beforeParse(w) {
    w.fetch = () => {
      requests++;
      throw Error('Offline file attempted a request');
    };
    w.matchMedia = () => ({ matches: false });
    w.scrollTo = () => {};
    w.HTMLElement.prototype.scrollIntoView = () => {};
    w.HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    w.HTMLDialogElement.prototype.close = function () {
      this.open = false;
    };
  },
});
try {
  const d = dom.window.document;
  const see = async (selector) => {
    for (let n = 0; n < 60; n++) {
      if (d.querySelector(selector)) return d.querySelector(selector);
      await wait(15);
    }
    throw Error('Missing offline element ' + selector + ' ' + errors.join(', '));
  };
  await see('.routes .routepick');
  assert.equal(d.querySelectorAll('.routes .routepick').length, 5);
  assert.equal(d.querySelector('.search'), null);
  assert.match(d.querySelector('.placeinfo').textContent, /演示样例/);
  (await see('[aria-label="查看社区医疗路线详情"]')).click();
  assert.match((await see('dialog .restestimate')).textContent, /17\.1 分钟/);
  (await see('dialog .modalhead button')).click();
  await wait(35);
  (await see('nav button:nth-child(2)')).click();
  assert.match((await see('.verdict')).textContent, /仅按双方共同/);
  assert.equal(requests, 0);
  assert.deepEqual(errors, []);
} finally {
  dom.window.close();
}
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/silver-offline.html', html);
console.log('PASS offline: demo, route, rest, compare; 0 fetches. Wrote artifacts/silver-offline.html');
