import fs from 'node:fs';
import { runStraightVsRealBenchmark } from '../server/src/spatialEngine.js';
import { SENIOR_PERSONAS } from '../shared/src/scoring.js';

const results = Object.values(SENIOR_PERSONAS).map((p) => runStraightVsRealBenchmark(p.id));
const primary = results[1];
const lines = [
  '# 15 分钟怎么算 · 固定样例对照',
  '',
  '> 8 城 10 组手写样例，35 条路线。没有用户实走真值，不能推断现实误判率、医疗风险或城市排名。',
  '',
  '## 保持路线不变，逐步加入出行条件',
  '',
  '| 出行方式 | 米/秒 | 直线 1 km 内 | 同步速直线 15 分钟内 | 同步速路线 15 分钟内 | 计入障碍后 | 1 km 内分歧占比 |',
  '|---|---:|---:|---:|---:|---:|---:|',
  ...results.map((r) => {
    const p = SENIOR_PERSONAS[r.personaId];
    return `| ${p.name} | ${p.walkingSpeedMps} | ${r.straightPassCount} | ${r.sameSpeedPassCount} | ${r.routeOnlyPassCount} | ${r.elderRealPassCount} | ${r.misjudgedCount}/${r.straightPassCount}（${r.disagreementPct}%） |`;
  }),
  '',
  '直线 1 km 是固定半径。第二列判定按同一出行步速换算直线时间，第三列换用样例的路径长度，最后计入障碍加时。轮椅路线提示高差时，需核实电梯或坡道，暂不计入。分歧分母仅为 1 km 内路线数。',
  '',
  `慢行拄杖的同步速直线可达样例中，有 ${primary.sameSpeedGapCount}/${primary.sameSpeedPassCount} 条在路径模型下未过线。平均绕行比 ${primary.avgDetourRatio}。样本小且有意覆盖多种路况。`,
  '',
  '## 慢行拄杖逐条复算',
  '',
  '| 地点 | 目的地 | 直线米 | 路线米 | 同步速直线分钟 | 路线分钟 | 障碍加时 | 估算分钟 | 结果 |',
  '|---|---|---:|---:|---:|---:|---:|---:|---|',
  ...primary.cases.map(
    (c) =>
      `| ${c.neighborhood} | ${c.poiName} | ${c.straightDistanceMeters} | ${c.walkingDistanceMeters} | ${c.straightMinutesAssumed} | ${c.routeOnlyMinutes} | ${c.frictionMinutes} | ${c.elderEquivalentMinutes} | ${c.elderRealPass15Min ? '15 分钟内' : '超时'} |`,
  ),
  '',
  '用 `npm run benchmark` 复算。计算使用完整精度，展示保留一位小数。',
  '',
];
fs.mkdirSync('docs', { recursive: true });
fs.writeFileSync('docs/benchmark-report.md', lines.join('\n'));
const stable = results.map(({ generatedAt: _, ...r }) => r);
fs.writeFileSync(
  'docs/benchmark-results.json',
  JSON.stringify({ source: 'demo', results: stable }, null, 2) + '\n',
);
console.log(
  `Demo fixtures: ${primary.totalRoutesEvaluated} routes · ${primary.citiesCovered.length} cities · ${primary.misjudgedCount} radius disagreements`,
);
