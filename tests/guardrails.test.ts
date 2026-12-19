import { afterEach, describe, expect, it, vi } from 'vitest';
import { matchPresetByAddress, CITY_PRESETS } from '../shared/src/presets.js';
import {
  buildWalkingRouteAudit,
  estimateTrip,
  parseWalkingStepBarriers,
} from '../shared/src/barrierParser.js';
import { compareResults, gridFor, profile, reprofile, scoreText } from '../shared/src/analysis.js';
import { computeCompositeScore, normalizeWeights, SENIOR_PERSONAS } from '../shared/src/scoring.js';
import { generateGridWorksheet, generateEvaluationMarkdownReport } from '../shared/src/reports.js';
import { runCareAgent } from '../shared/src/careAgent.js';
import { AmapWebClient } from '../server/src/amapClient.js';
import { evaluateLocation, runStraightVsRealBenchmark } from '../server/src/spatialEngine.js';

const slow = SENIOR_PERSONAS.slow_cane;
const wheel = SENIOR_PERSONAS.wheelchair_assisted;
const demo = (address = '翠苑一区') => evaluateLocation({ address, source: 'demo' });
afterEach(() => vi.unstubAllGlobals());

describe('地址和数据来源', () => {
  it.each([
    '深圳市南山区桃源村',
    '杭州',
    '沈阳市',
    '北京市和平区',
    '杭州翠苑二区',
    '杭州西湖区别的小区',
    '',
    '望京某新楼',
    '深圳翠苑一区',
  ])('不给 %s 套用样例', async (address) => {
    expect(matchPresetByAddress(address)).toBeNull();
    await expect(demo(address)).rejects.toMatchObject({ code: 'NO_DEMO' });
  });
  it('同名异地必须重新选择', () => expect(matchPresetByAddress('翠苑一区', '苏州')).toBeNull());
  it('样例不会访问网络或伪造调用记录，报告和关怀卡均有来源', async () => {
    const spy = vi.fn();
    vi.stubGlobal('fetch', spy);
    for (const p of CITY_PRESETS) {
      const r = await demo(p.id);
      expect(r.queryAddress).toBe(p.queryAddress);
      expect(r.weatherCare?.familyShareCard).toContain('示例');
      expect(generateEvaluationMarkdownReport(r)).toContain('演示样例');
      expect(r.evidence).toEqual([]);
      expect(r.amapCallIds).toEqual([]);
    }
    expect(spy).not.toHaveBeenCalled();
  });
  it('上游失败不会回退到样例', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ status: '0', infocode: '10001' })),
    );
    await expect(
      evaluateLocation({ address: '翠苑一区', source: 'live', amapWebKey: 'k'.repeat(32) }),
    ).rejects.toMatchObject({ status: 503 });
  });
  it('零度不能变成 12 度，调用记录仅含必要参数', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          status: '1',
          lives: [
            {
              reporttime: '2026-12-10 10:00:00',
              temperature: '0',
              weather: '雪',
              humidity: '80',
              windpower: '3',
              city: '测试市',
            },
          ],
        }),
      ),
    );
    const api = new AmapWebClient('k'.repeat(32));
    expect((await api.weather('110105', '测试市')).liveTemp).toBe(0);
    const logs = JSON.stringify(api.audit.entries);
    expect(logs).not.toContain('110105');
    expect(logs).not.toContain('k'.repeat(32));
    expect(api.audit.entries.length).toBe(2);
  });
  it('拒绝将公交站或区县当作住宅入口', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          status: '1',
          geocodes: [{ location: '120,30', city: '杭州', level: '公交地铁站点', adcode: '330106' }],
        }),
      ),
    );
    const api = new AmapWebClient('k'.repeat(32));
    await expect(api.geocode('翠苑一区')).rejects.toMatchObject({ code: 'AMBIGUOUS' });
  });
});

describe('可复算的出行规则', () => {
  it('同一地址切换速度、画像后能回到原结果', async () => {
    const base = await demo('良渚文化村');
    const a = reprofile(base, 'wheelchair_assisted');
    expect(a.walkingAudits[0].accessStatus).toBe('verify_lift');
    expect(a.walkingAudits[0].isWithin15MinElderReal).toBe(false);
    const b = reprofile(a, 'slow_cane');
    expect(b.overallScore).toBe(base.overallScore);
    expect(b.walkingAudits.map((r) => r.elderEquivalentMinutes)).toEqual(
      base.walkingAudits.map((r) => r.elderEquivalentMinutes),
    );
    expect(
      reprofile(base, 'slow_cane', undefined, 1).walkingAudits[0].elderEquivalentMinutes,
    ).toBeLessThan(base.walkingAudits[0].elderEquivalentMinutes);
  });
  it('无医院数据不能给出就医时效或综合评级', async () => {
    const base = await demo();
    const result = { ...base, ...computeCompositeScore({ ...base, emergencyRoutes: [] }) };
    expect(result.coverage).toBe('insufficient');
    expect(result.overallScore).toBeNull();
    expect(scoreText(result)).toContain('不评分');
    expect(result.dimensions[0].weight).toBe(0);
    expect(result.dimensions[0].summary).not.toContain('分钟');
  });
  it('过天桥不重复收主干道加时，无台阶、沿大道行走不会误报', () => {
    const step = (instruction: string) =>
      parseWalkingStepBarriers({ instruction, road: '建设大道', distance: 40, duration: 33 }, slow)
        .barriers;
    expect(step('沿建设大道走40米，无台阶')).toEqual([]);
    expect(step('不走人行天桥')).toEqual([]);
    expect(step('经过人行天桥的楼梯').map((b) => b.type)).toEqual(['overpass']);
    expect(step('过人行天桥，再走一段台阶').map((b) => b.type)).toEqual(['overpass', 'stairs']);
    expect(step('沿天桥路向东')).toEqual([]);
    expect(step('走人行天桥横穿建设大道').map((b) => b.type)).toEqual(['overpass']);
  });
  it('恰好 15 分与 15.03 分不能同判，更不会把高差判成轮椅可达', () => {
    const input = { meters: 585, stairs: 0, tunnels: 0, bridges: 0, crossings: 0, rest: 0 };
    expect(estimateTrip(input, slow)).toMatchObject({ within: true, total: 15 });
    expect(estimateTrip({ ...input, meters: 586 }, slow)).toMatchObject({ within: false, total: 15.1 });
    expect(estimateTrip({ ...input, meters: 40, stairs: 1 }, wheel)).toMatchObject({
      within: false,
      verify: true,
    });
    expect(() => estimateTrip({ ...input, meters: -2 }, slow)).toThrow();
    expect(() => profile('active_elder', 0)).toThrow();
  });
  it('没有高德折线时不使用伪造路径，连续两步提及同一天桥不重复计费', () => {
    const p = CITY_PRESETS[0];
    const step = { instruction: '上天桥', distance: 10, duration: 8 };
    const r = buildWalkingRouteAudit({
      ...p.walkingRoutes[0],
      origin: p.location,
      persona: slow,
      rawSteps: [step, step],
      polyline: [],
    });
    expect(r.hasGeometry).toBe(false);
    expect(r.polyline).toEqual([]);
    expect(r.overpassCount).toBe(1);
    expect(r.barrierPenaltyMinutes).toBe(6);
  });
  it('任意非负偏好都归一到 100，包括三等分和全零', () => {
    for (const u of [0, 1, 22, 50, 99]) {
      const result = normalizeWeights({ emergency: u, walking: u, park: u, daily: 0, quiet: 0 });
      expect(Object.values(result).reduce((a, b) => a + b)).toBe(100);
    }
  });
  it('两地仅比较共同的路线，同址并列，来源不一致不排名', async () => {
    const a = await demo(),
      b = await demo('良渚文化村');
    expect(compareResults(a, a).winner).toBe('tie');
    expect(compareResults(a, { ...b, dataSourceMode: 'live_amap' }).winner).toBe('incomparable');
    const cmp = compareResults(a, b);
    expect(cmp.left.walkingAudits).toHaveLength(4);
    expect(cmp.headlineInsight).toContain('共同');
    expect(a.walkingAudits).toHaveLength(5);
  });
  it('4×4 网格无虚构的障碍和人次，重复计算一致', async () => {
    const a = await demo('望京宏昌峻景'),
      grid = gridFor(a, 4);
    expect(grid.cells.length).toBe(16);
    expect(grid).toEqual(gridFor(a, 4));
    expect(grid.cells[0]).not.toHaveProperty('barrierCount');
    expect(JSON.stringify(grid)).not.toContain('常住老人');
  });
  it('未知点位不能被当成低分或走访优先级，单一类别也要暂停排名', async () => {
    const r = await demo();
    for (const emergencyRoutes of [r.emergencyRoutes, []]) {
      const empty = { ...r, emergencyRoutes, pois: [] };
      const grid = gridFor(empty, 3);
      expect(grid.summary).toMatchObject({
        highPriorityCount: 0,
        unscoredCount: 9,
        avgScore: null,
        topRecommendations: [],
      });
      expect(grid.cells[0].overallScore).toBeNull();
      expect(generateGridWorksheet(empty, grid)).toContain('暂停排名');
      expect((await runCareAgent({ currentEvaluation: empty, message: '社区网格' })).reply).toContain(
        '暂不排名',
      );
    }
  });
  it('走访单有来源和逐格记录位，避免嵌入坐标和令牌', async () => {
    const r = await demo(),
      g = gridFor(r, 4);
    const text = generateGridWorksheet(r, g);
    expect(text).toContain('演示样例');
    expect(text).toContain('G4-4');
    expect(text).toContain(g.summary.topRecommendations[0].recommendedFacility);
    expect(text).not.toContain(r.requestId);
    expect(text).not.toContain(String(r.location.lng));
  });
  it('三种基准拆分与分母正确', () => {
    const d = runStraightVsRealBenchmark();
    expect([
      d.totalRoutesEvaluated,
      d.straightPassCount,
      d.sameSpeedPassCount,
      d.routeOnlyPassCount,
      d.elderRealPassCount,
    ]).toEqual([35, 35, 26, 19, 19]);
    expect(d.sameSpeedGapCount).toBe(7);
    expect(d.disagreementPct).toBe(45.7);
  });
});

describe('护航助手', () => {
  it.each([
    '妈妈突然胸痛，能走着去医院吗？',
    '胸口很疼',
    '爸爸晕倒了',
    '喘不上气',
    '突然说不出话',
    '摔倒了叫不醒',
    '帮我打120',
    '胸 闷',
  ])('优先处理 %s', async (message) => {
    const result = await runCareAgent({ message });
    expect(result.intent).toBe('emergency');
    expect(result.reply).toContain('120');
    expect(result.traces).toHaveLength(0);
    expect(result.attachedEvaluation).toBeUndefined();
  });
  it('未知地点不会沿用当前样例', async () => {
    const result = await runCareAgent({
      message: '请评估深圳市南山区桃源村',
      currentEvaluation: await demo(),
    });
    expect(result.reply).not.toContain('翠苑');
    expect(result.reply).toContain('确认');
  });
  it('路线、看房与手算能在当前上下文执行', async () => {
    const currentEvaluation = await demo();
    for (const [message, intent] of [
      ['买药要走多久？', 'route'],
      ['有哪些路需要核实电梯？', 'route'],
      ['怎么现场看房？', 'checklist'],
      ['走 450 米，有 1 座天桥', 'calculator'],
    ]) {
      expect((await runCareAgent({ currentEvaluation, message })).intent).toBe(intent);
    }
  });
});
