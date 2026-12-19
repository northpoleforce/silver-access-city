import type {
  BarrierEvent,
  GeoPoint,
  PoiCategory,
  SeniorPersona,
  WalkingRouteAudit,
  WalkingStepAudit,
} from './types.js';

/**
 * Haversine straight-line distance in meters between two GeoPoints.
 */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h = sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return Math.round(2 * R * Math.asin(Math.min(1, Math.sqrt(h))));
}

/**
 * Parse Amap polyline string ("lng,lat;lng,lat;...") into GeoPoint array.
 */
export function parsePolyline(polylineStr: string): GeoPoint[] {
  if (!polylineStr) return [];
  const points: GeoPoint[] = [];
  for (const pair of polylineStr.split(';')) {
    const [lngStr, latStr] = pair.split(',');
    const lng = Number(lngStr);
    const lat = Number(latStr);
    if (Number.isFinite(lng) && Number.isFinite(lat)) {
      points.push({ lng, lat });
    }
  }
  return points;
}

export interface RawAmapWalkingStep {
  instruction: string;
  road?: string | string[];
  distance: number | string;
  duration: number | string;
  action?: string | string[];
  assistant_action?: string | string[];
  polyline?: string;
}

function normalizeStr(val: string | string[] | undefined): string {
  if (!val) return '';
  if (Array.isArray(val)) return val.filter(Boolean).join(' ');
  return String(val);
}

/**
 * 核心创新算子 #1：适老步行阻力 NLP 解析引擎（Knee-Friendly Walking Friction Parser）
 * 从高德步行路径规划的每一个 step 中识别：
 * - 人行天桥（膝盖高负荷 + 轮椅潜在阻断）
 * - 地下通道（上下长梯 + 照明/湿滑风险）
 * - 阶梯/楼梯/坡道
 * - 穿行主干道/大型环岛/复杂立交路口
 */
export function parseWalkingStepBarriers(
  step: RawAmapWalkingStep,
  persona: SeniorPersona,
): WalkingStepAudit {
  const instruction = normalizeStr(step.instruction);
  const road = normalizeStr(step.road) || '街区步道';
  const action = normalizeStr(step.action);
  const assistantAction = normalizeStr(step.assistant_action);
  const distanceMeters = Math.max(0, Number(step.distance) || 0);
  const standardDurationSec = Math.max(0, Number(step.duration) || 0);
  const combinedText = `${instruction} ${action} ${assistantAction} ${road}`;
  const poly = parsePolyline(step.polyline || '');
  const midPoint = poly.length > 0 ? poly[Math.floor(poly.length / 2)] : undefined;

  const barriers: BarrierEvent[] = [];

  if (/天桥|过街桥|人行桥/.test(combinedText)) {
    barriers.push({
      type: 'overpass',
      label: '人行天桥',
      severity: persona.wheelchairBlockedByOverpass ? 'critical' : 'high',
      instruction,
      road,
      penaltyMinutes: persona.overpassPenaltyMinutes,
      kneeStressPoints: 26,
      location: midPoint,
    });
  }

  if (/地下通道|地道|下穿/.test(combinedText)) {
    barriers.push({
      type: 'underpass',
      label: '地下通道',
      severity: persona.wheelchairBlockedByOverpass ? 'critical' : 'high',
      instruction,
      road,
      penaltyMinutes: persona.underpassPenaltyMinutes,
      kneeStressPoints: 22,
      location: midPoint,
    });
  }

  if (/楼梯|台阶|阶梯|陡坡/.test(combinedText)) {
    barriers.push({
      type: 'stairs',
      label: '台阶/坡道',
      severity: persona.wheelchairBlockedByOverpass ? 'critical' : 'moderate',
      instruction,
      road,
      penaltyMinutes: persona.stairsPenaltyMinutes,
      kneeStressPoints: 18,
      location: midPoint,
    });
  }

  if (/穿过马路|过马路|斑马线|人行横道/.test(combinedText) || /大道|快速路|高架|环路|主干道/.test(road)) {
    const isArterial = /大道|快速路|高架|环路|主干道/.test(road);
    barriers.push({
      type: 'arterial_crossing',
      label: isArterial ? '主干道过街' : '过街路口',
      severity: isArterial ? 'moderate' : 'low',
      instruction,
      road,
      penaltyMinutes: isArterial ? 2.2 : 0.8,
      kneeStressPoints: isArterial ? 9 : 4,
      location: midPoint,
    });
  }

  if (/环岛|立交|调头/.test(combinedText)) {
    barriers.push({
      type: 'complex_intersection',
      label: '复杂立交/环岛',
      severity: 'moderate',
      instruction,
      road,
      penaltyMinutes: 1.8,
      kneeStressPoints: 10,
      location: midPoint,
    });
  }

  return {
    instruction,
    road,
    distanceMeters,
    standardDurationSec,
    action,
    assistantAction,
    barriers,
  };
}

/**
 * 综合构建单条目的地的适老步行审计结果。
 */
export function buildWalkingRouteAudit(params: {
  origin: GeoPoint;
  targetId: string;
  targetName: string;
  category: PoiCategory;
  targetLocation: GeoPoint;
  walkingDistanceMeters: number;
  standardDurationSec: number;
  rawSteps: RawAmapWalkingStep[];
  polyline?: GeoPoint[];
  persona: SeniorPersona;
}): WalkingRouteAudit {
  const straightDistanceMeters = Math.max(10, haversineMeters(params.origin, params.targetLocation));
  const walkingDistanceMeters = Math.max(straightDistanceMeters, Math.round(params.walkingDistanceMeters));
  const detourRatio = Number((walkingDistanceMeters / straightDistanceMeters).toFixed(2));
  const standardMinutes = Number((params.standardDurationSec / 60).toFixed(1));

  const steps = params.rawSteps.map((s) => parseWalkingStepBarriers(s, params.persona));
  const barriers = steps.flatMap((s) => s.barriers);

  // 高绕行系数自动识别为物理隔断（围墙/河道/封闭大院绕行）
  if (detourRatio >= 1.65 && walkingDistanceMeters >= 350) {
    barriers.push({
      type: 'detour_loop',
      label: `高绕行隔断(${detourRatio}x)`,
      severity: detourRatio >= 2.0 ? 'high' : 'moderate',
      instruction: `直线仅 ${straightDistanceMeters} 米，但受围墙/河道/封闭路口影响需实际步行 ${walkingDistanceMeters} 米`,
      road: '街区路网绕行',
      penaltyMinutes: Number(((detourRatio - 1.3) * 3.5).toFixed(1)),
      kneeStressPoints: detourRatio >= 2.0 ? 15 : 8,
    });
  }

  const overpassCount = barriers.filter((b) => b.type === 'overpass').length;
  const underpassCount = barriers.filter((b) => b.type === 'underpass').length;
  const crossingCount = barriers.filter((b) => b.type === 'arterial_crossing').length;

  // 老人纯步行耗时（按画像步速折算）
  const elderActualMinutes = Number((walkingDistanceMeters / (params.persona.walkingSpeedMps * 60)).toFixed(1));
  const barrierPenaltyMinutes = Number(
    barriers.reduce((acc, b) => acc + b.penaltyMinutes, 0).toFixed(1),
  );
  const elderEquivalentMinutes = Number((elderActualMinutes + barrierPenaltyMinutes).toFixed(1));

  // 膝盖友好度评分 (0-100)
  const totalStress = barriers.reduce((acc, b) => acc + b.kneeStressPoints, 0);
  const distanceStress = Math.max(0, (walkingDistanceMeters - 650) / 35);
  const kneeFriendlyScore = Math.max(
    12,
    Math.min(100, Math.round(100 - totalStress - distanceStress)),
  );

  const wheelchairAccessible =
    overpassCount === 0 &&
    underpassCount === 0 &&
    barriers.filter((b) => b.type === 'stairs').length === 0;

  // 传统直线距离按普通人 75m/min（15分钟 = 1125米，常见平台按 1000m 半径圈定 15 分钟生活圈）
  const isWithin15MinStraight = straightDistanceMeters <= 1000;
  const isWithin15MinElderReal = elderEquivalentMinutes <= params.persona.maxComfortMinutes;
  const straightLineMisjudged = isWithin15MinStraight && !isWithin15MinElderReal;

  let mergedPolyline = params.polyline && params.polyline.length > 1 ? params.polyline : [];
  if (mergedPolyline.length <= 1) {
    mergedPolyline = params.rawSteps.flatMap((s) => parsePolyline(s.polyline || ''));
  }
  if (mergedPolyline.length <= 1) {
    mergedPolyline = [params.origin, params.targetLocation];
  }

  return {
    targetId: params.targetId,
    targetName: params.targetName,
    category: params.category,
    targetLocation: params.targetLocation,
    straightDistanceMeters,
    walkingDistanceMeters,
    detourRatio,
    standardMinutes,
    elderActualMinutes,
    barrierPenaltyMinutes,
    elderEquivalentMinutes,
    overpassCount,
    underpassCount,
    crossingCount,
    kneeFriendlyScore,
    wheelchairAccessible,
    isWithin15MinStraight,
    isWithin15MinElderReal,
    straightLineMisjudged,
    barriers,
    polyline: mergedPolyline,
    steps,
  };
}
