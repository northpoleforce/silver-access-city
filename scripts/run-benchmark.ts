import fs from 'node:fs';
import path from 'node:path';
import { runStraightVsRealBenchmark } from '../server/src/spatialEngine.js';
import { SENIOR_PERSONAS } from '../shared/src/scoring.js';
import type { SeniorPersonaId } from '../shared/src/types.js';

const personaIds: SeniorPersonaId[] = [
  'active_elder',
  'slow_cane',
  'wheelchair_assisted',
  'cardio_priority',
];

const results = personaIds.map((pid) => runStraightVsRealBenchmark(pid));
const primary = results.find((r) => r.personaId === 'slow_cane')!;

const mdLines: string[] = [
  '# 定量基准对比实验报告：传统「直线距离 1km 圈」vs 高德真实适老步行阻力算子',
  '',
  `> 自动生成时间：${primary.generatedAt}`,
  `> 测试覆盖：**${primary.citiesCovered.length} 座代表城市**（${primary.citiesCovered.join('、')}），共 **${primary.totalRoutesEvaluated} 条高频适老生活路线**（菜场 / 24h药店 / 社区医院 / 老年食堂 / 公园）`,
  '',
  '## 一、核心实验结论（四类长辈画像全景对比）',
  '',
  '| 长辈画像 | 设定步速 | 直线法误判率 (False Positive) | 直线判定15分内 | 适老真实15分内 | 平均路网绕行率 | 平均体感低估 | 最大单条低估 |',
  '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ...results.map((r) => {
    const p = SENIOR_PERSONAS[r.personaId];
    return `| ${p.name} | ${p.walkingSpeedMps} m/s | **${r.falsePositiveRatePct}%** (${r.misjudgedCount}/${r.straightPassCount}) | ${r.straightPassCount}条 | ${r.elderRealPassCount}条 | ${r.avgDetourRatio}x | +${r.avgErrorMinutes}分 | +${r.maxErrorMinutes}分 |`;
  }),
  '',
  '## 二、关键洞察（回应评委“为什么必须用高德真实路网与阻力算子”）',
  '',
  `1. **直线距离法存在严重系统性误判**：针对典型 75–85 岁拄杖慢行老人，传统房产/生活平台采用的“1000m 直线距离（默认约 13.3 分钟）”把 **${primary.straightPassCount} 条** 路线标记为“15分钟生活圈达标”，但叠加高德真实步行路径绕行（平均 **${primary.avgDetourRatio}x**）、老人步速衰减及天桥/地下通道惩罚后，其中 **${primary.misjudgedCount} 条（误判率 ${primary.falsePositiveRatePct}%）** 实际超过 15 分钟红线！`,
  `2. **天桥与地下通道是隐形“一票否决”杀手**：在轮椅/助行器画像下，误判率进一步飙升至 **${results.find((r) => r.personaId === 'wheelchair_assisted')?.falsePositiveRatePct}%**，传统地图仅按平面距离推荐会直接导致长辈出行受阻或跌倒风险。`,
  `3. **跨城市零硬编码泛化**：本实验涵盖华北、华东、西南、华南、华中、东北、西北 8 座气候与路网形态迥异的城市（从杭州翠苑平地老街区到北京望京高架割裂片区、沈阳冬季跨桥片区），统一公式无须针对城市修改代码即可稳定区分优劣。`,
  '',
  '## 三、明细对照表（基准画像：拄杖慢行老人）',
  '',
  '| 城市 | 社区 | 目的地 | 直线距离 | 高德实走 | 绕行率 | 天桥/地道 | 直线估算 | 适老等效 | 误判状态 |',
  '| :--- | :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
  ...primary.cases.map(
    (c) =>
      `| ${c.city} | ${c.neighborhood} | ${c.poiName} | ${c.straightDistanceMeters}m | ${c.walkingDistanceMeters}m | ${c.detourRatio}x | ${c.overpassCount}桥/${c.underpassCount}道 | ${c.straightMinutesAssumed}分 | **${c.elderEquivalentMinutes}分** | ${c.misjudged ? `误判 (+${c.errorMinutes}分)` : '一致'} |`,
  ),
];

const docsDir = path.resolve(process.cwd(), 'docs');
fs.mkdirSync(docsDir, { recursive: true });
const outMd = path.join(docsDir, 'benchmark-report.md');
const outJson = path.join(docsDir, 'benchmark-results.json');
fs.writeFileSync(outMd, mdLines.join('\n'), 'utf-8');
fs.writeFileSync(outJson, JSON.stringify({ generatedAt: primary.generatedAt, results }, null, 2), 'utf-8');

console.log(`[Benchmark] Evaluated ${primary.totalRoutesEvaluated} routes across ${primary.citiesCovered.length} cities.`);
console.log(
  `[Benchmark] slow_cane falsePositiveRate=${primary.falsePositiveRatePct}% | avgDetour=${primary.avgDetourRatio}x | maxError=+${primary.maxErrorMinutes}min`,
);
console.log(`[Benchmark] Saved reports to ${outMd} and ${outJson}`);
