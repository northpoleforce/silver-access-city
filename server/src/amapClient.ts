import type { Anchor } from '../../shared/src/assessment.js';
import type { GeoPoint, PlaceCandidate } from '../../shared/src/types.js';
import type { RawAmapWalkingStep } from '../../shared/src/barrierParser.js';
import type { RawWeatherInput } from '../../shared/src/weatherGuard.js';
import { AuditLogger } from './auditLogger.js';
import { locationWarning } from '../../shared/src/safety.js';
import { ServiceError, amapError } from './errors.js';

function checkPublicAddress(query: string, city: string) {
  const warning = locationWarning(query) ?? locationWarning(city);
  if (warning) throw new ServiceError(warning);
  if (query.trim().length < 2 || query.length > 100 || city.length > 30)
    throw new ServiceError('请输入具体的公共地点和可选城市。');
}
const BASE = 'https://restapi.amap.com';
const str = (x: unknown) =>
  Array.isArray(x)
    ? x.filter((v) => typeof v === 'string').join(' ')
    : typeof x === 'string'
      ? x.trim()
      : '';
function num(value: unknown): number {
  return (typeof value === 'string' && value.trim()) || typeof value === 'number' ? Number(value) : NaN;
}
function coordinates(value: unknown): GeoPoint | undefined {
  const parts = str(value).split(',');
  const [lng, lat] = parts.map(num);
  if (
    parts.length !== 2 ||
    !Number.isFinite(lng) ||
    !Number.isFinite(lat) ||
    Math.abs(lng) > 180 ||
    Math.abs(lat) > 90 ||
    !lng ||
    !lat
  )
    return;
  return { lng, lat };
}
export const position = (p: GeoPoint) => `${p.lng.toFixed(6)},${p.lat.toFixed(6)}`;
export interface Candidate extends Anchor {
  kind: PlaceCandidate['kind'];
  address: string;
}
export interface AmapPoiRaw {
  id: string;
  name: string;
  address: string;
  type: string;
  location: GeoPoint;
}
type Row = Record<string, unknown>;
type MapResponse = {
  info?: string;
  infocode?: string;
  status?: string;
  tips?: Row[];
  geocodes?: Row[];
  pois?: Row[];
  lives?: Row[];
  forecasts?: (Row & { casts?: Row[] })[];
  route?: { paths?: (Row & { steps?: RawAmapWalkingStep[]; cost?: Row })[] };
};
const nextSlot = new Map<string, number>();
let budgetDate = '',
  calls = 0;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function admit(endpoint: string) {
  if (process.env.NODE_ENV === 'test') return;
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  if (today !== budgetDate) {
    calls = 0;
    budgetDate = today;
  }
  const cap = Number(process.env.AMAP_DAILY_LIMIT || 1500);
  const now = Date.now();
  const slot = Math.max(nextSlot.get(endpoint) ?? 0, nextSlot.get('all') ?? 0, now);
  if (!Number.isFinite(cap) || calls >= cap || slot - now > 13000) throw amapError('10003');
  calls++;
  nextSlot.set(endpoint, slot + 400);
  nextSlot.set('all', slot + 315);
  if (slot > now) await wait(slot - now);
}
export class AmapWebClient {
  readonly audit = new AuditLogger();
  constructor(private readonly apiKey = (process.env.AMAP_WEB_KEY || '').trim()) {}
  get isConfigured() {
    return this.apiKey.length >= 16;
  }
  private async request(
    endpoint: string,
    tool: string,
    params: Record<string, string | number>,
    image = false,
    retry = true,
  ): Promise<{ json: MapResponse; bytes?: Uint8Array }> {
    if (!this.isConfigured) throw amapError('10001');
    const url = new URL(BASE + endpoint);
    url.searchParams.set('key', this.apiKey);
    for (const [key, value] of Object.entries(params))
      if (value !== '') url.searchParams.set(key, String(value));
    await admit(endpoint);
    const start = Date.now();
    let summary = '请求失败';
    try {
      const res = await fetch(url, {
        signal: AbortSignal.timeout(image ? 14500 : 7200),
        redirect: 'error',
      });
      if (!res.ok) {
        summary = `HTTP ${res.status}`;
        throw amapError(res.status === 429 ? '10003' : undefined);
      }
      if (image && res.headers.get('content-type')?.startsWith('image/png')) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (!bytes.length || bytes.length > 4_000_000) throw amapError();
        this.audit.record(endpoint, tool, params, start, 'ok', 1, '静态地图');
        return { json: {}, bytes };
      }
      const json = (await res.json()) as MapResponse;
      if (json.status !== '1') {
        const code = String(json.infocode ?? '');
        summary = /^\d{5}$/.test(code) ? `高德返回 ${code}` : '接口未成功';
        throw amapError(code);
      }
      const rows =
        json.tips ??
        json.geocodes ??
        json.pois ??
        json.lives ??
        json.forecasts ??
        json.route?.paths ??
        [];
      const count = Array.isArray(rows) ? rows.length : 0;
      this.audit.record(endpoint, tool, params, start, 'ok', count, `返回 ${count} 项`);
      return { json };
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'TimeoutError';
      const transport = error instanceof TypeError && summary === '请求失败';
      if (timedOut) summary = '请求超时';
      else if (transport) summary = '连接中断';
      else if (error instanceof SyntaxError) summary = '上游返回格式异常';
      this.audit.record(endpoint, tool, params, start, 'error', 0, summary);
      if (
        retry &&
        (timedOut || transport || /10021|10019|10020|10004|10044|HTTP 50[234]/.test(summary))
      ) {
        await wait(650);
        return this.request(endpoint, tool, params, image, false);
      }
      throw error instanceof ServiceError ? error : amapError();
    }
  }
  async geocode(address: string, city = ''): Promise<Anchor> {
    checkPublicAddress(address, city);
    const { json } = await this.request('/v3/geocode/geo', '地址解析', { address, city });
    const first = json.geocodes?.[0];
    const location = coordinates(first?.location);
    const actual = str(first?.city) || str(first?.province);
    if (
      !first ||
      !location ||
      !actual ||
      !/^\d{6}$/.test(str(first.adcode)) ||
      json.geocodes?.length !== 1 ||
      /国家|省份|城市|区县|乡镇|街道|道路|公交地铁站点|未知/.test(str(first.level)) ||
      (city && actual.replace(/市$/, '') !== city.replace(/市$/, ''))
    )
      throw new ServiceError(
        '地址不够精确或存在同名地点。请在网页选择具体小区或出入口。',
        422,
        'AMBIGUOUS',
      );
    return {
      name: address,
      formattedAddress: str(first.formatted_address) || address,
      city: actual,
      district: str(first.district),
      adcode: str(first.adcode),
      location,
    };
  }
  async inputTips(keywords: string, city = ''): Promise<Candidate[]> {
    checkPublicAddress(keywords, city);
    const { json } = await this.request('/v3/assistant/inputtips', '地点候选', {
      keywords,
      city,
      citylimit: city ? 'true' : 'false',
    });
    const priority = (item: Candidate) => {
      const exact = keywords.endsWith(item.name) || item.name === keywords;
      return (
        (exact ? 100 : 0) +
        (item.kind === '住宅' ? 10 : item.kind === '出入口' ? 7 : item.kind === '交通站点' ? -5 : 0)
      );
    };
    return (json.tips ?? [])
      .flatMap((t) => {
        const location = coordinates(t.location),
          name = str(t.name),
          adcode = str(t.adcode);
        if (!location || !name || !/^\d{6}$/.test(adcode)) return [];
        const region = str(t.district),
          address = str(t.address).replace(/_?x000[dD]_?/g, ' '),
          type = str(t.typecode);
        if (
          locationWarning(name) ||
          locationWarning(address) ||
          name.length > 100 ||
          (/^[^区]+(?:街道|乡|镇)$/.test(name) && !address)
        )
          return [];
        const match = region.match(/^(?:.*?(?:省|自治区))?([^省市]+?市)(.*)$/);
        const kind = type.startsWith('1203')
          ? '住宅'
          : type.startsWith('99')
            ? '出入口'
            : type.startsWith('15')
              ? '交通站点'
              : type.startsWith('09')
                ? '医疗'
                : '地点';
        return [
          {
            name,
            address,
            city: match?.[1] || city || region,
            district: match?.[2] || '',
            formattedAddress: region + address,
            location,
            adcode,
            kind,
          },
        ];
      })
      .sort((a, b) => priority(b) - priority(a))
      .slice(0, 8);
  }
  async searchAround(
    center: GeoPoint,
    keywords: string,
    types: string,
    radius: number,
    category: string,
  ): Promise<AmapPoiRaw[]> {
    const { json } = await this.request('/v3/place/around', category, {
      location: position(center),
      keywords,
      types,
      radius,
      offset: 12,
      sortrule: 'distance',
      extensions: 'base',
    });
    return (json.pois ?? []).flatMap((p) => {
      const location = coordinates(p.location),
        name = str(p.name);
      return !location || !name
        ? []
        : [
            {
              id: str(p.id) || position(location),
              name,
              address: str(p.address),
              location,
              type: str(p.type),
            },
          ];
    });
  }
  async walkingRoute(origin: GeoPoint, destination: GeoPoint) {
    const { json } = await this.request('/v3/direction/walking', '步行规划', {
      origin: position(origin),
      destination: position(destination),
    });
    const path = json.route?.paths?.[0];
    const distanceMeters = num(path?.distance),
      durationSec = num(path?.duration);
    if (
      !path ||
      !(distanceMeters > 0 && distanceMeters < 100000 && durationSec > 0 && durationSec < 86400)
    )
      throw new ServiceError('未取得完整步行路线。');
    return { distanceMeters, durationSec, steps: Array.isArray(path.steps) ? path.steps : [] };
  }
  async drivingRoute(origin: GeoPoint, destination: GeoPoint) {
    const { json } = await this.request('/v5/direction/driving', '驾车规划', {
      origin: position(origin),
      destination: position(destination),
      strategy: 32,
      show_fields: 'cost',
    });
    const paths = json.route?.paths ?? [],
      first = paths[0];
    const distanceMeters = num(first?.distance),
      durationSec = num(first?.cost?.duration);
    if (!(durationSec > 0 && durationSec < 86400 && distanceMeters > 0 && distanceMeters < 500000))
      throw new ServiceError('未取得完整驾车时间。');
    return {
      distanceMeters,
      durationSec,
      alternativeRouteCount: paths.length,
      trafficLights: num(first.cost?.traffic_lights),
    };
  }
  async weather(adcode: string, city: string): Promise<RawWeatherInput> {
    const endpoint = '/v3/weather/weatherInfo';
    const [liveResult, castResult] = await Promise.allSettled([
      this.request(endpoint, '天气实况', { city: adcode, extensions: 'base' }),
      this.request(endpoint, '天气预报', { city: adcode, extensions: 'all' }),
    ]);
    const live = liveResult.status === 'fulfilled' ? liveResult.value.json.lives?.[0] : undefined;
    const casts =
      castResult.status === 'fulfilled' ? (castResult.value.json.forecasts?.[0]?.casts ?? []) : [];
    if (
      !live ||
      !str(live.weather) ||
      !str(live.reporttime) ||
      !Number.isFinite(num(live.temperature)) ||
      !Number.isFinite(num(live.humidity)) ||
      !str(live.windpower)
    )
      throw new ServiceError('当前天气信息不完整。');
    return {
      city: str(live.city) || city,
      adcode,
      reportTime: str(live.reporttime),
      liveWeather: str(live.weather),
      liveTemp: num(live.temperature),
      humidity: num(live.humidity),
      windDirection: str(live.winddirection),
      windPower: str(live.windpower),
      forecasts: casts
        .filter(
          (c) => str(c.date) && Number.isFinite(num(c.daytemp)) && Number.isFinite(num(c.nighttemp)),
        )
        .map((c) => ({
          date: str(c.date),
          week: str(c.week),
          dayWeather: str(c.dayweather),
          nightWeather: str(c.nightweather),
          dayTemp: num(c.daytemp),
          nightTemp: num(c.nighttemp),
          dayWindPower: str(c.daypower),
        })),
    };
  }
  async staticMap(origin: GeoPoint, target: GeoPoint, points: GeoPoint[]) {
    // Draw only the selected provider path. The vendor fits all markers and retains its attribution.
    const markers = `mid,0x126752,A:${position(origin)}|mid,0xAE491D,B:${position(target)}`;
    const params: Record<string, string | number> = { size: '650*440', scale: 1, markers };
    if (points.length > 1) {
      const sparse = points.filter(
        (_, i) => i % Math.ceil(points.length / 125) === 0 || i === points.length - 1,
      );
      params.paths = '6,0x08795B,1,,:' + sparse.map(position).join(';');
    }
    const { bytes } = await this.request('/v3/staticmap', '高德静态地图', params, true);
    if (!bytes) throw amapError();
    return bytes;
  }
}
