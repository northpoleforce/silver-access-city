import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const study = JSON.parse(readFileSync('docs/live-check.json', 'utf8'));
const sites = study.samples.filter((v) => v.result);
const data = {
  date: new Date(study.started).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' }),
  profiles: study.stats.map((p) => p.id),
  speeds: study.stats.map((p) => p.speed),
  samples: [
    {
      label: '全部 ' + sites.length + ' 个起点',
      total: study.total,
      hints: sites.reduce((n, s) => n + s.result.stepHints, 0),
      stats: study.stats,
    },
    ...sites.map((s) => ({
      label: s.city + ' · ' + s.name,
      total: s.result.routes,
      hints: s.result.stepHints,
      stats: s.result.methods,
    })),
  ],
};
const columns = ['straight', 'walk', 'adjusted', 'rest3', 'loss', 'gain'];
for (const [i, row] of study.stats.entries()) {
  for (const col of columns)
    assert.equal(
      row[col],
      sites.reduce((v, s) => v + s.result.methods[i][col], 0),
    );
  for (const site of sites) assert.equal(site.result.methods[i].id, row.id);
}
assert.equal(
  study.total,
  sites.reduce((v, s) => v + s.result.routes, 0),
);
const safe = JSON.stringify(data).replaceAll('<', '\\u003c');
const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>十城复核 · 15 分钟内能到达多少处？</title>
<style>
*{box-sizing:border-box}
body{margin:0;color:var(--foreground,#153b32);font:16px/1.6 var(--font-sans,system-ui,sans-serif);font-variant-numeric:tabular-nums}
main{margin:0 auto;max-width:900px}
p,h2{margin:0}
h2{font-size:1.2em;line-height:1.4}
.head{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:9px}
select,button{font:inherit;border-radius:var(--radius,10px);border:1px solid var(--border,#c6d5cb);min-height:46px;color:inherit;background:var(--card,#fff);padding:6px 9px;cursor:pointer;max-width:100%}
button:focus-visible,select:focus-visible{outline:3px solid var(--ring,#3477c2);outline-offset:2px}
.tabs{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:15px 0 16px}
button[aria-pressed=true]{background:var(--primary,#136550);color:var(--primary-foreground,white);border-color:transparent}
button small{display:block;font-size:.83em}
.row{display:grid;grid-template-columns:7.1em 1fr 2.3em;align-items:center;gap:8px;height:43px}
.track{height:17px;border-radius:6px;background:var(--secondary,#e7f1ec);overflow:hidden}
.bar{height:100%;background:var(--chart-2,#187653);border-radius:6px}
.row:first-child .bar{background:var(--chart-1,#5077ae)}
.row:last-child .bar{background:var(--chart-3,#ba591c)}
.row b{text-align:right;font-size:1.12em}
.muted{color:var(--muted-foreground,#516860);font-size:.88em}
.insight{border-left:4px solid var(--chart-2,#136550);padding-left:13px;margin:13px 0;font-weight:600}
@media(max-width:550px){.tabs{grid-template-columns:repeat(2,minmax(0,1fr))}.row{grid-template-columns:6em 1fr 1.9em;gap:6px;font-size:.93em}.head select{width:100%}}
</style>
</head>
<body><main>
<div class="head"><h2>单程 15 分钟，几条路线能达标？</h2><select id="site" aria-label="选择公共起点"></select></div>
<div id="tabs" class="tabs" role="group" aria-label="出行方式与默认步速"></div>
<section aria-live="polite">
<p class="muted" id="sample"></p>
<div id="chart"></div>
<p class="insight" id="summary"></p>
<p class="muted" id="boundary"></p>
</section>
<noscript>请在支持 JavaScript 的浏览器中打开，或查阅随附的十城记录表。</noscript>
</main>
<script>
const data=${safe};
const el=(tag,cls,content)=>{const node=document.createElement(tag);node.className=cls||'';node.textContent=content||'';return node};
const by=(id)=>document.getElementById(id);
let active=1;
const labels={active_elder:'轻松步行',slow_cane:'慢行拄杖',wheelchair_assisted:'轮椅助行',cardio_priority:'就医优先'};
data.samples.forEach((s,i)=>by('site').add(new Option(s.label,String(i))));
data.profiles.forEach((p,i)=>{
  const button=el('button','',labels[p]);
  button.append(el('small','',data.speeds[i]+' 米/秒'));
  button.onclick=()=>{active=i;redraw()};
  by('tabs').append(button);
});
function redraw(){
 const sample=data.samples[Number(by('site').value)];
 const row=sample.stats[active];
 [...by('tabs').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(i===active)));
 by('sample').textContent=data.date+' 高德检索 · '+sample.total+' 条代表路线 · 仅计已取得的路线';
 by('chart').replaceChildren();
 for(const [label,key] of [['同速直线','straight'],['换成路网','walk'],['加障碍耗时','adjusted'],['再歇 3 分钟','rest3']]){
   const group=el('div','row'),bar=el('div','bar'),track=el('div','track');
   bar.style.width=row[key]/sample.total*100+'%';
   track.append(bar);
   group.append(el('span','',label),track,el('b','',String(row[key])));
   by('chart').append(group);
 }
 by('summary').textContent='同速直线达标 '+row.straight+' 条，换成路网并计入障碍后有 '+row.loss+' 条不再达标。途中歇 3 分钟，又有 '+(row.adjusted-row.rest3)+' 条超时。';
 by('boundary').textContent='本组有 '+sample.hints+' 条指令明确提及高差。未提示时仍需核实台阶和电梯。样本未经现场实走，不能据此推算通行率或给城市排名。';
}
by('site').onchange=redraw; redraw();
</script></body></html>`;
mkdirSync('artifacts', { recursive: true });
writeFileSync('artifacts/silver-study.html', html);
console.log('Study validated', study.total, 'routes in', sites.length, 'locations');
