import { describe, it, expect } from 'vitest';
import { demoForPreset } from '../shared/src/assessment.js';
import { CITY_PRESETS } from '../shared/src/presets.js';
import { reprofile } from '../shared/src/analysis.js';
import {
  blocked,
  observationKey,
  makeObservation,
  readFieldNotes,
  observations,
  withRest,
  restSummary,
} from '../shared/src/fieldNotes.js';
import { generateEvaluationMarkdownReport } from '../shared/src/reports.js';
import { runCareAgent } from '../shared/src/careAgent.js';
import { urgent, locationWarning } from '../shared/src/safety.js';

const r = demoForPreset(CITY_PRESETS[0]);
const visit = r.walkingAudits.find((a) => a.category === 'community_clinic')!;
const key = observationKey(visit);
describe('从路线到实地记录', () => {
  it('休息会改变临界路线的结果，不能覆盖轮椅待核实', () => {
    expect(withRest(r, visit, 0)).toMatchObject({ within: true, total: 14.1 });
    expect(withRest(r, visit, 3)).toMatchObject({ within: false, total: 17.1 });
    expect(restSummary(r)).toContain('3/5');
    const wheelchair = reprofile(r, 'wheelchair_assisted', undefined, 2);
    expect(withRest(wheelchair, { ...visit, accessStatus: 'verify_lift' }, 0)).toMatchObject({
      within: false,
      verify: true,
    });
  });
  it('用户手填用时保留历史估算与当时步速，改动路线后不套用', () => {
    const record = { walks: { [key]: makeObservation(r, visit, 16.5) } };
    const faster = reprofile(r, 'active_elder');
    const loaded = readFieldNotes(faster, JSON.stringify(record));
    expect(loaded.walks?.[key]).toMatchObject({ reference: 14.1, speed: 0.65, minutes: 16.5 });
    expect(observations(faster, loaded)[0]).toContain('多 2.4 分钟');
    expect(observations(demoForPreset(CITY_PRESETS[1]), loaded)).toEqual([]);
    expect(observationKey({ ...visit, walkingDistanceMeters: 876 })).not.toBe(key);
  });
  it('未走通优先提醒，保存、报告和用时试算互不污染', () => {
    const record = { walks: { [key]: makeObservation(r, visit, null) } };
    expect(blocked(r, record)).toEqual(['社区医疗']);
    const report = generateEvaluationMarkdownReport(r, record);
    expect(report).toContain('未走通');
    expect(report).toContain('示例练习');
    expect(report).not.toContain(visit.targetId);
    expect(visit.isWithin15MinElderReal).toBe(true);
  });
  it('空、损坏、旧格式本机记录都能恢复页面', () => {
    expect(readFieldNotes(r, null)).toEqual({});
    expect(readFieldNotes(r, '{bad')).toEqual({});
    expect(readFieldNotes(r, JSON.stringify({ walks: { [key]: { minutes: -1 } } })).walks).toEqual({});
    expect(readFieldNotes(r, '{"entrance":{"answer":"issue"}}').checks?.entrance.answer).toBe('issue');
    expect(() => makeObservation(r, visit, -1)).toThrow();
    expect(() => makeObservation(r, visit, NaN)).toThrow();
  });
});
describe('常用问法与口径', () => {
  it.each([
    ['买菜要多久？', 'route', '340 米'],
    ['有哪些路需要核实电梯？', 'route', '台阶'],
    ['看看天气，能出门吗？', 'weather', '天气示例'],
    ['给家人写一条天气提醒', 'weather', '天气示例'],
    ['路上歇 3 分钟呢？', 'route', '3/5'],
    ['社区医疗休息5分钟要走多久', 'route', '19.1 分钟'],
    ['走 450 米，有 1 座天桥', 'calculator', '17.5 分钟'],
    ['走450米，没天桥没有台阶，休息三分钟', 'calculator', '14.5 分钟'],
    ['走450米，经过两座天桥', 'calculator', '23.5 分钟'],
    ['走 450 米，天桥自带台阶', 'calculator', '17.5 分钟'],
    ['走 450 米，不用过天桥', 'calculator', '11.5 分钟'],
    ['到社区医院歇三分钟呢？', 'route', '17.1 分钟'],
    ['社区医疗停留二十一分钟', 'route', '35.1 分钟'],
    ['走450米，歇三分钟', 'calculator', '14.5 分钟'],
    ['走４５０米，歇１分钟', 'calculator', '12.5 分钟'],
    ['走450米，休息-5分钟', 'general', '整数休息时间'],
    ['社区医疗休息九十一分钟', 'general', '整数休息时间'],
    ['走50000米', 'general', '20000'],
    ['这个小区适合养老吗', 'evaluate', '翠苑'],
    ['要去社康中心', 'route', '社区医疗'],
    ['帮我列一份现场核查清单', 'checklist', '台阶'],
    ['对比这两个地点', 'compare', '仅按双方共同'],
    ['对比桃源村和翠苑一区', 'general', '两地对比'],
    ['我应该吃什么药', 'general', '咨询'],
    ['轮椅去社区门诊多久', 'route', '社区医疗'],
    ['去门诊要多久', 'route', '14.1 分钟'],
    ['去医院门诊要多久', 'route', '普通驾车'],
    ['去药铺呢', 'route', '310 米'],
    ['步行到农贸市场要多久', 'route', '340 米'],
    ['公园附近的卫生间在哪', 'general', '没有核实公厕'],
    ['去社区门诊路上有座椅吗', 'general', '座椅'],
    ['走四百五十米，歇半小时', 'calculator', '41.5 分钟'],
    ['走450米，歇半个小时', 'calculator', '41.5 分钟'],
    ['走一千零五十米，不休息', 'calculator', '26.9 分钟'],
    ['走一百二十米，休息一刻钟', 'calculator', '18.1 分钟'],
    ['走两百米，休息一个小时', 'calculator', '65.1 分钟'],
    ['走五百米，休息一小时五分钟', 'calculator', '77.8 分钟'],
    ['走 450 米，歇一个半小时', 'calculator', '101.5 分钟'],
    ['走 450 米，歇两小时', 'general', '整数休息时间'],
    ['走450米，休息三分钟半', 'general', '整数休息时间'],
    ['走450米，歇五分钟再歇三分钟', 'general', '合计'],
    ['走450米，休息一会', 'general', '整数休息时间'],
    ['先走120米再走300米', 'general', '合计距离'],
    ['走一百二米', 'general', '整数米'],
    ['步速是0.7米/秒，走500米', 'general', '调整偏好'],
  ])('%s', async (message, intent, part) => {
    const a = await runCareAgent({
      message,
      currentEvaluation: r,
      comparisonTarget: demoForPreset(CITY_PRESETS[1]),
    });
    expect(a.intent).toBe(intent);
    expect(a.reply).toContain(part);
    if (a.intent === 'compare') {
      expect(a.attachedComparison?.left.walkingAudits.length).toBe(4);
      expect(a.selection?.left.walkingAudits.length).toBe(5);
    }
  });
  it('单条路线追问尊重上轮出行方式，新目的地和新起点优先', async () => {
    const first = await runCareAgent({ currentEvaluation: r, message: '轮椅去社区医院要多久' });
    const previous = { context: first.context!, routeTarget: first.routeTarget! };
    const ask = (message: string) => runCareAgent({ message, previous, currentEvaluation: r });
    const second = await ask('路上歇三分钟呢？');
    expect(second.context?.persona.id).toBe('wheelchair_assisted');
    expect(second.routeTarget).toBe(first.routeTarget);
    expect(second.restMinutes).toBe(3);
    for (const [q, minutes] of [
      ['路上歇半小时呢？', 30],
      ['那休息一刻钟呢', 15],
    ] as const) {
      const reply = await ask(q);
      expect(reply.routeTarget).toBe(first.routeTarget);
      expect(reply.restMinutes).toBe(minutes);
    }
    expect((await ask('买药休息3分钟呢')).routeTarget).not.toBe(first.routeTarget);
    expect((await ask('深圳市南山区桃源村歇三分钟呢')).reply).not.toContain('翠苑');
    expect((await ask('我胸痛，歇三分钟呢')).intent).toBe('emergency');
  });
  it.each([
    '妈妈突然半边身子无力',
    '胸口有点不舒服',
    '摔倒后爬不起来',
    '叫个120',
    '吸不上气',
    '心脏病发作',
    '老人晕过去了',
    '快打１２０',
    '突然说不清话',
    '老人流血止不住',
    '怎么叫都没反应',
    '爸爸脑出血，能走去社区医院吗？',
    '奶奶噎住了，社区医院还有多远？',
    '如何联系救护车',
    '120怎么打',
    '急救电话是多少',
    '快来救人',
    '她突然抽风了',
    '帮我拨幺二零',
    '突然嘴角歪还能走450米去诊所吗',
    '老人心脏骤停',
    '脑梗死了能自己去社区医院吗',
    'I CANNOT BREATHE',
  ])('紧急优先 %s', async (message) => {
    expect(urgent(message)).toBe(true);
    expect(locationWarning(message)).toContain('120');
    const answer = await runCareAgent({ currentEvaluation: r, message });
    expect(answer.intent).toBe('emergency');
    expect(answer.traces).toEqual([]);
    expect(answer.suggestedFollowUps).toEqual([]);
    expect(answer.routeTarget).toBeUndefined();
    expect(answer.reply).not.toMatch(/单程|车程|分钟/);
  });
  it.each(['走120米', '人民路120号', '医院普通车程多久', '比较两个小区'])('普通提问 %s', (message) => {
    expect(urgent(message)).toBe(false);
  });
});
