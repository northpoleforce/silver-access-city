import { buildWalkingRouteAudit, haversineMeters } from './barrierParser.js';
import {
  buildIsochroneRings,
  buildOfflineChecklist,
  computeCompositeScore,
  SENIOR_PERSONAS,
  walkCategories,
} from './scoring.js';
import { buildWeatherCareAdvisory } from './weatherGuard.js';
import type {
  BlindSpotAnalysisResult,
  BlindSpotCell,
  CompareResult,
  EvaluationResult,
  GeoPoint,
  ScoreWeights,
  SeniorPersonaId,
} from './types.js';

export function profile(id: SeniorPersonaId, speed?: number) {
  const base = SENIOR_PERSONAS[id];
  if (!base || !Object.hasOwn(SENIOR_PERSONAS, id)) throw new Error('请选择已知的出行方式。');
  if (speed === undefined) return base;
  if (!Number.isFinite(speed) || speed < 0.2 || speed > 2)
    throw new Error('步速请设在每秒 0.2 至 2 米之间。');
  return { ...base, walkingSpeedMps: speed };
}

// Recalculate from the original step instructions, without spending another map query.
export function reprofile(
  base: EvaluationResult,
  id: SeniorPersonaId,
  customWeights?: Partial<ScoreWeights>,
  speed?: number,
): EvaluationResult {
  const persona = profile(id, speed);
  const { location, emergencyRoutes, pois, missing } = base;
  const walkingAudits = base.walkingAudits.map((r) =>
    buildWalkingRouteAudit({
      origin: location,
      targetId: r.targetId,
      targetName: r.targetName,
      category: r.category,
      targetLocation: r.targetLocation,
      walkingDistanceMeters: r.walkingDistanceMeters,
      standardDurationSec: r.standardMinutes * 60,
      polyline: r.polyline,
      persona,
      rawSteps: r.steps.map((s) => ({
        instruction: s.instruction,
        road: s.road,
        distance: s.distanceMeters,
        duration: s.standardDurationSec,
        action: s.action,
        assistant_action: s.assistantAction,
      })),
    }),
  );
  return {
    ...base,
    persona,
    walkingAudits,
    ...computeCompositeScore({ walkingAudits, emergencyRoutes, pois, persona, customWeights, missing }),
    weatherCare: base.weatherCare
      ? buildWeatherCareAdvisory(
          base.weatherCare,
          persona,
          walkingAudits,
          base.dataSourceMode === 'demo',
        )
      : null,
    isochrones: buildIsochroneRings(location, persona),
    offlineChecklist: buildOfflineChecklist(walkingAudits, emergencyRoutes, persona),
  };
}

export function routeSummary(r: EvaluationResult) {
  const within = r.walkingAudits.filter((a) => a.isWithin15MinElderReal).length;
  return {
    within,
    total: r.walkingAudits.length,
    verify: r.walkingAudits.filter((a) => a.accessStatus === 'verify_lift').length,
  };
}
export function scoreText(r: EvaluationResult) {
  return r.coverage === 'insufficient'
    ? '资料不足，暂不评分'
    : `${r.overallScore} 分${r.coverage === 'partial' ? '（部分数据）' : ''}`;
}
export function sourceText(r: Pick<EvaluationResult, 'dataSourceMode'>) {
  return r.dataSourceMode === 'demo' ? '演示样例，请勿用于实际出行' : '高德查询 · 时间为模型估算';
}
export function compareResults(left: EvaluationResult, right: EvaluationResult): CompareResult {
  const sameSource = left.dataSourceMode === right.dataSourceMode;
  const shared = walkCategories.filter(
    (c) =>
      left.walkingAudits.some((a) => a.category === c) &&
      right.walkingAudits.some((a) => a.category === c),
  );
  const aligned =
    left.walkingAudits.length !== shared.length || right.walkingAudits.length !== shared.length;
  const comparable =
    sameSource &&
    left.coverage !== 'insufficient' &&
    right.coverage !== 'insufficient' &&
    left.persona.id === right.persona.id &&
    left.persona.walkingSpeedMps === right.persona.walkingSpeedMps &&
    left.dimensions.every(
      (d, i) => d.available === right.dimensions[i].available && d.weight === right.dimensions[i].weight,
    ) &&
    shared.length >= 3 &&
    shared.filter((c) => c !== 'park').length >= 2;
  if (comparable && aligned) {
    const align = (r: EvaluationResult) =>
      reprofile(
        { ...r, walkingAudits: r.walkingAudits.filter((a) => shared.some((k) => k === a.category)) },
        r.persona.id,
        r.weights,
        r.persona.walkingSpeedMps,
      );
    left = align(left);
    right = align(right);
  }
  const delta = (left.overallScore ?? 0) - (right.overallScore ?? 0);
  const winner: CompareResult['winner'] = !comparable
    ? 'incomparable'
    : Math.abs(delta) <= 1
      ? 'tie'
      : delta > 0
        ? 'left'
        : 'right';
  const dimensionDeltas = left.dimensions.map((d, i) => {
    const other = right.dimensions[i],
      diff = d.score - other.score;
    return {
      key: d.key,
      label: d.label,
      leftScore: d.score,
      rightScore: other.score,
      delta: diff,
      winner: (!d.available || !other.available || Math.abs(diff) <= 2
        ? 'tie'
        : diff > 0
          ? 'left'
          : 'right') as 'left' | 'right' | 'tie',
    };
  });
  const decisiveDiffs: string[] = [];
  for (const c of ['fresh_market', 'pharmacy', 'community_clinic', 'elder_care', 'park'] as const) {
    const a = left.walkingAudits.find((r) => r.category === c),
      b = right.walkingAudits.find((r) => r.category === c);
    if (!a || !b) continue;
    const diff = Math.abs(a.elderEquivalentMinutes - b.elderEquivalentMinutes);
    if (diff >= 1) {
      const label = {
        fresh_market: '买菜',
        pharmacy: '买药',
        community_clinic: '去社区看病',
        elder_care: '去养老服务点',
        park: '散步',
      }[c];
      decisiveDiffs.push(
        `${label}去程，${a.elderEquivalentMinutes < b.elderEquivalentMinutes ? 'A' : 'B'} 预计少用 ${Number(diff.toFixed(1))} 分钟。`,
      );
    }
  }
  for (const [tag, place] of [
    ['A', left],
    ['B', right],
  ] as const) {
    const { verify } = routeSummary(place);
    if (verify) decisiveDiffs.unshift(`${tag} 有 ${verify} 条路线需核实台阶或电梯。`);
  }
  const first = winner === 'left' ? left : right;
  const headlineInsight =
    winner === 'incomparable'
      ? '两处数据来源、出行条件或覆盖项目不一致。请逐项比较，暂不排名。'
      : winner === 'tie'
        ? '两处得分接近，建议比较常走的路线和楼栋入口。'
        : `按当前偏好，${first.queryAddress}高出 ${Math.abs(delta)} 分。`;
  return {
    left,
    right,
    winner,
    scoreDelta: comparable ? delta : null,
    dimensionDeltas,
    decisiveDiffs,
    headlineInsight:
      (aligned && comparable ? `仅按双方共同的 ${shared.length} 类路线重算。` : '') + headlineInsight,
  };
}

export function gridFor(base: EvaluationResult, gridSize: 3 | 4): BlindSpotAnalysisResult {
  const cells: BlindSpotCell[] = [];
  const half = (gridSize - 1) / 2,
    cellSpacingMeters = 750;
  const sites = [
    { name: '医院', points: base.emergencyRoutes.map((r) => r.location), scale: 6000 },
    {
      name: '生鲜买菜',
      points: base.pois.filter((p) => p.category === 'fresh_market').map((p) => p.location),
      scale: 1500,
    },
    {
      name: '药店',
      points: base.pois.filter((p) => p.category === 'pharmacy').map((p) => p.location),
      scale: 1500,
    },
    {
      name: '养老服务',
      points: base.pois.filter((p) => p.category === 'elder_care').map((p) => p.location),
      scale: 1500,
    },
  ] as const;
  for (let row = 0; row < gridSize; row++)
    for (let col = 0; col < gridSize; col++) {
      const center: GeoPoint = {
        lng: Number(
          (
            base.location.lng +
            ((col - half) * cellSpacingMeters) / (111320 * Math.cos((base.location.lat * Math.PI) / 180))
          ).toFixed(6),
        ),
        lat: Number((base.location.lat + ((half - row) * cellSpacingMeters) / 111320).toFixed(6)),
      };
      const observations = sites.map((s) => ({
        name: s.name,
        known: !!s.points.length,
        score: s.points.length
          ? Math.max(
              0,
              Math.round(
                100 * (1 - Math.min(...s.points.map((p) => haversineMeters(center, p))) / s.scale),
              ),
            )
          : 0,
      }));
      const missingCategories = observations.filter((s) => !s.known).map((s) => s.name);
      const known = observations.filter((s) => s.known).sort((a, b) => a.score - b.score);
      const overallScore =
        known.length < 2 ? null : Math.round(known.reduce((sum, s) => sum + s.score, 0) / known.length);
      const priority =
        overallScore === null
          ? '待调查'
          : overallScore < 45
            ? '高优补盲'
            : overallScore < 70
              ? '中优补盲'
              : '覆盖良好';
      const dirs =
        gridSize === 3
          ? ['西北', '正北', '东北', '正西', '中心', '正东', '西南', '正南', '东南']
          : [
              '西北',
              '北偏西',
              '北偏东',
              '东北',
              '西偏北',
              '中西北',
              '中东北',
              '东偏北',
              '西偏南',
              '中西南',
              '中东南',
              '东偏南',
              '西南',
              '南偏西',
              '南偏东',
              '东南',
            ];
      cells.push({
        row,
        col,
        cellId: `G${row + 1}-${col + 1}`,
        label: dirs[row * gridSize + col],
        center,
        priority,
        overallScore,
        missingCategories,
        emergencyScore: observations[0].score,
        marketScore: observations[1].score,
        pharmacyScore: observations[2].score,
        elderCareScore: observations[3].score,
        deficitCategory: known.length < 2 ? '待调查' : known[0].score >= 70 ? '综合均衡' : known[0].name,
      });
    }
  const rec = {
    医院: '核实就医接送与医院入口',
    生鲜买菜: '走访平价菜站与送菜需求',
    药店: '核实药房营业时间与代配药服务',
    养老服务: '核实助餐点或日间照料需求',
    综合均衡: '核查步道与座椅',
    待调查: '补录周边服务点',
  };
  const scored = cells.filter(
    (c): c is BlindSpotCell & { overallScore: number } => c.overallScore !== null,
  );
  return {
    districtName: base.queryAddress,
    city: base.city,
    center: base.location,
    gridSize,
    cellSpacingMeters,
    dataSourceMode: base.dataSourceMode,
    cells,
    summary: {
      highPriorityCount: cells.filter((c) => c.priority === '高优补盲').length,
      moderatePriorityCount: cells.filter((c) => c.priority === '中优补盲').length,
      wellCoveredCount: cells.filter((c) => c.priority === '覆盖良好').length,
      unscoredCount: cells.length - scored.length,
      avgScore: scored.length
        ? Math.round(scored.reduce((a, c) => a + c.overallScore, 0) / scored.length)
        : null,
      topRecommendations: [...scored]
        .sort((a, b) => a.overallScore - b.overallScore)
        .slice(0, 3)
        .map((cell, i) => ({
          rank: i + 1,
          targetCellId: cell.cellId,
          location: cell.center,
          recommendedFacility: rec[cell.deficitCategory],
          reason: `${cell.label}网格已知点位的直线接近度为 ${cell.overallScore} 分，需补查边界外设施及步行路径。`,
        })),
    },
  };
}
