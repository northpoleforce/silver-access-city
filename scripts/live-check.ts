import 'dotenv/config';
import { writeFileSync, mkdirSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { searchPlaces, evaluateLocation } from '../server/src/spatialEngine.js';
import { reprofile } from '../shared/src/analysis.js';
import { SENIOR_PERSONAS, walkCategories } from '../shared/src/scoring.js';
import type { EvaluationResult, SeniorPersonaId } from '../shared/src/types.js';

// Fixed before looking at the route outcomes. Only public, area-level residential POIs.
const origins = [
  ['杭州', '西湖区', '翠苑新村一区'],
  ['深圳', '南山区', '桃源村'],
  ['北京', '丰台区', '芳城园一区'],
  ['武汉', '洪山区', '保利时代北区'],
  ['成都', '武侯区', '玉林南路小区'],
  ['广州', '越秀区', '东湖新村'],
  ['重庆', '两江新区', '龙湖西苑'],
  ['南京', '建邺区', '南湖东路小区'],
  ['西安', '雁塔区', '中海城'],
  ['上海', '浦东新区', '康健新村'],
] as const;
const modes = Object.keys(SENIOR_PERSONAS) as SeniorPersonaId[];
const started = new Date().toISOString();
function count(r: EvaluationResult, id: SeniorPersonaId) {
  const p = reprofile(r, id),
    rows = p.walkingAudits;
  const reach = p.persona.walkingSpeedMps * 900;
  return {
    radiusKm: rows.filter((a) => a.straightDistanceMeters <= 1000).length,
    straight: rows.filter((a) => a.straightDistanceMeters <= reach).length,
    walk: rows.filter((a) => a.walkingDistanceMeters <= reach).length,
    adjusted: rows.filter((a) => a.isWithin15MinElderReal).length,
    loss: rows.filter((a) => a.straightDistanceMeters <= reach && !a.isWithin15MinElderReal).length,
    gain: rows.filter((a) => a.straightDistanceMeters > reach && a.isWithin15MinElderReal).length,
    rest3: rows.filter(
      (a) =>
        a.isWithin15MinElderReal &&
        a.walkingDistanceMeters / (60 * p.persona.walkingSpeedMps) + a.barrierPenaltyMinutes + 3 <= 15,
    ).length,
  };
}
function summarize(r: EvaluationResult, elapsed: number) {
  const endpoints = [...new Set(r.evidence.map((e) => e.endpoint))].sort().map((endpoint) => {
    const rows = r.evidence.filter((e) => e.endpoint === endpoint);
    return { endpoint, calls: rows.length, failures: rows.filter((e) => e.status === 'error').length };
  });
  return {
    time: r.evaluatedAt,
    elapsedMs: Math.round(elapsed),
    source: r.dataSourceMode,
    coverage: r.coverage,
    routes: r.walkingAudits.length,
    missing: walkCategories.filter((k) => !r.walkingAudits.some((a) => a.category === k)),
    geometry: r.walkingAudits.filter((a) => a.hasGeometry).length,
    stepHints: r.walkingAudits.filter((a) => a.accessStatus === 'verify_lift').length,
    driving: r.emergencyRoutes.length,
    weather: !!r.weatherCare && !r.weatherCare.stale,
    methods: modes.map((id) => ({ id, ...count(r, id) })),
    endpoints,
  };
}
if (!process.argv.includes('--confirm-live') || !process.env.AMAP_WEB_KEY) {
  console.error('该独立检查会消耗高德配额。配置服务端 Key 后，使用 npm run study -- --confirm-live。');
  process.exit(2);
}
const data: Array<{
  city: string;
  district: string;
  name: string;
  status: string;
  result?: ReturnType<typeof summarize>;
}> = [];
for (const [city, district, name] of origins) {
  const before = performance.now();
  const origin = { city, district, name };
  try {
    const places = await searchPlaces(city + name, city);
    const matches = places.filter(
      (p) => p.kind === '住宅' && p.name === name && p.district === city + '市' + district,
    );
    if (matches.length !== 1) {
      data.push({ ...origin, status: 'UNCONFIRMED' });
      console.info(city, '未唯一确认目标住宅');
      continue;
    }
    const r = await evaluateLocation({ address: name, source: 'live', placeId: matches[0].placeId });
    if (r.dataSourceMode !== 'live_amap' || r.city !== city + '市' || r.district !== district)
      throw new Error('Mismatch');
    const result = summarize(r, performance.now() - before);
    data.push({ ...origin, status: 'OK', result });
    console.info(city, result.routes, result.coverage, result.elapsedMs + 'ms');
  } catch (e) {
    const code = String((e as { code?: string }).code || 'UNAVAILABLE');
    const status = /^[A-Z_]{2,30}$/.test(code) ? code : 'FAILED';
    data.push({ ...origin, status });
    console.info(city, status);
  }
}
const usable = data.flatMap((row) => (row.result ? [row.result] : []));
const sum = (f: (r: ReturnType<typeof summarize>) => number) => usable.reduce((s, v) => s + f(v), 0);
const total = sum((r) => r.routes);
const stats = modes.map((id, i) => {
  const add = (key: keyof ReturnType<typeof count>) => sum((r) => r.methods[i][key]);
  return {
    id,
    speed: SENIOR_PERSONAS[id].walkingSpeedMps,
    radiusKm: add('radiusKm'),
    straight: add('straight'),
    walk: add('walk'),
    adjusted: add('adjusted'),
    loss: add('loss'),
    gain: add('gain'),
    rest3: add('rest3'),
  };
});
const traces = usable.flatMap((r) => r.endpoints);
const calls = traces.reduce((s, e) => s + e.calls, 0),
  failures = traces.reduce((s, e) => s + e.failures, 0);
const first = stats.find((row) => row.id === 'slow_cane')!;
const lines = [
  '# 高德在线检索复核 · 十城公共小区',
  '',
  `采集时段为 ${started} 至 ${new Date().toISOString()}（UTC）。从本地运行与生产相同的高德查询逻辑。每处按市、区、名称和住宅类别唯一匹配，未匹配不替换。`,
  '',
  `共尝试 ${data.length} 个起点，成功 ${usable.length} 个，获得 ${total} 条代表路线，${sum((r) => r.geometry)} 条带折线。提供医院普通车程的起点有 ${sum((r) => Number(r.driving > 0))} 个，天气未过期的有 ${sum((r) => Number(r.weather))} 个。成功评估关联 ${calls} 次高德请求，其中 ${failures} 次失败，含重试前的失败，不含另行加载的底图。`,
  '',
  '## 同一批路线，改变计算条件',
  '',
  '| 方式 | 速度 m/s | 一公里内 | 同速直线 | 路网距离 | 含障碍 | 再休息 3 分钟 | 直线达标后改判超时或待核实 | 反向变化 |',
  '|---|---:|---:|---:|---:|---:|---:|---:|---:|',
  ...stats.map(
    (s) =>
      `| ${SENIOR_PERSONAS[s.id].name} | ${s.speed} | ${s.radiusKm} | ${s.straight} | ${s.walk} | ${s.adjusted} | ${s.rest3} | ${s.loss} | ${s.gain} |`,
  ),
  '',
  `除一公里列外均按单程 15 分钟。慢行拄杖时，同速直线达标的 ${first.straight} 条中有 ${first.loss} 条在加入路网与障碍规则后未达标。加 3 分钟休息会再使 ${first.adjusted - first.rest3} 条越过阈值。${sum((r) => r.stepHints)} 条路线说明提示天桥、地道或台阶，未提示仍要现场核实。`,
  '',
  '## 逐点结果',
  '',
  '| 市区 | 公共起点 | 状态 | 获得路线 / 5 | 同速直线 | 路网距离 | 含障碍 | 再休息 3 分钟 | 用时 ms |',
  '|---|---|---|---:|---:|---:|---:|---:|---:|',
  ...data.map(({ city, district, name, result: r, status }) => {
    const m = r?.methods.find((x) => x.id === 'slow_cane');
    return `| ${city}${district} | ${name} | ${r?.coverage ?? status} | ${r?.routes ?? '—'} | ${m?.straight ?? '—'} | ${m?.walk ?? '—'} | ${m?.adjusted ?? '—'} | ${m?.rest3 ?? '—'} | ${r?.elapsedMs ?? '—'} |`;
  }),
  '',
  '逐点采用慢行拄杖。full 表示五类代表路线与评分维度齐备，partial 表示有缺项，insufficient 表示暂停综合评分。未取得的路线不进入分母。时长包括地点候选、节流排队、路径规划及数据汇总。',
  '',
  '## 证据边界',
  '',
  '起点经事先筛选以覆盖多个城市和同名地点，属于便利样本。每类从附近候选中保留一条代表路线，存在筛选偏差。没有实走真值，分歧不能解读为误判率、跌倒风险、通行许可或城市排名。三分钟休息属于假设。高德持续更新，复测可能不同。',
  '',
  '运行 `npm run study -- --confirm-live` 将重新检索并更新本页及同名 JSON。文件仅保留预先公开列明的起点、衍生数量、时间和接口统计，不保留用户输入、地点令牌、坐标、地图图片或上游响应。',
  '',
];
if (!usable.length) throw new Error('没有取得任何有效地点，保留已有复核文件。');
mkdirSync('docs', { recursive: true });
writeFileSync(
  'docs/live-check.json',
  JSON.stringify(
    { started, finished: new Date().toISOString(), samples: data, stats, total, calls, failures },
    null,
    2,
  ) + '\n',
);
writeFileSync('docs/live-check.md', lines.join('\n'));
console.info('finished', usable.length, total, calls, failures);
