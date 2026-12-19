import { describe, expect, it } from 'vitest';
import {
  buildWalkingRouteAudit,
  haversineMeters,
  parseWalkingStepBarriers,
} from '../shared/src/barrierParser.js';
import {
  computeCompositeScore,
  normalizeWeights,
  SENIOR_PERSONAS,
} from '../shared/src/scoring.js';
import { buildWeatherCareAdvisory } from '../shared/src/weatherGuard.js';
import { CITY_PRESETS } from '../shared/src/presets.js';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  runStraightVsRealBenchmark,
} from '../server/src/spatialEngine.js';
import { runCareAgent } from '../server/src/careAgent.js';
import { auditLogger } from '../server/src/auditLogger.js';

describe('Barrier Parser & Walking Friction Operator', () => {
  it('accurately detects overpasses, underpasses, and major road crossings from Amap walking steps', () => {
    const steps = [
      { instruction: '沿启阳路步行300米', distance: 300, duration: 240 },
      {
        instruction: '走人行天桥横跨广顺北大街主干道步行200米',
        distance: 200,
        duration: 180,
        assistant_action: '人行天桥',
      },
      {
        instruction: '经地下通道穿过京密快速路步行180米',
        distance: 180,
        duration: 160,
        assistant_action: '地下通道',
      },
    ];

    const slowBarriers = steps.flatMap((s) =>
      parseWalkingStepBarriers(s, SENIOR_PERSONAS.slow_cane).barriers,
    );
    expect(slowBarriers.some((b) => b.type === 'overpass')).toBe(true);
    expect(slowBarriers.some((b) => b.type === 'underpass')).toBe(true);

    const wheelchairBarriers = steps.flatMap((s) =>
      parseWalkingStepBarriers(s, SENIOR_PERSONAS.wheelchair_assisted).barriers,
    );
    const slowPenalty = slowBarriers.reduce((a, b) => a + b.penaltyMinutes, 0);
    const wheelPenalty = wheelchairBarriers.reduce((a, b) => a + b.penaltyMinutes, 0);
    expect(wheelPenalty).toBeGreaterThan(slowPenalty);
  });

  it('flags straight-line false positives when detour + overpass push real time over 15 minutes', () => {
    const origin = { lng: 116.4892, lat: 40.0028 };
    const dest = { lng: 116.4812, lat: 40.0012 }; // ~700m straight line (<15min straight)
    const audit = buildWalkingRouteAudit({
      origin,
      targetId: 't1',
      targetName: '望京生鲜超市',
      category: 'fresh_market',
      targetLocation: dest,
      walkingDistanceMeters: 1320,
      standardDurationSec: 1050,
      rawSteps: [
        { instruction: '走人行天桥横跨广顺北大街步行280米', distance: 280, duration: 240, assistant_action: '人行天桥' },
      ],
      persona: SENIOR_PERSONAS.slow_cane,
    });

    expect(audit.isWithin15MinStraight).toBe(true);
    expect(audit.isWithin15MinElderReal).toBe(false);
    expect(audit.straightLineMisjudged).toBe(true);
    expect(audit.detourRatio).toBeGreaterThan(1.5);
    expect(audit.overpassCount).toBe(1);
  });

  it('computes accurate haversine distance', () => {
    const d = haversineMeters({ lng: 120.1258, lat: 30.2815 }, { lng: 120.1258, lat: 30.2905 });
    expect(d).toBeGreaterThan(950);
    expect(d).toBeLessThan(1050);
  });
});

describe('Five-Dimension Scoring & Dynamic Re-Weighting', () => {
  it('normalizes arbitrary custom weights cleanly to sum to 100', () => {
    const w = normalizeWeights({ emergency: 60, walking: 20, daily: 20, park: 0, quiet: 0 });
    expect(w.emergency + w.walking + w.daily + w.park + w.quiet).toBe(100);
    expect(w.emergency).toBe(60);
  });

  it('ranks mature flat community (杭州翠苑一区) clearly above highway-split suburban community (北京望京宏昌峻景)', async () => {
    const cuiyuan = await evaluateLocation({
      address: '杭州市西湖区翠苑一区',
      personaId: 'slow_cane',
    });
    const wangjing = await evaluateLocation({
      address: '北京市朝阳区望京宏昌峻景(紧邻京密路)',
      personaId: 'slow_cane',
    });

    expect(cuiyuan.overallScore).toBeGreaterThan(wangjing.overallScore + 15);
    expect(cuiyuan.grade === 'S' || cuiyuan.grade === 'A').toBe(true);
    expect(cuiyuan.offlineChecklist.length).toBeGreaterThanOrEqual(4);
    expect(cuiyuan.isochrones.length).toBe(3);
  });

  it('recomputes score dynamically when user changes weights', async () => {
    const liangzhu = await evaluateLocation({
      address: '杭州市余杭区良渚文化村白鹭郡',
      personaId: 'slow_cane',
    });

    // Liangzhu has strong park/quiet but weak ER; shifting weight to park/quiet should raise score
    const parkHeavy = computeCompositeScore({
      emergencyRoutes: liangzhu.emergencyRoutes,
      walkingAudits: liangzhu.walkingAudits,
      pois: liangzhu.pois,
      persona: liangzhu.persona,
      customWeights: { emergency: 10, walking: 10, daily: 10, park: 40, quiet: 30 },
    });
    const erHeavy = computeCompositeScore({
      emergencyRoutes: liangzhu.emergencyRoutes,
      walkingAudits: liangzhu.walkingAudits,
      pois: liangzhu.pois,
      persona: liangzhu.persona,
      customWeights: { emergency: 60, walking: 20, daily: 10, park: 5, quiet: 5 },
    });

    expect(parkHeavy.overallScore).toBeGreaterThan(erHeavy.overallScore);
  });
});

describe('Weather Care Guard, Compare, BlindSpot, Benchmark & Agent', () => {
  it('generates severe cold & snow slip alerts for Shenyang winter preset', () => {
    const sy = CITY_PRESETS.find((p) => p.id === 'sy-heping')!;
    const advisory = buildWeatherCareAdvisory(sy.weather, SENIOR_PERSONAS.cardio_priority, []);
    expect(advisory.overallRisk).toBe('critical');
    expect(advisory.alerts.some((a) => a.code === 'COLD_CARDIO')).toBe(true);
    expect(advisory.alerts.some((a) => a.code === 'SLIP_FALL')).toBe(true);
    expect(advisory.familyShareCard).toContain('沈阳');
  });

  it('compares two neighborhoods and returns decisive differences', async () => {
    const cmp = await compareLocations({
      leftAddress: '杭州市西湖区翠苑一区',
      rightAddress: '杭州市余杭区良渚文化村白鹭郡',
      personaId: 'slow_cane',
    });
    expect(cmp.winner).toBe('left');
    expect(cmp.scoreDelta).toBeGreaterThan(10);
    expect(cmp.decisiveDiffs.length).toBeGreaterThanOrEqual(2);
  });

  it('scans 3x3 community blind spots and produces top-3 fiscal recommendations', async () => {
    const scan = await analyzeBlindSpots({
      districtAddress: '杭州市余杭区良渚文化村白鹭郡',
      gridSize: 3,
    });
    expect(scan.cells).toHaveLength(9);
    expect(scan.summary.topRecommendations).toHaveLength(3);
  });

  it('runs cross-city straight-vs-real benchmark proving non-zero straight-line false positive rate', () => {
    const bench = runStraightVsRealBenchmark('slow_cane');
    expect(bench.citiesCovered.length).toBeGreaterThanOrEqual(7);
    expect(bench.totalRoutesEvaluated).toBeGreaterThanOrEqual(20);
    expect(bench.misjudgedCount).toBeGreaterThan(0);
    expect(bench.falsePositiveRatePct).toBeGreaterThan(10);
  });

  it('handles natural language Care Agent compare & methodology intents with tool traces', async () => {
    auditLogger.clear();
    const cmpResp = await runCareAgent({
      message: '帮我对比杭州翠苑一区和良渚文化村，哪个更适合拄杖老人？',
      personaId: 'slow_cane',
    });
    expect(cmpResp.intent).toBe('compare');
    expect(cmpResp.attachedComparison?.winner).toBe('left');
    expect(cmpResp.traces.length).toBeGreaterThan(0);

    const methodResp = await runCareAgent({
      message: '这套评分口径怎么算的？换城市成立吗？',
    });
    expect(methodResp.intent).toBe('methodology');
    expect(methodResp.reply).toContain('五维权重口径');
    expect(auditLogger.list().length).toBeGreaterThan(0);
  });
});
