import { demoForPreset, runStraightVsRealBenchmark } from '../../shared/src/assessment';
import { runCareAgent } from '../../shared/src/careAgent';
import { CITY_PRESETS } from '../../shared/src/presets';
import type {
  EvaluationResult,
  PlaceCandidate,
  ScoreWeights,
  SeniorPersonaId,
} from '../../shared/src/types';
export type Preset = { id: string; queryAddress: string; city: string; district: string };
export type Meta = { live: boolean; presets: Preset[] };
export const localMetadata: Meta = {
  live: false,
  presets: CITY_PRESETS.map(({ id, city, district, queryAddress }) => ({
    id,
    city,
    district,
    queryAddress,
  })),
};
export function localDemo(id: string) {
  const preset = CITY_PRESETS.find((p) => p.id === id);
  if (!preset) throw new Error('没有匹配的示例。');
  return demoForPreset(preset);
}
async function request<T>(url: string, body?: object, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 35000);
  try {
    const response = await fetch('./api/' + url, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: body ? { 'Content-Type': 'application/json' } : {},
      cache: 'no-store',
      signal: controller.signal,
    });
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw new Error('服务暂时不可用，请稍后重试。');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '查询未完成，请检查地点。');
    return data;
  } catch (error) {
    if (controller.signal.aborted) throw new Error('这次查询已取消或用时过长，请稍后重试。');
    if (error instanceof TypeError || error instanceof SyntaxError)
      throw new Error('连接未完成，请检查网络后重试。');
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
export const api = {
  meta: (signal?: AbortSignal) => request<Meta>('meta', undefined, signal),
  demo: (id: string) => localDemo(id),
  search: (query: string, city: string, signal?: AbortSignal) =>
    request<{ places: PlaceCandidate[] }>('places', { query, city }, signal),
  live: (p: PlaceCandidate, signal?: AbortSignal) =>
    request<EvaluationResult>(
      'evaluate',
      { source: 'live', address: p.name, placeId: p.placeId },
      signal,
    ),
  benchmark: (id: SeniorPersonaId) => runStraightVsRealBenchmark(id),
  chat: (
    message: string,
    r: EvaluationResult,
    other: EvaluationResult | undefined,
    weights: ScoreWeights,
  ) =>
    runCareAgent({
      message,
      currentEvaluation: r,
      comparisonTarget: other,
      personaId: r.persona.id,
      speed: r.persona.walkingSpeedMps,
      customWeights: weights,
    }),
};
export function msg(e: unknown) {
  return e instanceof Error ? e.message : '操作未完成，请重试。';
}
export function download(name: string, text: string) {
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' }));
  link.href = url;
  link.download = name.replace(/[\\/:*?"<>|]/g, '-') + '.md';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function readLocal(key: string) {
  try {
    return localStorage.getItem('silver.v2.' + key);
  } catch {
    return null;
  }
}
export function storeLocal(key: string, value: string) {
  try {
    if (value === '') localStorage.removeItem('silver.v2.' + key);
    else localStorage.setItem('silver.v2.' + key, value);
    return true;
  } catch {
    return false;
  }
}
