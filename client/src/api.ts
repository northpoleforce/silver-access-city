import { demoForPreset, runStraightVsRealBenchmark } from '../../shared/src/assessment';
import { runCareAgent } from '../../shared/src/careAgent';
import { CITY_PRESETS } from '../../shared/src/presets';
import type {
  AgentChatResponse,
  EvaluationResult,
  LookupFrame,
  LookupProgress,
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
type OnProgress = (p: LookupProgress) => void;
async function readLookup(response: Response, progress: OnProgress) {
  const reader = response.body?.getReader(),
    decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const part = reader ? await reader.read() : null;
    if (part?.value) buffer += decoder.decode(part.value, { stream: true });
    if (!reader) buffer = await response.text();
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      const frame = JSON.parse(line) as LookupFrame;
      if (frame.type === 'progress') progress(frame.progress);
      else if (frame.type === 'done') return frame.result;
      else throw new Error(frame.error);
    }
    if (!part || part.done) throw new Error('连接已中断，请重试。');
  }
}
async function request<T>(
  url: string,
  body?: object,
  signal?: AbortSignal,
  progress?: OnProgress,
): Promise<T> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) cancel();
  signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 35000);
  try {
    const response = await fetch('./api/' + url, {
      method: body ? 'POST' : 'GET',
      body: body ? JSON.stringify(body) : undefined,
      headers: body
        ? {
            'Content-Type': 'application/json',
            Accept: progress ? 'application/x-ndjson' : 'application/json',
          }
        : {},
      cache: 'no-store',
      signal: controller.signal,
    });
    if (progress && response.headers.get('content-type')?.includes('application/x-ndjson'))
      return (await readLookup(response, progress)) as T;
    if (!response.headers.get('content-type')?.includes('application/json'))
      throw new Error('服务暂时不可用，请稍后重试。');
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '查询未完成，请检查地点。');
    return data;
  } catch (error) {
    if (controller.signal.aborted)
      throw new Error('这次查询已取消或用时过长，请稍后重试。', { cause: error });
    if (error instanceof TypeError || error instanceof SyntaxError)
      throw new Error('连接未完成，请检查网络后重试。', { cause: error });
    throw error;
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener('abort', cancel);
  }
}
// Reuse only this tab's recent public searches. No persistent query history.
const searches = new Map<string, { expires: number; places: PlaceCandidate[] }>();
async function search(query: string, city: string, signal?: AbortSignal) {
  const key = JSON.stringify([city, query]);
  for (const [k, entry] of searches) if (entry.expires <= Date.now()) searches.delete(k);
  const recent = searches.get(key);
  if (recent) return { places: recent.places };
  const data = await request<{ places: PlaceCandidate[] }>('places', { query, city }, signal);
  if (data.places.length) {
    if (searches.size >= 5) searches.delete(searches.keys().next().value!);
    searches.set(key, { ...data, expires: Date.now() + 120000 });
  }
  return data;
}
export const api = {
  meta: (signal?: AbortSignal) => request<Meta>('meta', undefined, signal),
  demo: (id: string) => localDemo(id),
  search,
  live: async (p: PlaceCandidate, signal?: AbortSignal, progress?: OnProgress) => {
    try {
      return await request<EvaluationResult>(
        'evaluate',
        { source: 'live', address: p.name, placeId: p.placeId },
        signal,
        progress,
      );
    } catch (error) {
      searches.clear();
      throw error;
    }
  },
  benchmark: (id: SeniorPersonaId) => runStraightVsRealBenchmark(id),
  chat: (
    message: string,
    r: EvaluationResult,
    other: EvaluationResult | undefined,
    weights: ScoreWeights,
    last?: AgentChatResponse,
  ) =>
    runCareAgent({
      message,
      previous:
        last?.routeTarget && last.context
          ? { routeTarget: last.routeTarget, context: last.context }
          : undefined,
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
export const storagePrefix = 'silver.v2.';
export function readLocal(key: string) {
  try {
    return localStorage.getItem(storagePrefix + key);
  } catch {
    return null;
  }
}
export function storeLocal(key: string, value: string) {
  try {
    if (value === '') localStorage.removeItem(storagePrefix + key);
    else localStorage.setItem(storagePrefix + key, value);
    return true;
  } catch {
    return false;
  }
}
