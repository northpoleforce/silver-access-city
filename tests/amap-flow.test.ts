import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { AmapWebClient } from '../server/src/amapClient.js';
import { searchPlaces, evaluateLocation, getStaticMap, getResult } from '../server/src/spatialEngine.js';
import type { LookupProgress } from '../shared/src/types.js';
import { createApp } from '../server/src/index.js';
import { once } from 'node:events';

const nativeFetch = globalThis.fetch;
const webKey = 'test'.repeat(8);
const publicName = '春风社区';
const response = (part: Record<string, unknown>) => Response.json({ status: '1', ...part });
function provider(input: URL | RequestInfo) {
  const url = new URL(String(input)),
    q = url.searchParams;
  if (url.hostname === '127.0.0.1') throw new Error('local request should use nativeFetch');
  if (url.origin !== 'https://restapi.amap.com' || q.get('key') !== webKey)
    throw new Error('unexpected provider');
  switch (url.pathname) {
    case '/v3/assistant/inputtips': {
      const tip = {
        name: publicName,
        location: '120.3,30.2',
        district: '浙江省杭州市西湖区',
        typecode: '120300',
        adcode: '330106',
        address: '测试_x000D_路',
      };
      return response({
        tips: [
          { ...tip, name: '次要小区' },
          { ...tip, name: '某楼123室' },
          { ...tip, typecode: '150500' },
          tip,
          { ...tip, name: '定位错误', location: '0,0' },
        ],
      });
    }
    case '/v3/place/around': {
      const keyword = q.get('keywords') ?? '';
      const types = q.get('types');
      const name =
        types === '090601'
          ? '区药房'
          : types === '110101'
            ? '白鹭公园'
            : types === '090101'
              ? '第一人民医院'
              : types?.includes('150500')
                ? '文一路公交站'
                : keyword.includes('社康')
                  ? '怡家社康中心'
                  : keyword.includes('老年')
                    ? '社区长者食堂'
                    : keyword.includes('立交')
                      ? '高架桥'
                      : '春风菜市场';
      const poi = { id: name, name, address: '示例路', type: '地点', location: '120.303,30.201' };
      const distractor = { ...poi, id: '2', name: '春风菜市场熟食专卖店', location: '120.301,30.2' };
      return response({ pois: [distractor, poi, poi] });
    }
    case '/v3/weather/weatherInfo':
      return response(
        q.get('extensions') === 'base'
          ? {
              lives: [
                {
                  weather: '阴',
                  temperature: '0',
                  humidity: '55',
                  windpower: '3',
                  reporttime: '2026-12-20 00:00:00',
                  city: '西湖区',
                },
              ],
            }
          : { forecasts: [{ casts: [] }] },
      );
    case '/v3/direction/walking':
      return response({
        route: {
          paths: [
            {
              distance: '420',
              duration: '320',
              steps: [
                {
                  instruction: '走人行天桥',
                  distance: '420',
                  duration: '320',
                  polyline: '120.3,30.2;120.303,30.201',
                },
              ],
            },
          ],
        },
      });
    case '/v5/direction/driving':
      return response({ route: { paths: [{ distance: '2000', cost: { duration: '600' } }] } });
    case '/v3/staticmap':
      return new Response(Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]), {
        headers: { 'Content-Type': 'image/png' },
      });
    default:
      throw new Error('unsupported path');
  }
}
const stub = vi.fn(async (input: URL | RequestInfo) => provider(input));
beforeEach(() => {
  stub.mockClear();
  vi.stubEnv('AMAP_WEB_KEY', webKey);
  vi.stubGlobal('fetch', stub);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('可控的地图接口模拟', () => {
  it('筛掉房号与坐标异常，住宅优先于同名车站，令牌须对应原地点', async () => {
    const [place, ...others] = await searchPlaces('杭州' + publicName);
    expect(place).toMatchObject({
      name: publicName,
      district: '杭州市西湖区',
      kind: '住宅',
      address: '测试 路',
    });
    expect(others).toHaveLength(2);
    await expect(
      evaluateLocation({ address: '另一处起点', source: 'live', placeId: place.placeId }),
    ).rejects.toMatchObject({ status: 410 });
    expect(stub).toHaveBeenCalledTimes(1);
  });
  it('重复查询与底图请求合并，切换速度不重新请求，记录中不含原文与坐标', async () => {
    const [place] = await searchPlaces(publicName);
    const opt = { address: place.name, placeId: place.placeId, source: 'live' } as const;
    const progress: LookupProgress[] = [];
    const [a, b] = await Promise.all([
      evaluateLocation({ ...opt, progress: (v) => progress.push(v) }),
      evaluateLocation({ ...opt, speed: 1.2 }),
    ]);
    expect(a.requestId).toBe(b.requestId);
    expect(a.walkingAudits).toHaveLength(5);
    expect(a.walkingAudits[0].targetName).toBe('春风菜市场');
    expect(a.walkingAudits[2].targetName).toContain('社康中心');
    expect(a.walkingAudits[0].elderEquivalentMinutes).toBeGreaterThan(
      b.walkingAudits[0].elderEquivalentMinutes,
    );
    expect(progress.at(-1)).toEqual({ facilities: 8, walks: 5, hospitals: true, weather: true });
    expect(progress).toHaveLength(16);
    expect(a.evidence.length).toBe(stub.mock.calls.length);
    for (const value of [webKey, publicName, '120.303', '测试 路', '330106'])
      expect(JSON.stringify(a.evidence)).not.toContain(value);
    const count = stub.mock.calls.length;
    await evaluateLocation(opt);
    await Promise.all([getStaticMap(a.requestId, 0), getStaticMap(a.requestId, 0)]);
    await getStaticMap(a.requestId, 0);
    expect(stub.mock.calls.length).toBe(count + 1);
  });
  it('空医院结果不会被换成合成分数，缺项可重试', async () => {
    stub.mockImplementation(async (x) =>
      new URL(String(x)).pathname.includes('driving') ? response({ route: { paths: [] } }) : provider(x),
    );
    const [p] = await searchPlaces(publicName);
    const opt = { address: p.name, source: 'live', placeId: p.placeId } as const;
    const result = await evaluateLocation(opt);
    expect(result.coverage).toBe('insufficient');
    expect(result.overallScore).toBeNull();
    expect(result.missing).toContain('hospital_er');
    stub.mockImplementation(async (x) => provider(x));
    expect((await evaluateLocation(opt)).coverage).toBe('full');
  });
  it('候选和评估在空闲 15 分钟后失效', async () => {
    vi.useFakeTimers();
    const [p] = await searchPlaces(publicName);
    const opt = { source: 'live', placeId: p.placeId, address: p.name } as const;
    const result = await evaluateLocation(opt);
    expect(getResult(result.requestId)).toMatchObject({ queryAddress: p.name });
    vi.advanceTimersByTime(15 * 60000 + 1);
    expect(() => getResult(result.requestId)).toThrow(/过期/);
    await expect(evaluateLocation(opt)).rejects.toMatchObject({ status: 410 });
  });
  it('传输中断后只重试一次，保留失败记录', async () => {
    vi.useFakeTimers();
    stub.mockRejectedValueOnce(new TypeError('connection lost'));
    const c = new AmapWebClient();
    const task = c.inputTips(publicName);
    await vi.advanceTimersByTimeAsync(700);
    expect(await task).toHaveLength(3);
    expect(c.audit.entries.map((e) => e.status)).toEqual(['error', 'ok']);
    expect(c.audit.entries[0].summary).toBe('连接中断');
  });
  it('HTTP 流先给出实际完成进度，最后只发送一个结果或错误', async () => {
    const server = createApp().listen(0, '127.0.0.1');
    try {
      await once(server, 'listening');
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('port not bound');
      const [p] = await searchPlaces(publicName);
      const stream = async (address: string) => {
        const res = await nativeFetch(`http://127.0.0.1:${addr.port}/api/evaluate`, {
          method: 'POST',
          body: JSON.stringify({ address, source: 'live', placeId: p.placeId }),
          headers: { Accept: 'application/x-ndjson', 'Content-Type': 'application/json' },
        });
        expect(res.headers.get('content-type')).toContain('application/x-ndjson');
        return (await res.text())
          .trim()
          .split('\n')
          .map((l) => JSON.parse(l));
      };
      const frames = await stream(p.name);
      expect(frames.at(0)).toMatchObject({ type: 'progress', progress: { facilities: 0 } });
      expect(frames.at(-1)).toMatchObject({ type: 'done', result: { queryAddress: p.name } });
      expect(frames.filter((f) => f.type === 'done')).toHaveLength(1);
      expect((await stream('错选的地点'))[0]).toMatchObject({ type: 'error', code: 'EXPIRED' });
    } finally {
      server.close();
      server.closeIdleConnections();
    }
  });
});
