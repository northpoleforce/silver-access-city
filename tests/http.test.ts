import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { beforeAll, afterAll, describe, it, expect } from 'vitest';
import type { Server } from 'node:http';
import { createApp } from '../server/src/index.js';
import type { EvaluationResult } from '../shared/src/types.js';

let base: string;
let server: Server;

beforeAll(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('missing port');
  base = `http://127.0.0.1:${address.port}/api/`;
});
afterAll(async () => {
  server.close();
  server.closeIdleConnections();
  await once(server, 'close');
});
function call(path: string, data?: object) {
  return fetch(
    base + path,
    data
      ? { method: 'POST', body: JSON.stringify(data), headers: { 'Content-Type': 'application/json' } }
      : undefined,
  );
}
async function demo(address = 'hz-cuiyuan'): Promise<EvaluationResult> {
  const response = await call('evaluate', { address, source: 'demo' });
  expect(response.status).toBe(200);
  return response.json();
}

describe('HTTP 用户流程（无外部服务）', () => {
  it('状态明确区分未配置高德和可用的示例，结果不被公共缓存', async () => {
    const health = await call('health');
    expect(health.status).toBe(200);
    expect(health.headers.get('cache-control')).toContain('no-store');
    expect(health.headers.get('content-security-policy')).toContain("frame-ancestors 'none'");
    expect(await health.json()).toMatchObject({
      service: 'silver-access-city',
      version: '2.0.0',
      liveAmapConfigured: false,
    });
    const m = await (await call('meta')).json();
    expect(m.live).toBe(false);
    expect(m.presets).toHaveLength(10);
    expect(m.personas).toHaveLength(4);
  });
  it('从评估到问答、切换步速和导出沿用同一地点', async () => {
    const r = await demo(),
      requestId = r.requestId;
    const walk = await (
      await call('agent/chat', { requestId, message: '去药店要多久？', speed: 0.5 })
    ).json();
    expect(walk.intent).toBe('route');
    expect(walk.reply).toContain('10.3 分钟');
    expect(walk.routeTarget).toBe(r.walkingAudits[1].targetId);
    const report = await (await call('report/markdown', { requestId, speed: 0.5 })).json();
    expect(report.markdown).toContain('0.5 米/秒');
    expect(report.markdown).toContain('10.3 分钟');
    expect(report.markdown).toContain('演示样例');
    expect(report.markdown).not.toContain(requestId);
  });
  it('两项目可复算，清单与报告使用共同项目得分', async () => {
    const a = await demo(),
      b = await demo('hz-liangzhu');
    const response = await call('compare', {
      leftAddress: '翠苑一区',
      rightAddress: '良渚文化村',
      source: 'demo',
    });
    const compared = await response.json();
    expect(compared.left.walkingAudits).toHaveLength(4);
    expect(a.walkingAudits).toHaveLength(5);
    const text = await (
      await call('report/markdown', { requestId: a.requestId, otherId: b.requestId })
    ).json();
    expect(text.markdown).toContain(compared.headlineInsight);
    expect(text.markdown).toContain(b.queryAddress);
  });
  it('网格与样例对照服从用户选择', async () => {
    const scan = await (
      await call('blindspot', { districtAddress: '良渚文化村', gridSize: 4, source: 'demo' })
    ).json();
    expect(scan.cells).toHaveLength(16);
    const bench = await (await call('benchmark?personaId=wheelchair_assisted')).json();
    expect(bench.personaId).toBe('wheelchair_assisted');
    expect(bench.totalRoutesEvaluated).toBe(35);
  });
  it('已失效的上下文不会阻碍急症提示', async () => {
    const requestId = randomUUID();
    expect((await call('report/markdown', { requestId })).status).toBe(410);
    const response = await call('agent/chat', {
      requestId,
      message: '胸口像被压住一样难受，去医院要多久',
    });
    const result = await response.json();
    expect(result.intent).toBe('emergency');
    expect(result.reply).toContain('120');
    expect(result.reply).not.toContain('分钟');
  });
  it('示例明确拒绝提供真实路线底图', async () => {
    const r = await demo();
    expect((await call(`map/${r.requestId}/0`)).status).toBe(404);
  });
  it.each([
    ['evaluate', { address: '深圳市南山区桃源村', source: 'demo' }, 422],
    ['evaluate', { address: '翠苑一区', source: 'live' }, 503],
    ['places', { query: '桃源村' }, 503],
    ['evaluate', { address: '翠苑一区', speed: 0 }, 400],
    ['places', { query: '桃源村三单元102室' }, 400],
    ['places', { query: '桃源村', city: '电话：请保密' }, 400],
    ['compare', { leftAddress: '杭州', rightAddress: '西安', customWeights: { walking: -1 } }, 400],
    ['blindspot', { districtAddress: '翠苑一区', gridSize: 8 }, 400],
    ['agent/chat', { message: '' }, 400],
    ['report/markdown', { requestId: '尚未查询' }, 400],
    ['places', { query: '字'.repeat(20000) }, 413],
  ] as const)('%s 的错误输入保留明确的 HTTP 状态', async (path, data, status) => {
    const response = await call(path, data);
    expect(response.status).toBe(status);
    const result = await response.json();
    expect(result.error).toBeTruthy();
    expect(result).not.toHaveProperty('overallScore');
  });
});
