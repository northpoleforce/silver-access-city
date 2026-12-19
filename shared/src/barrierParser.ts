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
  if (!polylineStr || typeof polylineStr !== 'string') return [];
  const points: GeoPoint[] = [];
  for (const pair of polylineStr.split(';')) {
    const [lngStr, latStr] = pair.split(',');
    const lng = Number(lngStr);
    const lat = Number(latStr);
    if (lngStr?.trim() && latStr?.trim() && Math.abs(lng) <= 180 && Math.abs(lat) <= 90) {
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
 * 基于步行指令的障碍提示规则，无法确认实际通行条件。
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
  const combinedText = `${instruction} ${action} ${assistantAction}`
    .replace(
      /(?:无需|不用|避开|绕开|不走|没有|没|无)(?:经过|通过|走)?(?:人行天桥|天桥|地下通道|台阶|楼梯|阶梯|陡坡)/g,
      '',
    )
    .replace(/天桥(?:路|街|区|站|东里|南里)/g, '');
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

  // Stairs of the bridge or tunnel itself are already included in its surcharge.
  const stairText = combinedText.replace(
    /(?:天桥|过街桥|地下通道|地道)(?:上|下)?(?:自带|附带|有|的)?(?:[一二两三\d]+[段处]?)?(?:楼梯|台阶|阶梯)/g,
    '',
  );
  if (/楼梯|台阶|阶梯|陡坡/.test(stairText)) {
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

  if (
    !barriers.some((b) => b.type === 'overpass' || b.type === 'underpass') &&
    /穿过马路|过马路|斑马线|人行横道|过街路口|横穿|穿过.{0,8}(?:大道|主干道)/.test(combinedText)
  ) {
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
  const straightDistanceMeters = haversineMeters(params.origin, params.targetLocation);
  const walkingDistanceMeters = Math.round(params.walkingDistanceMeters);
  const detourRatio =
    straightDistanceMeters >= 10
      ? Number((walkingDistanceMeters / straightDistanceMeters).toFixed(2))
      : 1;
  const standardMinutes = Number((params.standardDurationSec / 60).toFixed(1));

  const steps = params.rawSteps.map((s) => parseWalkingStepBarriers(s, params.persona));
  // Merge consecutive mentions within the same crossing.
  const barriers = steps.flatMap((s, i) =>
    s.barriers.filter(
      (b) =>
        !['overpass', 'underpass', 'stairs'].includes(b.type) ||
        !steps[i - 1]?.barriers.some((previous) => previous.type === b.type),
    ),
  );

  // 距离已反映绕行，避免重复加时；不能由比例推断绕行原因。
  if (detourRatio >= 1.65 && walkingDistanceMeters >= 350) {
    barriers.push({
      type: 'detour_loop',
      label: `绕行较多(${detourRatio}x)`,
      severity: detourRatio >= 2.0 ? 'high' : 'moderate',
      instruction: `直线仅 ${straightDistanceMeters} 米，路线约 ${walkingDistanceMeters} 米`,
      road: '街区路网绕行',
      penaltyMinutes: 0,
      kneeStressPoints: detourRatio >= 2.0 ? 15 : 8,
    });
  }

  const overpassCount = barriers.filter((b) => b.type === 'overpass').length;
  const underpassCount = barriers.filter((b) => b.type === 'underpass').length;
  const crossingCount = barriers.filter((b) => b.type === 'arterial_crossing').length;

  // 老人纯步行耗时（按画像步速折算）
  const elderActualMinutes = Number(
    (walkingDistanceMeters / (params.persona.walkingSpeedMps * 60)).toFixed(1),
  );
  const barrierPenaltyMinutes = Number(
    barriers.reduce((acc, b) => acc + b.penaltyMinutes, 0).toFixed(1),
  );
  const minutes = walkingDistanceMeters / (params.persona.walkingSpeedMps * 60) + barrierPenaltyMinutes;
  const elderEquivalentMinutes = displayMinutes(minutes);

  // 膝盖友好度评分 (0-100)
  const totalStress = barriers.reduce((acc, b) => acc + b.kneeStressPoints, 0);
  const distanceStress = walkingDistanceMeters / 65;
  const kneeFriendlyScore = Math.max(12, Math.min(100, Math.round(100 - totalStress - distanceStress)));

  const noStepCue =
    overpassCount === 0 &&
    underpassCount === 0 &&
    barriers.filter((b) => b.type === 'stairs').length === 0;

  // Fixed 1 km comparator. A step warning overrides the time threshold for wheelchair use.
  const isWithin15MinStraight = straightDistanceMeters <= 1000;
  const isWithin15MinElderReal =
    minutes <= params.persona.maxComfortMinutes &&
    (noStepCue || !params.persona.wheelchairBlockedByOverpass);
  const straightLineMisjudged = isWithin15MinStraight && !isWithin15MinElderReal;

  let mergedPolyline = params.polyline && params.polyline.length > 1 ? params.polyline : [];
  if (mergedPolyline.length <= 1) {
    mergedPolyline = params.rawSteps.flatMap((s) => parsePolyline(s.polyline || ''));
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
    accessStatus: noStepCue ? 'unknown' : 'verify_lift',
    hasGeometry: mergedPolyline.length > 1,
    isWithin15MinStraight,
    isWithin15MinElderReal,
    straightLineMisjudged,
    barriers,
    polyline: mergedPolyline,
    steps,
  };
}

// Preserve which side of the threshold a time is on even after display rounding.
export function displayMinutes(minutes: number): number {
  return minutes > 15 && minutes < 15.1 ? 15.1 : Number(minutes.toFixed(1));
}
export type RouteInputs = {
  meters: number;
  bridges: number;
  tunnels: number;
  stairs: number;
  crossings: number;
  rest: number;
};
export function estimateTrip(input: RouteInputs, persona: SeniorPersona) {
  const { meters, bridges, tunnels, stairs, crossings, rest } = input;
  if (
    !Number.isInteger(meters) ||
    meters < 1 ||
    meters > 20000 ||
    ![bridges, tunnels, stairs, crossings].every((n) => Number.isInteger(n) && n >= 0 && n <= 20) ||
    !Number.isFinite(rest) ||
    rest < 0 ||
    rest > 90 ||
    persona.walkingSpeedMps < 0.2 ||
    persona.walkingSpeedMps > 2
  )
    throw new Error('请输入 1 到 20000 米的路线、0 到 20 处障碍和最多 90 分钟的休息时间。');
  const walk = meters / (60 * persona.walkingSpeedMps);
  const extra =
    bridges * persona.overpassPenaltyMinutes +
    tunnels * persona.underpassPenaltyMinutes +
    stairs * persona.stairsPenaltyMinutes +
    crossings * 0.8;
  const total = walk + extra + rest;
  const verify = !!(persona.wheelchairBlockedByOverpass && bridges + tunnels + stairs);
  return {
    walk: displayMinutes(walk),
    extra: displayMinutes(extra),
    total: displayMinutes(total),
    verify,
    within: !verify && total <= 15,
  };
}
