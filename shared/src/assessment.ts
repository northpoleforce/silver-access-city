import { buildWalkingRouteAudit } from './barrierParser.js';
import { buildIsochroneRings, buildOfflineChecklist, computeCompositeScore } from './scoring.js';
import { profile } from './analysis.js';
import { buildWeatherCareAdvisory, type RawWeatherInput } from './weatherGuard.js';
import { CITY_PRESETS, type CityPresetDataset } from './presets.js';
import type {
  AmapApiCallLog,
  BenchmarkCase,
  BenchmarkSummary,
  EmergencyHospitalRoute,
  EvaluationResult,
  PoiSummaryItem,
  ScoreWeights,
  SeniorPersona,
  SeniorPersonaId,
  Source,
  WalkingRouteAudit,
  GeoPoint,
} from './types.js';

export interface Anchor {
  name: string;
  formattedAddress: string;
  city: string;
  district: string;
  adcode: string;
  location: GeoPoint;
}
type Inputs = {
  anchor: Anchor;
  persona: SeniorPersona;
  pois: PoiSummaryItem[];
  walkingAudits: WalkingRouteAudit[];
  emergencyRoutes: EmergencyHospitalRoute[];
  weather: RawWeatherInput | null;
  evidence: AmapApiCallLog[];
  missing: string[];
  source: Source;
  placeId?: string;
  customWeights?: Partial<ScoreWeights>;
};
export function assemble(inputs: Inputs): EvaluationResult {
  const {
    anchor,
    persona,
    pois,
    walkingAudits,
    emergencyRoutes,
    weather,
    evidence,
    missing,
    source,
    customWeights,
  } = inputs;
  const ordered = [...emergencyRoutes].sort((a, b) => a.drivingMinutes - b.drivingMinutes);
  const result: EvaluationResult = {
    requestId: crypto.randomUUID?.() ?? 'local-' + crypto.getRandomValues(new Uint32Array(4)).join('-'),
    evaluatedAt: new Date().toISOString(),
    dataSourceMode: source === 'demo' ? 'demo' : 'live_amap',
    queryAddress: anchor.name,
    formattedAddress: anchor.formattedAddress,
    city: anchor.city,
    district: anchor.district,
    adcode: anchor.adcode,
    location: anchor.location,
    sourcePlaceId: inputs.placeId,
    persona,
    walkingAudits,
    emergencyRoutes: ordered,
    pois,
    missing,
    evidence,
    amapCallIds: evidence.map((e) => e.id),
    ...computeCompositeScore({ persona, walkingAudits, emergencyRoutes, pois, customWeights, missing }),
    isochrones: buildIsochroneRings(anchor.location, persona),
    weatherCare: weather
      ? buildWeatherCareAdvisory(weather, persona, walkingAudits, source === 'demo')
      : null,
    offlineChecklist: buildOfflineChecklist(walkingAudits, ordered, persona),
    limitations: [
      source === 'demo'
        ? '路线、设施和天气是固定演示数据，不能用于导航或判断现实服务。'
        : '依据本次地图检索，每类最多查两个步行候选，不能覆盖全部入口或设施。',
      '步速与障碍加时是可调整的估算假设。电梯、坡度、营业时间和路面状况需现场核实。',
      '医院仅给出普通驾车参考。急诊服务和救护车到达时间未知。在中国大陆遇急症请立即拨打 120。',
    ],
  };
  return result;
}
export function demoForPreset(
  p: CityPresetDataset,
  persona: SeniorPersona = profile('slow_cane'),
  customWeights?: Partial<ScoreWeights>,
) {
  const walkingAudits = p.walkingRoutes.map((r) =>
    buildWalkingRouteAudit({ ...r, origin: p.location, rawSteps: r.steps, persona }),
  );
  return assemble({
    anchor: { ...p, name: p.queryAddress },
    persona,
    pois: p.pois,
    walkingAudits,
    emergencyRoutes: p.emergencyRoutes,
    weather: p.weather,
    missing: [],
    source: 'demo',
    evidence: [],
    customWeights,
  });
}

export function runStraightVsRealBenchmark(personaId: SeniorPersonaId = 'slow_cane'): BenchmarkSummary {
  const persona = profile(personaId);
  const cases: BenchmarkCase[] = CITY_PRESETS.flatMap((p) =>
    p.walkingRoutes.map((r) => {
      const a = buildWalkingRouteAudit({ ...r, rawSteps: r.steps, origin: p.location, persona });
      const straight = a.straightDistanceMeters / (persona.walkingSpeedMps * 60);
      return {
        caseId: p.id + ':' + r.targetId,
        city: p.city,
        neighborhood: p.queryAddress,
        poiName: r.targetName,
        category: r.category,
        straightDistanceMeters: a.straightDistanceMeters,
        walkingDistanceMeters: r.walkingDistanceMeters,
        detourRatio: a.detourRatio,
        overpassCount: a.overpassCount,
        underpassCount: a.underpassCount,
        straightMinutesAssumed: Number(straight.toFixed(1)),
        sameSpeedPass: straight <= 15,
        routeOnlyMinutes: a.elderActualMinutes,
        frictionMinutes: a.barrierPenaltyMinutes,
        elderEquivalentMinutes: a.elderEquivalentMinutes,
        straightPass15Min: a.isWithin15MinStraight,
        elderRealPass15Min: a.isWithin15MinElderReal,
        misjudged: a.straightLineMisjudged,
        errorMinutes: Number((a.elderEquivalentMinutes - straight).toFixed(1)),
      };
    }),
  );
  const n = cases.length;
  const count = (test: (c: BenchmarkCase) => boolean) => cases.filter(test).length;
  const straightPassCount = count((c) => c.straightPass15Min),
    misjudgedCount = count((c) => c.misjudged);
  return {
    generatedAt: new Date().toISOString(),
    personaId,
    totalRoutesEvaluated: n,
    citiesCovered: [...new Set(cases.map((c) => c.city))],
    straightPassCount,
    misjudgedCount,
    elderRealPassCount: count((c) => c.elderRealPass15Min),
    sameSpeedPassCount: count((c) => c.sameSpeedPass),
    sameSpeedGapCount: count((c) => c.sameSpeedPass && !c.elderRealPass15Min),
    routeOnlyPassCount: count((c) => c.walkingDistanceMeters <= persona.walkingSpeedMps * 900),
    disagreementPct: Number(((100 * misjudgedCount) / Math.max(1, straightPassCount)).toFixed(1)),
    avgDetourRatio: Number((cases.reduce((s, c) => s + c.detourRatio, 0) / n).toFixed(2)),
    avgErrorMinutes: Number((cases.reduce((s, c) => s + c.errorMinutes, 0) / n).toFixed(1)),
    maxErrorMinutes: Math.max(...cases.map((c) => c.errorMinutes)),
    overpassInvolvedPct: Number(
      ((100 * count((c) => c.overpassCount + c.underpassCount > 0)) / n).toFixed(1),
    ),
    cases,
  };
}
