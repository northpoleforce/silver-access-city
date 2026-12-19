import { displayMinutes } from './barrierParser.js';
import { poiLabels } from './scoring.js';
import type { EvaluationResult, VisitRecord, WalkingRouteAudit, WalkObservation } from './types.js';

export function withRest(r: EvaluationResult, a: WalkingRouteAudit, rest = 3) {
  const raw =
    a.walkingDistanceMeters / (60 * r.persona.walkingSpeedMps) + a.barrierPenaltyMinutes + rest;
  const verify = r.persona.wheelchairBlockedByOverpass && a.accessStatus === 'verify_lift';
  return { total: displayMinutes(raw), verify, within: !verify && raw <= r.persona.maxComfortMinutes };
}
export function restSummary(r: EvaluationResult, rest = 3) {
  const remaining = r.walkingAudits.filter((a) => withRest(r, a, rest).within);
  const changes = r.walkingAudits.filter(
    (a) => a.isWithin15MinElderReal && !withRest(r, a, rest).within,
  );
  return `途中歇 ${rest} 分钟，${remaining.length}/${r.walkingAudits.length} 处预计在 15 分钟内。${changes.length ? '另有' + changes.map((a) => poiLabels[a.category]).join('、') + '会超过 15 分钟。' : ''}`;
}
export const observationKey = (route: WalkingRouteAudit) =>
  [
    route.category,
    route.targetId,
    route.walkingDistanceMeters,
    route.targetLocation.lng.toFixed(6),
    route.targetLocation.lat.toFixed(6),
  ].join(':');
export function makeObservation(
  r: EvaluationResult,
  route: WalkingRouteAudit,
  minutes: number | null,
): WalkObservation {
  if (minutes !== null && (!Number.isFinite(minutes) || minutes < 0.1 || minutes > 300))
    throw new Error('用时请填 0.1 到 300 分钟。');
  return {
    minutes: minutes === null ? null : Number(minutes.toFixed(1)),
    reference: route.elderEquivalentMinutes,
    speed: r.persona.walkingSpeedMps,
    recordedAt: new Date().toISOString(),
  };
}
export function readFieldNotes(r: EvaluationResult, text: string | null): VisitRecord {
  try {
    if (!text) return {};
    const raw = JSON.parse(text);
    const src = raw?.checks ?? raw;
    const checks = Object.fromEntries(
      r.offlineChecklist
        .filter((c) => ['issue', 'pass'].includes(src?.[c.id]?.answer))
        .map((c) => [
          c.id,
          {
            answer: src[c.id].answer,
            note: typeof src[c.id].note === 'string' ? src[c.id].note.slice(0, 120) : '',
          },
        ]),
    );
    const walks: Record<string, WalkObservation> = {};
    for (const a of r.walkingAudits) {
      const key = observationKey(a),
        v = raw?.walks?.[key];
      if (
        v &&
        (v.minutes === null || (Number.isFinite(v.minutes) && v.minutes >= 0.1 && v.minutes <= 300)) &&
        Number.isFinite(v.reference) &&
        v.reference >= 0 &&
        v.reference <= 10000 &&
        Number.isFinite(v.speed) &&
        v.speed >= 0.2 &&
        v.speed <= 2 &&
        typeof v.recordedAt === 'string' &&
        Number.isFinite(Date.parse(v.recordedAt))
      ) {
        walks[key] = {
          minutes: v.minutes,
          reference: v.reference,
          speed: v.speed,
          recordedAt: new Date(v.recordedAt).toISOString(),
        };
      }
    }
    return { checks, walks };
  } catch {
    return {};
  }
}
export function observationText(v: WalkObservation) {
  const recorded = new Date(v.recordedAt).toLocaleDateString('zh-CN', { timeZone: 'Asia/Shanghai' });
  if (v.minutes === null) return `${recorded} 未走通，请换路或请家人协助。`;
  const delta = Number((v.minutes - v.reference).toFixed(1));
  const diff =
    delta === 0 ? '与当时估时一致' : `比当时估时${delta > 0 ? '多' : '少'} ${Math.abs(delta)} 分钟`;
  return `${recorded} 用时 ${v.minutes} 分钟，${diff}（估算步速 ${v.speed} 米/秒）。`;
}
export function observations(r: EvaluationResult, record: VisitRecord) {
  return r.walkingAudits.flatMap((a) => {
    const v = record.walks?.[observationKey(a)];
    if (!v) return [];
    return [
      `${r.dataSourceMode === 'demo' ? '示例练习' : '个人记录'} · ${poiLabels[a.category]} · ${a.targetName}，${observationText(v)}`,
    ];
  });
}
export function blocked(r: EvaluationResult, record: VisitRecord) {
  return r.walkingAudits
    .filter((a) => record.walks?.[observationKey(a)]?.minutes === null)
    .map((a) => poiLabels[a.category]);
}
