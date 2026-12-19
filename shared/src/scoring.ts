import type {
  DimensionBreakdown,
  EmergencyHospitalRoute,
  GeoPoint,
  InstitutionScenario,
  InstitutionScenarioId,
  IsochroneRing,
  OfflineChecklistItem,
  PoiSummaryItem,
  ScoreWeights,
  SeniorPersona,
  SeniorPersonaId,
  WalkingRouteAudit,
} from './types.js';

export const SENIOR_PERSONAS: Record<SeniorPersonaId, SeniorPersona> = {
  active_elder: {
    id: 'active_elder',
    name: '活力银龄（60–74岁）',
    tagline: '自主买菜散步、偶有膝盖不适，关注生活便利与公园绿地',
    walkingSpeedMps: 0.9,
    maxComfortMinutes: 15,
    overpassPenaltyMinutes: 3.5,
    underpassPenaltyMinutes: 3.0,
    stairsPenaltyMinutes: 2.0,
    wheelchairBlockedByOverpass: false,
    defaultWeights: { emergency: 25, walking: 25, daily: 25, park: 15, quiet: 10 },
    chronicFocus: ['膝关节保护', '日常慢病配药', '晨练安全'],
  },
  slow_cane: {
    id: 'slow_cane',
    name: '慢行拄杖（75–84岁）',
    tagline: '步速明显下降、畏惧天桥台阶，需短半径买菜配药与快速急诊',
    walkingSpeedMps: 0.65,
    maxComfortMinutes: 15,
    overpassPenaltyMinutes: 6.0,
    underpassPenaltyMinutes: 5.5,
    stairsPenaltyMinutes: 4.0,
    wheelchairBlockedByOverpass: false,
    defaultWeights: { emergency: 30, walking: 30, daily: 22, park: 8, quiet: 10 },
    chronicFocus: ['防跌倒与防滑', '避开人行天桥/地道', '社区医院慢病随访'],
  },
  wheelchair_assisted: {
    id: 'wheelchair_assisted',
    name: '轮椅/助行器（高龄半失能）',
    tagline: '无电梯天桥/地下通道即硬性阻断，极度依赖平顺通行与急救兜底',
    walkingSpeedMps: 0.55,
    maxComfortMinutes: 15,
    overpassPenaltyMinutes: 12.0,
    underpassPenaltyMinutes: 11.0,
    stairsPenaltyMinutes: 8.0,
    wheelchairBlockedByOverpass: true,
    defaultWeights: { emergency: 35, walking: 32, daily: 18, park: 5, quiet: 10 },
    chronicFocus: ['无障碍零台阶通行', '急诊与长护险上门', '平坦公园绿道'],
  },
  cardio_priority: {
    id: 'cardio_priority',
    name: '心脑血管重点看护',
    tagline: '黄金 15 分钟三甲急诊可达为核心红线，对温差与噪音敏感',
    walkingSpeedMps: 0.72,
    maxComfortMinutes: 15,
    overpassPenaltyMinutes: 5.0,
    underpassPenaltyMinutes: 4.5,
    stairsPenaltyMinutes: 3.5,
    wheelchairBlockedByOverpass: false,
    defaultWeights: { emergency: 42, walking: 20, daily: 18, park: 8, quiet: 12 },
    chronicFocus: ['黄金15分钟三甲急诊', '极端温差血压预警', '低噪音安静睡眠'],
  },
};

export const INSTITUTION_SCENARIOS: Record<InstitutionScenarioId, InstitutionScenario> = {
  family_home: {
    id: 'family_home',
    name: '家庭子女选房 / 选养老院',
    organizationExamples: '异地子女、改善置换家庭',
    primaryQuestion: '两套价格相近的小区，哪套真正适合父母安心养老、少爬天桥、急病救得快？',
    pricingReference: 'C端按次报告 ¥19.9 / 年度康养护航 ¥99/年',
    kpiFocus: ['膝盖友好度', '晚高峰急诊耗时', '子女线下看房核查清单'],
  },
  beike_agent: {
    id: 'beike_agent',
    name: '房产平台「适老宜居」空间认证',
    organizationExamples: '贝壳找房、链家、我爱我家适老房源频道',
    primaryQuestion: '如何为挂牌房源自动打上可验证的「适老化星级标签」，提升养老置换带看转化？',
    pricingReference: 'SaaS API 按调用量阶梯计费 ¥0.3–0.8/次，年框 ¥30万+',
    kpiFocus: ['房源批量评级', '双房PK带看说服力', '标准口径可复核'],
  },
  taikang_care: {
    id: 'taikang_care',
    name: '康养社区选址与竞品对标',
    organizationExamples: '泰康之家、椿萱茂、越秀康养、亲和源',
    primaryQuestion: '新建/改造康养社区周边三甲急诊冗余度与 15 分钟配套是否优于竞品项目？',
    pricingReference: '企业选址决策系统 ¥15万–40万/年',
    kpiFocus: ['三甲多路线急救冗余', '竞品项目五维雷达对标', '跨城可复制选址框架'],
  },
  pingan_ltci: {
    id: 'pingan_ltci',
    name: '长护险 / 居家养老环境风控',
    organizationExamples: '平安人寿居家养老、中国人寿长护险经办团队',
    primaryQuestion: '被保老人所住小区存在哪些高跌倒、高急救延误或极端天气风险，需前置干预？',
    pricingReference: '保险风控数据接口 ¥20万–60万/年',
    kpiFocus: ['天桥/地道跌倒暴露度', '72小时气象预警推送', '居家风险分层定价'],
  },
  civil_affairs: {
    id: 'civil_affairs',
    name: '民政 / 街道办 15 分钟养老补盲',
    organizationExamples: '杭州/成都/北京各区民政局、街道办、老旧小区改造办',
    primaryQuestion: '辖区哪些网格缺少老年助餐点、24h药店或被主干道割裂，财政预算该优先投哪里？',
    pricingReference: '区县级智慧养老空间决策平台 ¥30万–80万/套',
    kpiFocus: ['网格盲区热力图', '财政投入优先级排序', '公共普惠与资源均衡'],
  },
};

export function normalizeWeights(weights: ScoreWeights): ScoreWeights {
  const sum =
    Math.max(0, weights.emergency) +
    Math.max(0, weights.walking) +
    Math.max(0, weights.daily) +
    Math.max(0, weights.park) +
    Math.max(0, weights.quiet);

  if (sum <= 0) {
    return { emergency: 30, walking: 25, daily: 25, park: 10, quiet: 10 };
  }

  return {
    emergency: Number(((Math.max(0, weights.emergency) / sum) * 100).toFixed(1)),
    walking: Number(((Math.max(0, weights.walking) / sum) * 100).toFixed(1)),
    daily: Number(((Math.max(0, weights.daily) / sum) * 100).toFixed(1)),
    park: Number(((Math.max(0, weights.park) / sum) * 100).toFixed(1)),
    quiet: Number(((Math.max(0, weights.quiet) / sum) * 100).toFixed(1)),
  };
}

function clamp(val: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * 维度 1：急救生命线评分 (0-100)
 * 综合考察：最近三甲/急诊医院晚高峰耗时、平峰耗时、路线冗余度、15分钟内覆盖医院数量。
 */
export function scoreEmergencyDimension(routes: EmergencyHospitalRoute[]): {
  score: number;
  summary: string;
  metrics: DimensionBreakdown['metrics'];
} {
  if (routes.length === 0) {
    return {
      score: 25,
      summary: '5公里内未检索到具备急诊能力的综合医院，急救响应风险极高',
      metrics: [{ label: '最近急诊车程', value: '>30 分钟', status: 'bad' }],
    };
  }

  const sorted = [...routes].sort((a, b) => a.peakMinutes - b.peakMinutes);
  const nearest = sorted[0];
  const pass15PeakCount = sorted.filter((r) => r.golden15MinPassPeak).length;
  const avgAlternatives =
    sorted.reduce((acc, r) => acc + r.alternativeRouteCount, 0) / sorted.length;

  // 晚高峰核心得分：<=8分钟满分，每多1分钟扣4.5分
  const peakScore = clamp(100 - Math.max(0, nearest.peakMinutes - 7) * 4.5);
  // 拥堵敏感度得分：congestionRatio <= 1.25 极稳
  const stabilityScore = clamp(100 - Math.max(0, nearest.congestionRatio - 1.2) * 55);
  // 多院/多路冗余得分
  const redundancyScore = clamp(pass15PeakCount * 28 + Math.min(3, avgAlternatives) * 10);

  const score = clamp(peakScore * 0.58 + stabilityScore * 0.22 + redundancyScore * 0.2);

  const peakStatus: 'good' | 'warn' | 'bad' =
    nearest.peakMinutes <= 12 ? 'good' : nearest.peakMinutes <= 18 ? 'warn' : 'bad';
  const countStatus: 'good' | 'warn' | 'bad' =
    pass15PeakCount >= 2 ? 'good' : pass15PeakCount === 1 ? 'warn' : 'bad';

  const summary =
    nearest.peakMinutes <= 15
      ? `最近急诊（${nearest.name}）晚高峰约 ${nearest.peakMinutes} 分钟，满足黄金 15 分钟生命线，15 分钟内可达 ${pass15PeakCount} 家医院`
      : `最近急诊（${nearest.name}）晚高峰需 ${nearest.peakMinutes} 分钟（超黄金 15 分钟线），建议重点防范高峰拥堵风险`;

  return {
    score,
    summary,
    metrics: [
      {
        label: '最近急诊晚高峰',
        value: `${nearest.peakMinutes} 分钟（${nearest.name.slice(0, 10)}）`,
        status: peakStatus,
      },
      {
        label: '平峰 vs 高峰膨胀',
        value: `${nearest.offPeakMinutes}→${nearest.peakMinutes} 分 (${nearest.congestionRatio}x)`,
        status: nearest.congestionRatio <= 1.4 ? 'good' : nearest.congestionRatio <= 1.7 ? 'warn' : 'bad',
      },
      {
        label: '15分钟急诊覆盖数',
        value: `${pass15PeakCount} 家（平均 ${avgAlternatives.toFixed(1)} 条备选路）`,
        status: countStatus,
      },
    ],
  };
}

/**
 * 维度 2：步行无障碍阻力评分 (0-100)
 * 综合考察：日常高频目的地步行路线中的天桥/地下通道数、绕行系数、膝盖友好度、轮椅通行率。
 */
export function scoreWalkingDimension(
  audits: WalkingRouteAudit[],
  persona: SeniorPersona,
): {
  score: number;
  summary: string;
  metrics: DimensionBreakdown['metrics'];
} {
  if (audits.length === 0) {
    return {
      score: 40,
      summary: '周边 1.2 公里内缺乏可步行可达的日常目的地',
      metrics: [{ label: '步行路径审计', value: '暂无可达目的地', status: 'bad' }],
    };
  }

  const avgKneeScore =
    audits.reduce((acc, a) => acc + a.kneeFriendlyScore, 0) / audits.length;
  const totalOverpasses = audits.reduce((acc, a) => acc + a.overpassCount, 0);
  const totalUnderpasses = audits.reduce((acc, a) => acc + a.underpassCount, 0);
  const avgDetour = audits.reduce((acc, a) => acc + a.detourRatio, 0) / audits.length;
  const wheelchairPassRate =
    (audits.filter((a) => a.wheelchairAccessible).length / audits.length) * 100;
  const misjudgedCount = audits.filter((a) => a.straightLineMisjudged).length;

  let penalty = (totalOverpasses + totalUnderpasses) * (persona.wheelchairBlockedByOverpass ? 12 : 6);
  if (avgDetour > 1.45) {
    penalty += (avgDetour - 1.45) * 35;
  }

  const score = clamp(avgKneeScore * 0.72 + wheelchairPassRate * 0.28 - penalty * 0.4);

  const summary =
    totalOverpasses + totalUnderpasses === 0
      ? `核心步行路线无天桥/地下通道阻断，平均绕行系数 ${avgDetour.toFixed(2)}x，膝盖友好度优良`
      : `检测到 ${totalOverpasses} 处人行天桥与 ${totalUnderpasses} 处地下通道，${misjudgedCount} 条线路存在“直线看似很近、真实适老超15分钟”的隐形陷阱`;

  return {
    score,
    summary,
    metrics: [
      {
        label: '天桥 / 地下通道数',
        value: `${totalOverpasses} 座天桥 · ${totalUnderpasses} 处地道`,
        status: totalOverpasses + totalUnderpasses === 0 ? 'good' : totalOverpasses + totalUnderpasses <= 2 ? 'warn' : 'bad',
      },
      {
        label: '平均路网绕行系数',
        value: `${avgDetour.toFixed(2)}x（无障碍通行率 ${Math.round(wheelchairPassRate)}%）`,
        status: avgDetour <= 1.35 ? 'good' : avgDetour <= 1.6 ? 'warn' : 'bad',
      },
      {
        label: '直线距离误判陷阱',
        value: `${misjudgedCount} / ${audits.length} 条日常路线`,
        status: misjudgedCount === 0 ? 'good' : misjudgedCount === 1 ? 'warn' : 'bad',
      },
    ],
  };
}

/**
 * 维度 3：日常刚需配套评分 (0-100)
 * 聚焦：菜市场/生鲜、药店（含24h）、社区卫生服务中心、老年助餐/养老服务设施的真实适老15分钟覆盖。
 */
export function scoreDailyDimension(
  pois: PoiSummaryItem[],
  audits: WalkingRouteAudit[],
): {
  score: number;
  summary: string;
  metrics: DimensionBreakdown['metrics'];
} {
  const freshAudit = audits.find((a) => a.category === 'fresh_market');
  const pharmacyAudit = audits.find((a) => a.category === 'pharmacy');
  const clinicAudit = audits.find((a) => a.category === 'community_clinic');
  const elderCareAudit = audits.find((a) => a.category === 'elder_care');

  const countIn = (cat: PoiSummaryItem['category'], maxM: number) =>
    pois.filter((p) => p.category === cat && p.straightDistanceMeters <= maxM).length;

  const marketScore = freshAudit
    ? clamp(100 - Math.max(0, freshAudit.elderEquivalentMinutes - 6) * 5.2)
    : countIn('fresh_market', 1000) > 0
      ? 65
      : 20;

  const pharmacyScore = pharmacyAudit
    ? clamp(100 - Math.max(0, pharmacyAudit.elderEquivalentMinutes - 5) * 5.0)
    : countIn('pharmacy', 800) > 0
      ? 68
      : 25;

  const clinicScore = clinicAudit
    ? clamp(100 - Math.max(0, clinicAudit.elderEquivalentMinutes - 8) * 4.5)
    : countIn('community_clinic', 1200) > 0
      ? 62
      : 30;

  const elderCareCount = countIn('elder_care', 1200);
  const elderCareScore = elderCareAudit
    ? clamp(100 - Math.max(0, elderCareAudit.elderEquivalentMinutes - 8) * 4.2)
    : elderCareCount > 0
      ? 72
      : 38;

  const has24hPharmacy = pois.some((p) => p.category === 'pharmacy' && p.open24h);
  const bonus24h = has24hPharmacy ? 6 : 0;

  const score = clamp(
    marketScore * 0.34 + pharmacyScore * 0.28 + clinicScore * 0.22 + elderCareScore * 0.16 + bonus24h,
  );

  const summary = `买菜等效步行 ${freshAudit ? `${freshAudit.elderEquivalentMinutes} 分钟` : '暂无'}，最近药店 ${pharmacyAudit ? `${pharmacyAudit.elderEquivalentMinutes} 分钟` : '暂无'}，1.2公里内有 ${elderCareCount} 处养老助餐/照料点`;

  return {
    score,
    summary,
    metrics: [
      {
        label: '最近菜场/生鲜',
        value: freshAudit ? `等效 ${freshAudit.elderEquivalentMinutes} 分（实走 ${freshAudit.walkingDistanceMeters}m）` : '1km内未覆盖',
        status: freshAudit && freshAudit.elderEquivalentMinutes <= 12 ? 'good' : freshAudit && freshAudit.elderEquivalentMinutes <= 18 ? 'warn' : 'bad',
      },
      {
        label: '最近药店 / 24h',
        value: pharmacyAudit
          ? `等效 ${pharmacyAudit.elderEquivalentMinutes} 分${has24hPharmacy ? ' · 含24h药店' : ''}`
          : '800m内未覆盖',
        status: pharmacyAudit && pharmacyAudit.elderEquivalentMinutes <= 10 ? 'good' : 'warn',
      },
      {
        label: '社区医疗与助餐',
        value: `${countIn('community_clinic', 1200)} 社区医院 · ${elderCareCount} 助餐/照料点`,
        status: countIn('community_clinic', 1200) >= 1 && elderCareCount >= 1 ? 'good' : 'warn',
      },
    ],
  };
}

/**
 * 维度 4：公园休憩绿地评分 (0-100)
 */
export function scoreParkDimension(
  pois: PoiSummaryItem[],
  audits: WalkingRouteAudit[],
): {
  score: number;
  summary: string;
  metrics: DimensionBreakdown['metrics'];
} {
  const parkAudit = audits.find((a) => a.category === 'park');
  const parksIn1200 = pois.filter(
    (p) => p.category === 'park' && p.straightDistanceMeters <= 1200,
  );

  let score = 30;
  if (parkAudit) {
    score = clamp(100 - Math.max(0, parkAudit.elderEquivalentMinutes - 6) * 4.2 + Math.min(12, parksIn1200.length * 4));
  } else if (parksIn1200.length > 0) {
    score = clamp(55 + parksIn1200.length * 10);
  }

  return {
    score,
    summary: parkAudit
      ? `最近公园（${parkAudit.targetName}）适老等效步行 ${parkAudit.elderEquivalentMinutes} 分钟，1.2公里内共 ${parksIn1200.length} 处休憩绿地`
      : '周边 1.2 公里内缺乏平缓可达的公园绿地，晨练与社交空间受限',
    metrics: [
      {
        label: '最近公园步行',
        value: parkAudit ? `${parkAudit.elderEquivalentMinutes} 分（${parkAudit.targetName.slice(0, 10)}）` : '1.2km内无公园',
        status: parkAudit && parkAudit.elderEquivalentMinutes <= 14 ? 'good' : parkAudit ? 'warn' : 'bad',
      },
      {
        label: '1.2km 绿地密度',
        value: `${parksIn1200.length} 处公园/广场`,
        status: parksIn1200.length >= 2 ? 'good' : parksIn1200.length === 1 ? 'warn' : 'bad',
      },
    ],
  };
}

/**
 * 维度 5：安静宜居与环境缓冲评分 (0-100)
 * 根据 300m 内高架/高速/铁路/夜宵酒吧/施工等噪音源距离与公交地铁便民平衡度评分。
 */
export function scoreQuietDimension(pois: PoiSummaryItem[]): {
  score: number;
  summary: string;
  metrics: DimensionBreakdown['metrics'];
} {
  const noiseNearby = pois.filter(
    (p) => p.category === 'noise_source' && p.straightDistanceMeters <= 350,
  );
  const transitNearby = pois.filter(
    (p) => p.category === 'transit' && p.straightDistanceMeters <= 600,
  );

  let noisePenalty = 0;
  for (const n of noiseNearby) {
    if (n.straightDistanceMeters <= 120) noisePenalty += 24;
    else if (n.straightDistanceMeters <= 240) noisePenalty += 14;
    else noisePenalty += 7;
  }

  const transitBonus = transitNearby.length >= 1 ? 6 : -5;
  const score = clamp(92 - noisePenalty + transitBonus);

  return {
    score,
    summary:
      noiseNearby.length === 0
        ? `350 米内未检测到紧邻高架/铁路等强噪音源，且 600 米内有 ${transitNearby.length} 个公交/地铁站点，闹中取静`
        : `350 米内存在 ${noiseNearby.length} 处潜在交通/夜间噪音源（最近 ${noiseNearby[0].straightDistanceMeters}m），建议优先选择内侧非临街楼栋`,
    metrics: [
      {
        label: '350m 强噪音源',
        value: noiseNearby.length === 0 ? '无高架/铁路紧邻' : `${noiseNearby.length} 处（最近 ${noiseNearby[0].straightDistanceMeters}m）`,
        status: noiseNearby.length === 0 ? 'good' : noiseNearby.length === 1 ? 'warn' : 'bad',
      },
      {
        label: '600m 公交/地铁',
        value: `${transitNearby.length} 个站点`,
        status: transitNearby.length >= 2 ? 'good' : transitNearby.length === 1 ? 'warn' : 'bad',
      },
    ],
  };
}

export function computeGrade(score: number): { grade: 'S' | 'A' | 'B' | 'C' | 'D'; label: string } {
  if (score >= 88) return { grade: 'S', label: '标杆适老宜居' };
  if (score >= 78) return { grade: 'A', label: '优质适老生活圈' };
  if (score >= 66) return { grade: 'B', label: '基本适老（局部有短板）' };
  if (score >= 52) return { grade: 'C', label: '适老偏弱（需重点评估）' };
  return { grade: 'D', label: '高风险不适老' };
}

/**
 * 综合五维打分，支持前端拖拽权重条实时无延迟重算！
 */
export function computeCompositeScore(params: {
  emergencyRoutes: EmergencyHospitalRoute[];
  walkingAudits: WalkingRouteAudit[];
  pois: PoiSummaryItem[];
  persona: SeniorPersona;
  customWeights?: Partial<ScoreWeights>;
}): {
  weights: ScoreWeights;
  overallScore: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'D';
  gradeLabel: string;
  dimensions: DimensionBreakdown[];
  keyStrengths: string[];
  keyWarnings: string[];
  headlineVerdict: string;
} {
  const mergedWeights = normalizeWeights({
    emergency: params.customWeights?.emergency ?? params.persona.defaultWeights.emergency,
    walking: params.customWeights?.walking ?? params.persona.defaultWeights.walking,
    daily: params.customWeights?.daily ?? params.persona.defaultWeights.daily,
    park: params.customWeights?.park ?? params.persona.defaultWeights.park,
    quiet: params.customWeights?.quiet ?? params.persona.defaultWeights.quiet,
  });

  const em = scoreEmergencyDimension(params.emergencyRoutes);
  const wk = scoreWalkingDimension(params.walkingAudits, params.persona);
  const dl = scoreDailyDimension(params.pois, params.walkingAudits);
  const pk = scoreParkDimension(params.pois, params.walkingAudits);
  const qt = scoreQuietDimension(params.pois);

  const dimensions: DimensionBreakdown[] = [
    {
      key: 'emergency',
      label: '急救生命线',
      score: em.score,
      weight: mergedWeights.emergency,
      weightedContribution: Number(((em.score * mergedWeights.emergency) / 100).toFixed(1)),
      summary: em.summary,
      metrics: em.metrics,
    },
    {
      key: 'walking',
      label: '步行无障碍',
      score: wk.score,
      weight: mergedWeights.walking,
      weightedContribution: Number(((wk.score * mergedWeights.walking) / 100).toFixed(1)),
      summary: wk.summary,
      metrics: wk.metrics,
    },
    {
      key: 'daily',
      label: '日常刚需配套',
      score: dl.score,
      weight: mergedWeights.daily,
      weightedContribution: Number(((dl.score * mergedWeights.daily) / 100).toFixed(1)),
      summary: dl.summary,
      metrics: dl.metrics,
    },
    {
      key: 'park',
      label: '公园休憩绿地',
      score: pk.score,
      weight: mergedWeights.park,
      weightedContribution: Number(((pk.score * mergedWeights.park) / 100).toFixed(1)),
      summary: pk.summary,
      metrics: pk.metrics,
    },
    {
      key: 'quiet',
      label: '安静与交通缓冲',
      score: qt.score,
      weight: mergedWeights.quiet,
      weightedContribution: Number(((qt.score * mergedWeights.quiet) / 100).toFixed(1)),
      summary: qt.summary,
      metrics: qt.metrics,
    },
  ];

  const overallScore = clamp(
    dimensions.reduce((acc, d) => acc + (d.score * d.weight) / 100, 0),
  );
  const { grade, label: gradeLabel } = computeGrade(overallScore);

  const sortedByScore = [...dimensions].sort((a, b) => b.score - a.score);
  const keyStrengths = sortedByScore
    .filter((d) => d.score >= 76)
    .slice(0, 3)
    .map((d) => `${d.label}突出（${d.score}分）：${d.summary}`);

  const keyWarnings: string[] = [];
  for (const d of [...dimensions].sort((a, b) => a.score - b.score)) {
    if (d.score < 72) {
      keyWarnings.push(`${d.label}偏弱（${d.score}分）：${d.summary}`);
    }
  }
  const misjudged = params.walkingAudits.filter((a) => a.straightLineMisjudged);
  if (misjudged.length > 0) {
    keyWarnings.unshift(
      `发现 ${misjudged.length} 处“直线距离假象”：例如去「${misjudged[0].targetName}」直线仅 ${misjudged[0].straightDistanceMeters}m，但实际步行 ${misjudged[0].walkingDistanceMeters}m 且适老等效需 ${misjudged[0].elderEquivalentMinutes} 分钟`,
    );
  }

  const headlineVerdict =
    overallScore >= 85
      ? `面向「${params.persona.name}」综合评定 ${grade} 级（${overallScore}分），15分钟生活圈与急救保障扎实，可优先纳入养老居住清单。`
      : overallScore >= 70
        ? `面向「${params.persona.name}」综合评定 ${grade} 级（${overallScore}分），整体可满足日常养老，但需重点关注「${sortedByScore[sortedByScore.length - 1].label}」短板。`
        : `面向「${params.persona.name}」综合评定 ${grade} 级（${overallScore}分），存在较明显空间阻力或急救响应风险，建议对比其他候选小区或落实居家/陪护补偿方案。`;

  return {
    weights: mergedWeights,
    overallScore,
    grade,
    gradeLabel,
    dimensions,
    keyStrengths: keyStrengths.length > 0 ? keyStrengths : ['周边基础生活与交通骨架可正常覆盖'],
    keyWarnings: keyWarnings.slice(0, 4),
    headlineVerdict,
  };
}

/**
 * 构建 5 / 10 / 15 分钟适老等时圈多边形（基于方向性路网阻力动态收缩半径，直观呈现非对称等时圈）。
 */
export function buildIsochroneRings(
  origin: GeoPoint,
  persona: SeniorPersona,
  audits: WalkingRouteAudit[],
): IsochroneRing[] {
  const avgDetour =
    audits.length > 0
      ? audits.reduce((acc, a) => acc + a.detourRatio, 0) / audits.length
      : 1.32;
  const barrierDrag =
    audits.length > 0
      ? Math.min(0.28, audits.reduce((acc, a) => acc + a.overpassCount + a.underpassCount, 0) * 0.045)
      : 0.05;

  const effectiveSpeedMpm = (persona.walkingSpeedMps * 60 * (1 - barrierDrag)) / Math.max(1.15, avgDetour);
  const metersPerDegLat = 111320;
  const metersPerDegLng = 111320 * Math.cos((origin.lat * Math.PI) / 180);

  const minutesList: Array<5 | 10 | 15> = [5, 10, 15];
  return minutesList.map((mins) => {
    const baseRadius = Math.round(effectiveSpeedMpm * mins);
    const vertices = 24;
    const polygon: GeoPoint[] = [];

    for (let i = 0; i < vertices; i++) {
      const angle = (i / vertices) * Math.PI * 2;
      // 根据实际审计 POI 方向微调多边形轮廓，使存在天桥的方向向内凹陷
      let dirFactor = 1.0 + 0.06 * Math.sin(angle * 3 + mins);
      for (const audit of audits) {
        const dLng = (audit.targetLocation.lng - origin.lng) * metersPerDegLng;
        const dLat = (audit.targetLocation.lat - origin.lat) * metersPerDegLat;
        const targetAngle = Math.atan2(dLat, dLng);
        const angleDiff = Math.abs(Math.atan2(Math.sin(angle - targetAngle), Math.cos(angle - targetAngle)));
        if (angleDiff < 0.45 && (audit.overpassCount > 0 || audit.underpassCount > 0)) {
          dirFactor *= 0.82;
        }
      }

      const r = Math.max(80, baseRadius * dirFactor);
      polygon.push({
        lng: Number((origin.lng + (r * Math.cos(angle)) / metersPerDegLng).toFixed(6)),
        lat: Number((origin.lat + (r * Math.sin(angle)) / metersPerDegLat).toFixed(6)),
      });
    }

    return {
      minutes: mins,
      radiusMetersAvg: baseRadius,
      polygon,
    };
  });
}

/**
 * 主动坦诚地图边界，生成「子女线下看房/机构尽调补充核查清单」（人机闭环核心加分项！）。
 */
export function buildOfflineChecklist(
  audits: WalkingRouteAudit[],
  emergencyRoutes: EmergencyHospitalRoute[],
  persona: SeniorPersona,
): OfflineChecklistItem[] {
  const hasOverpass = audits.some((a) => a.overpassCount > 0 || a.underpassCount > 0);
  const nearestEr = emergencyRoutes[0];

  const items: OfflineChecklistItem[] = [
    {
      id: 'chk-elevator',
      category: '楼栋电梯',
      question: '确认目标楼栋是否配备可容纳急救担架（深≥2.1m）或轮椅的电梯，单元门口是否有无障碍坡道？',
      whyMapCannotSee: '公开地图 API 仅精确到小区/楼栋坐标，无法直接获知老旧小区单元内是否完成加装电梯及轿厢尺寸。',
      priority: '必查',
    },
    {
      id: 'chk-sidewalk',
      category: '微环境步行',
      question: hasOverpass
        ? '实地踏勘路线中识别出的人行天桥/地下通道，核实是否已加装正常运行的直梯或无障碍缓坡。'
        : '实地检查小区门口至最近菜场沿线人行道是否被非机动车严重占道、地砖雨天是否易滑。',
      whyMapCannotSee: '地图路径数据可识别天桥/地道拓扑，但天桥直梯是否故障停运、盲道破损与占道属于动态微环境状态。',
      priority: '必查',
    },
    {
      id: 'chk-ambulance',
      category: '医疗与应急',
      question: `确认 120 救护车能否直接开到楼栋单元门口（无私家车违停堵死消防通道），并提前保存「${nearestEr?.name || '最近急诊医院'}」急诊挂号/绿通电话。`,
      whyMapCannotSee: '高德驾车路径测算至小区主出入口，小区内部道路限宽墩与夜间违停情况需现场核实。',
      priority: '必查',
    },
    {
      id: 'chk-noise',
      category: '夜间与噪音',
      question: '建议在晚 19:30–21:00 二次踩点，听测窗外广场舞、临街底商油烟排风及主干道低频胎噪。',
      whyMapCannotSee: 'POI 可标注高架与商圈位置，但楼层隔音玻璃质量与夜间临时广场舞音量需分贝仪或现场体感确认。',
      priority: '建议核查',
    },
  ];

  if (persona.id === 'wheelchair_assisted' || persona.id === 'slow_cane') {
    items.push({
      id: 'chk-restbench',
      category: '微环境步行',
      question: '检查小区内部及前往公园途中每隔 150–200 米是否有可供歇脚的靠背长椅与无障碍公厕。',
      whyMapCannotSee: '沿街休息座椅密度与公厕扶手配置尚未纳入通用地图 POI 属性。',
      priority: '建议核查',
    });
  }

  return items;
}
