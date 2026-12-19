import { assemble, demoForPreset } from '../../shared/src/assessment.js';
export { runStraightVsRealBenchmark } from '../../shared/src/assessment.js';
import { buildWalkingRouteAudit, haversineMeters } from '../../shared/src/barrierParser.js';
import { poiLabels, walkCategories } from '../../shared/src/scoring.js';
import { compareResults, gridFor, profile, reprofile } from '../../shared/src/analysis.js';
import { matchPresetByAddress } from '../../shared/src/presets.js';
import type {
  AmapApiCallLog,
  EmergencyHospitalRoute,
  EvaluationResult,
  LookupProgress,
  PlaceCandidate,
  PoiCategory,
  PoiSummaryItem,
  ScoreWeights,
  SeniorPersona,
  SeniorPersonaId,
  Source,
  WalkingRouteAudit,
} from '../../shared/src/types.js';
import { AmapWebClient, type Candidate } from './amapClient.js';
import { ServiceError } from './errors.js';

export interface EvaluateOptions {
  address: string;
  city?: string;
  personaId?: SeniorPersonaId;
  customWeights?: Partial<ScoreWeights>;
  speed?: number;
  source?: Source;
  placeId?: string;
  amapWebKey?: string;
  progress?: (v: LookupProgress) => void;
}

// Fixed-size, process-local store. Expiration also runs during idle periods.
class Ephemeral<T> {
  private readonly data = new Map<string, { expires: number; value: T; timer: NodeJS.Timeout }>();
  constructor(
    private readonly max: number,
    private readonly ttl: number,
  ) {}
  private remove(key: string) {
    const previous = this.data.get(key);
    if (previous) clearTimeout(previous.timer);
    this.data.delete(key);
  }
  set(key: string, value: T) {
    this.remove(key);
    if (this.data.size >= this.max) this.remove(this.data.keys().next().value!);
    const timer = setTimeout(() => this.remove(key), this.ttl).unref();
    this.data.set(key, { expires: Date.now() + this.ttl, value, timer });
  }
  get(key: string) {
    const item = this.data.get(key);
    if (!item || item.expires <= Date.now()) {
      this.remove(key);
      return;
    }
    return item.value;
  }
}

const candidates = new Ephemeral<{ place: Candidate; logs: AmapApiCallLog[] }>(1500, 15 * 60000);
const results = new Ephemeral<EvaluationResult>(170, 15 * 60000);
const liveByPlace = new Ephemeral<EvaluationResult>(80, 5 * 60000);
const inflight = new Map<string, Promise<EvaluationResult>>();
const loadingImages = new Map<string, Promise<Uint8Array>>();
const staticImages = new Ephemeral<Uint8Array>(20, 5 * 60000);

export async function searchPlaces(query: string, city?: string) {
  const client = new AmapWebClient();
  const list = await client.inputTips(query, city);
  return list.map((place): PlaceCandidate => {
    const placeId = crypto.randomUUID();
    candidates.set(placeId, { place, logs: client.audit.entries });
    return {
      placeId,
      name: place.name,
      district: place.city + place.district,
      address: place.address,
      kind: place.kind,
    };
  });
}
export function getResult(id: string) {
  const result = results.get(id);
  if (!result) throw new ServiceError('本次查询已过期，请重新查询地点。', 410, 'EXPIRED');
  return result;
}
export async function getStaticMap(id: string, index: number) {
  const item = getResult(id),
    route = item.walkingAudits[index];
  if (item.dataSourceMode !== 'live_amap' || !route)
    throw new ServiceError('当前路线没有高德底图。', 404);
  const key = id + '-' + index;
  const existing = staticImages.get(key);
  if (existing) return existing;
  if (!loadingImages.has(key)) {
    const client = new AmapWebClient();
    loadingImages.set(
      key,
      client
        .staticMap(item.location, route.targetLocation, route.polyline)
        .then((bytes) => {
          staticImages.set(key, bytes);
          return bytes;
        })
        .finally(() => loadingImages.delete(key)),
    );
  }
  return loadingImages.get(key)!;
}
function finish(inputs: Parameters<typeof assemble>[0]) {
  const r = assemble(inputs);
  results.set(r.requestId, r);
  return r;
}
function evaluateDemo(o: EvaluateOptions, persona: SeniorPersona) {
  const p = matchPresetByAddress(o.address, o.city);
  if (!p)
    throw new ServiceError(
      '此地点没有演示数据。请搜索真实地点、选择下方示例或手算一条路线。',
      422,
      'NO_DEMO',
    );
  const r = demoForPreset(p, persona, o.customWeights);
  results.set(r.requestId, r);
  return r;
}

const groups: [PoiCategory, string, string, number, RegExp][] = [
  [
    'fresh_market',
    '菜市场|农贸市场|生鲜|菜市',
    '',
    1500,
    /菜市|农贸|生鲜|蔬菜|果蔬|菜场|菜店|超市|蔬果/,
  ],
  ['pharmacy', '', '090601', 1500, /药房|药店|大药|医药|药铺|药品|药局/],
  [
    'community_clinic',
    '社区卫生服务|卫生服务站|社区医院|社康中心|社区健康服务',
    '',
    1500,
    /社区卫生|卫生服务|社区医院|卫生院|社康|社区健康服务/,
  ],
  [
    'elder_care',
    '老年食堂|养老服务|长者食堂|居家养老|日间照料',
    '',
    1500,
    /养老|老年|长者|助餐|日间照料|颐养/,
  ],
  ['park', '', '110101', 1500, /公园|绿地|游园|花园|广场|步道|绿道|风景|湿地/],
  ['hospital_er', '医院', '090101', 6000, /医院|医疗中心|医学中心|卫生院/],
  ['transit', '', '150500|150700', 800, /公交|地铁|车站/],
  ['noise_source', '立交桥|高速入口|火车站|高架桥', '', 400, /立交|高速|火车站|高架/],
];
async function evaluateLive(o: EvaluateOptions, persona: SeniorPersona, client: AmapWebClient) {
  const previous = o.placeId ? candidates.get(o.placeId) : undefined;
  if (o.placeId && (!previous || previous.place.name !== o.address))
    throw new ServiceError('所选地点已过期或已更改，请重新搜索。', 410, 'EXPIRED');
  const anchor = previous?.place ?? (await client.geocode(o.address, o.city));
  const missing: string[] = [];
  const status: LookupProgress = { facilities: 0, walks: 0, weather: false, hospitals: false };
  const update = () => o.progress?.({ ...status });
  update();
  const searches = groups.map(async ([category, keywords, types, radius, include]) => {
    try {
      const raw = await client.searchAround(
        anchor.location,
        keywords,
        types,
        radius,
        poiLabels[category],
      );
      const items: PoiSummaryItem[] = raw
        .filter(
          (p) =>
            include.test(p.name + (category === 'transit' ? p.type : '')) &&
            (category !== 'fresh_market' ||
              !/专卖|熟食|餐厅|饭店|酒楼|面馆|早餐|快餐|专营|干洗|服饰|生鲜配送|批发商行|茶饮|水产店|水果店|菜市场.{1,15}(店|铺|档)$/.test(
                p.name,
              )) &&
            (category !== 'elder_care' ||
              !/培训|老年大学|用品|协会|活动室|办公室|老年人协会|旅行社|文艺队|俱乐部/.test(p.name)) &&
            (category !== 'hospital_er' ||
              !/楼|中心[^院]*室|[0-9]号|分部|医技|检验|药房|配药|办公室|科[室部]?$/.test(p.name)) &&
            !/停车场|停车库|广告|出入口|停车位|便利店|公司|管理处|门诊|问诊|住院部|输液|治疗中心|体检|母婴室|内部专用|急诊|胸痛|病区|病房|整形|动物|宠物|口腔|美容|烟酒|仓库|售票处|[东南西北正]\d*门|洗手间/.test(
              p.name,
            ),
        )
        .map((p) => ({
          id: p.id,
          name: p.name,
          address: p.address,
          category,
          location: p.location,
          straightDistanceMeters: haversineMeters(anchor.location, p.location),
        }))
        .filter((p) => p.straightDistanceMeters <= radius && p.straightDistanceMeters >= 5)
        .sort((a, b) => a.straightDistanceMeters - b.straightDistanceMeters);
      return [...new Map(items.map((p) => [p.id, p])).values()];
    } catch {
      missing.push(category);
      return [];
    } finally {
      status.facilities++;
      update();
    }
  });
  const weatherJob = client
    .weather(anchor.adcode, anchor.city)
    .catch(() => {
      missing.push('weather');
      return null;
    })
    .finally(() => {
      status.weather = true;
      update();
    });
  const walks = walkCategories.map(async (category, i) => {
    const targets = (await searches[i]).slice(0, 2);
    let best: WalkingRouteAudit | undefined;
    for (const target of targets) {
      try {
        const path = await client.walkingRoute(anchor.location, target.location);
        const audit = buildWalkingRouteAudit({
          origin: anchor.location,
          targetId: target.id,
          targetName: target.name,
          category,
          targetLocation: target.location,
          walkingDistanceMeters: path.distanceMeters,
          standardDurationSec: path.durationSec,
          rawSteps: path.steps,
          persona,
        });
        if (
          !best ||
          (audit.accessStatus !== best.accessStatus
            ? audit.accessStatus === 'unknown'
            : audit.walkingDistanceMeters < best.walkingDistanceMeters)
        )
          best = audit;
        if (best.accessStatus === 'unknown' && best.detourRatio < 1.65) break;
      } catch (error) {
        if (error instanceof ServiceError && error.status === 429) break;
      }
    }
    if (!best && !missing.includes(category)) missing.push(category);
    status.walks++;
    update();
    return best;
  });
  const hospitals = async () => {
    const nearby = await searches[5];
    const routes = await Promise.all(
      nearby.slice(0, 3).map(async (h): Promise<EmergencyHospitalRoute | undefined> => {
        try {
          const route = await client.drivingRoute(anchor.location, h.location);
          const minutes = Number((route.durationSec / 60).toFixed(1));
          return {
            hospitalId: h.id,
            name: h.name,
            address: h.address,
            level: '未核实',
            location: h.location,
            straightDistanceMeters: h.straightDistanceMeters,
            drivingDistanceMeters: route.distanceMeters,
            drivingMinutes: minutes,
            alternativeRouteCount: route.alternativeRouteCount,
            polyline: [],
          };
        } catch {
          return;
        }
      }),
    );
    const valid = routes.filter((v): v is EmergencyHospitalRoute => !!v);
    if (!valid.length && !missing.includes('hospital_er')) missing.push('hospital_er');
    status.hospitals = true;
    update();
    return valid;
  };
  const [poiLists, weather, allWalks, emergencyRoutes] = await Promise.all([
    Promise.all(searches),
    weatherJob,
    Promise.all(walks),
    hospitals(),
  ]);
  const walkingAudits = allWalks.filter((v): v is WalkingRouteAudit => !!v);
  if (!walkingAudits.length) {
    if (client.audit.entries.some((e) => e.status === 'error'))
      throw new ServiceError(
        '查询受限或服务暂时不可用，没有足够的步行数据。请稍后重试或手算路线。',
        503,
        'UNAVAILABLE',
      );
    throw new ServiceError(
      '附近没有找到可计算的步行路线，请另选附近出入口或试用手算。',
      422,
      'NO_ROUTES',
    );
  }
  return finish({
    anchor,
    persona,
    walkingAudits,
    emergencyRoutes,
    weather,
    missing,
    pois: poiLists.flat(),
    evidence: [...(previous?.logs ?? []), ...client.audit.entries],
    source: 'live',
    placeId: o.placeId,
    customWeights: o.customWeights,
  });
}

export async function evaluateLocation(o: EvaluateOptions): Promise<EvaluationResult> {
  const persona = profile(o.personaId ?? 'slow_cane', o.speed);
  const client = new AmapWebClient(o.amapWebKey);
  if (o.source === 'demo' || (!o.source && !client.isConfigured)) return evaluateDemo(o, persona);
  if (!client.isConfigured)
    throw new ServiceError('本服务尚未配置高德实时查询，请从示例或手算开始。', 503, 'NOT_CONFIGURED');
  if (!o.placeId) return evaluateLive(o, persona, client);
  const id = o.placeId;
  if (candidates.get(id)?.place.name !== o.address)
    throw new ServiceError('请重新搜索并确认具体地点。', 410, 'EXPIRED');
  const cached = liveByPlace.get(id);
  if (cached && results.get(cached.requestId))
    return reprofile(cached, persona.id, o.customWeights, o.speed);
  if (!inflight.has(id)) {
    inflight.set(
      id,
      evaluateLive(o, persona, client)
        .then((r) => {
          if (r.coverage === 'full' && !r.missing.length) liveByPlace.set(id, r);
          return r;
        })
        .finally(() => inflight.delete(id)),
    );
  }
  return reprofile((await inflight.get(id))!, persona.id, o.customWeights, o.speed);
}

export async function compareLocations(
  o: Omit<EvaluateOptions, 'address' | 'placeId'> & {
    leftAddress: string;
    rightAddress: string;
    leftCity?: string;
    rightCity?: string;
    leftPlaceId?: string;
    rightPlaceId?: string;
  },
) {
  const [a, b] = await Promise.all([
    evaluateLocation({ ...o, address: o.leftAddress, placeId: o.leftPlaceId, city: o.leftCity }),
    evaluateLocation({ ...o, address: o.rightAddress, placeId: o.rightPlaceId, city: o.rightCity }),
  ]);
  return compareResults(a, b);
}
export async function analyzeBlindSpots(
  o: Omit<EvaluateOptions, 'address'> & { districtAddress: string; gridSize?: 3 | 4 },
) {
  return gridFor(await evaluateLocation({ ...o, address: o.districtAddress }), o.gridSize ?? 3);
}
