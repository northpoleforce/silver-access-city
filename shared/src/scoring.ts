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
    name: '轻松步行',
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
    name: '慢行拄杖',
    tagline: '优先考虑较短的买菜配药路线，尽量减少上下台阶',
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
    name: '轮椅助行',
    tagline: '关注台阶与电梯，通行情况需要另外确认',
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
    name: '就医优先',
    tagline: '更关注医院的普通驾车时间、天气变化和周围环境',
    walkingSpeedMps: 0.72,
    maxComfortMinutes: 15,
    overpassPenaltyMinutes: 5.0,
    underpassPenaltyMinutes: 4.5,
    stairsPenaltyMinutes: 3.5,
    wheelchairBlockedByOverpass: false,
    defaultWeights: { emergency: 42, walking: 20, daily: 18, park: 8, quiet: 12 },
    chronicFocus: ['医院车程', '极端温差血压预警', '低噪音安静睡眠'],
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

export const dimensionLabels = {
  emergency: '医院车程',
  walking: '步行负担',
  daily: '日常配套',
  park: '休闲绿地',
  quiet: '交通环境',
} as const;
export const dimensionKeys = Object.keys(dimensionLabels) as (keyof ScoreWeights)[];
export const poiLabels = {
  fresh_market: '买菜',
  pharmacy: '买药',
  community_clinic: '社区医疗',
  elder_care: '养老服务',
  park: '散步',
  transit: '公交地铁',
  noise_source: '交通干扰',
  hospital_er: '医院',
} as const;
export const walkCategories = [
  'fresh_market',
  'pharmacy',
  'community_clinic',
  'elder_care',
  'park',
] as const;

export function normalizeWeights(weights: ScoreWeights): ScoreWeights {
  const parts = dimensionKeys.map((k) => Math.max(0, Number.isFinite(weights[k]) ? weights[k] : 0));
  const total = parts.reduce((a, b) => a + b, 0);
  if (!total) return { ...SENIOR_PERSONAS.slow_cane.defaultWeights };
  const exact = parts.map((n) => (100 * n) / total);
  const rounded = exact.map(Math.floor);
  const order = exact
    .map((v, i) => ({ i, fraction: v - rounded[i] }))
    .sort((a, b) => b.fraction - a.fraction);
  const remainder = 100 - rounded.reduce((a, b) => a + b, 0);
  for (const { i } of order.slice(0, remainder)) rounded[i]++;
  return Object.fromEntries(dimensionKeys.map((k, i) => [k, rounded[i]])) as unknown as ScoreWeights;
}

function clamp(n: number) {
  return Math.round(Math.min(100, Math.max(0, n)));
}
function mean(nums: number[]) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}
export function computeGrade(score: number) {
  const grade = score >= 88 ? 'S' : score >= 76 ? 'A' : score >= 64 ? 'B' : score >= 50 ? 'C' : 'D';
  return {
    grade: grade as 'S' | 'A' | 'B' | 'C' | 'D',
    label: { S: '配套较便利', A: '大多便利', B: '有些不便', C: '多处需核实', D: '出行负担较大' }[grade],
  } as const;
}

export function computeCompositeScore(params: {
  emergencyRoutes: EmergencyHospitalRoute[];
  walkingAudits: WalkingRouteAudit[];
  pois: PoiSummaryItem[];
  persona: SeniorPersona;
  customWeights?: Partial<ScoreWeights>;
  missing?: string[];
}) {
  const { walkingAudits: routes, emergencyRoutes: hospitals, pois, persona, missing = [] } = params;
  const best = [...hospitals].sort((a, b) => a.drivingMinutes - b.drivingMinutes)[0];
  const relevant = routes.filter((r) =>
    ['fresh_market', 'pharmacy', 'community_clinic', 'elder_care'].includes(r.category),
  );
  const park = routes.find((r) => r.category === 'park');
  const transit = pois
    .filter((p) => p.category === 'transit')
    .sort((a, b) => a.straightDistanceMeters - b.straightDistanceMeters)[0];
  const noise = pois.filter((p) => p.category === 'noise_source' && p.straightDistanceMeters <= 400);
  const needsLift = routes.filter((r) => r.accessStatus === 'verify_lift');
  const value = (r: WalkingRouteAudit) =>
    persona.wheelchairBlockedByOverpass && r.accessStatus === 'verify_lift'
      ? 0
      : clamp(100 - r.elderEquivalentMinutes * 3);
  const reached = routes.filter((r) => r.isWithin15MinElderReal);
  const detail: Record<keyof ScoreWeights, [number, boolean, string]> = {
    emergency: [
      best ? clamp(100 - best.drivingMinutes * 3) : 0,
      !!best,
      best
        ? `到${best.name}普通驾车约 ${best.drivingMinutes} 分钟。需另查急诊开放情况。`
        : '没有可比较的医院车程。',
    ],
    walking: [
      clamp(
        mean(
          routes.map((r) =>
            persona.wheelchairBlockedByOverpass && r.accessStatus === 'verify_lift'
              ? 0
              : r.kneeFriendlyScore,
          ),
        ),
      ),
      !!routes.length,
      `${routes.length} 条路线中，${needsLift.length} 条提示天桥、地道或台阶。未识别到障碍也需现场确认。`,
    ],
    daily: [
      clamp(mean(relevant.map(value))),
      !!relevant.length,
      `已计算 ${relevant.length}/4 类日常目的地，${relevant.filter((r) => r.isWithin15MinElderReal).length} 类在 15 分钟内。`,
    ],
    park: [
      park ? value(park) : 0,
      !!park,
      park
        ? `到${park.targetName}约 ${park.elderEquivalentMinutes} 分钟，座椅和公厕需实地查看。`
        : '没有公园路线。',
    ],
    quiet: [
      clamp((transit ? 100 - transit.straightDistanceMeters / 12 : 50) - noise.length * 12),
      !!transit && !missing.includes('noise_source') && !missing.includes('transit'),
      `${transit ? `最近公交或地铁站直线 ${transit.straightDistanceMeters} 米` : '未取得公交站点'}，400 米内检索到 ${noise.length} 个交通干扰点。未测量噪声。`,
    ],
  };
  const requested = { ...persona.defaultWeights, ...params.customWeights };
  const mask = (weights: ScoreWeights) =>
    Object.fromEntries(
      dimensionKeys.map((k) => [k, detail[k][1] ? weights[k] : 0]),
    ) as unknown as ScoreWeights;
  const masked = mask(requested);
  const weightSet = dimensionKeys.some((k) => masked[k] > 0) ? masked : mask(persona.defaultWeights);
  const weights = dimensionKeys.some((k) => weightSet[k] > 0) ? normalizeWeights(weightSet) : weightSet;
  const dimensions = dimensionKeys.map((key): DimensionBreakdown => {
    const [score, available, summary] = detail[key];
    return {
      key,
      label: dimensionLabels[key],
      score,
      available,
      weight: weights[key],
      weightedContribution: Number(((score * weights[key]) / 100).toFixed(2)),
      summary,
      metrics: [],
    };
  });
  const observed = dimensions.filter((d) => d.available);
  const coverage =
    routes.length < 2 || relevant.length === 0 || !best || observed.length < 3
      ? ('insufficient' as const)
      : observed.length < 5 || routes.length < 5 || missing.some((key) => key !== 'weather')
        ? ('partial' as const)
        : ('full' as const);
  const overallScore = clamp(dimensions.reduce((sum, d) => sum + d.weightedContribution, 0));
  const { grade, label } = computeGrade(overallScore);
  const keyStrengths = observed.filter((d) => d.score >= 78).map((d) => d.summary);
  const keyWarnings = observed.filter((d) => d.score < 60).map((d) => d.summary);
  if (needsLift.length)
    keyWarnings.unshift(`去${needsLift[0].targetName}前，先确认有无可用的电梯、坡道或平层替代路线。`);
  if (coverage !== 'full') keyWarnings.unshift('部分资料未取得，缺项不按零分处理。');
  const headlineVerdict =
    `${routes.length} 条已查路线中，${reached.length} 条估计在 15 分钟内。` +
    (needsLift.length
      ? `其中需核实高差的路线共 ${needsLift.length} 条。`
      : '请现场确认出入口、台阶和路面。');
  return {
    weights,
    overallScore,
    grade: coverage === 'insufficient' ? ('—' as const) : grade,
    gradeLabel: coverage === 'insufficient' ? '资料不足' : label,
    coverage,
    dimensions,
    headlineVerdict,
    keyStrengths,
    keyWarnings,
  };
}

// A speed-only reference radius. No interpolation of road network reachability.
export function buildIsochroneRings(origin: GeoPoint, persona: SeniorPersona): IsochroneRing[] {
  return ([5, 10, 15] as const).map((minutes) => {
    const radiusMetersAvg = Math.round(persona.walkingSpeedMps * minutes * 60);
    return {
      minutes,
      radiusMetersAvg,
      polygon: Array.from({ length: 48 }, (_, i) => ({
        lng:
          origin.lng +
          (radiusMetersAvg * Math.cos((i * Math.PI) / 24)) /
            (111320 * Math.cos((origin.lat * Math.PI) / 180)),
        lat: origin.lat + (radiusMetersAvg * Math.sin((i * Math.PI) / 24)) / 111320,
      })),
    };
  });
}

export function buildOfflineChecklist(
  routes: WalkingRouteAudit[],
  hospitals: EmergencyHospitalRoute[],
  persona: SeniorPersona,
): OfflineChecklistItem[] {
  const lift = routes.find((r) => r.accessStatus === 'verify_lift');
  return [
    {
      id: 'entrance',
      category: '楼栋电梯',
      priority: '必查',
      question: '从小区门口到家门能全程不爬台阶吗？',
      whyMapCannotSee: '试走坡道，检查门槛、电梯门宽和轿厢空间。',
    },
    {
      id: 'crossing',
      category: '微环境步行',
      priority: '必查',
      question: lift
        ? `去${lift.targetName}的路上，有能用的电梯或平层绕行路线吗？`
        : '沿途的路口好过吗？',
      whyMapCannotSee: '在常出门的时间试走，确认绿灯时长、路缘高度和非机动车占道情况。',
    },
    {
      id: 'health',
      category: '医疗与应急',
      priority: '必查',
      question: '楼栋入口容易找到，车辆能靠近吗？',
      whyMapCannotSee: hospitals.length
        ? '与物业核实消防通道，向医院确认急诊入口和开放时间。'
        : '确认就医地点与接送安排，紧急情况在中国大陆请拨 120。',
    },
    {
      id: 'rest',
      category: '微环境步行',
      priority: persona.id === 'active_elder' ? '建议核查' : '必查',
      question: '去买菜或取药的路上有休息处吗？',
      whyMapCannotSee: '找能坐下歇脚的长椅、遮雨处和可用的无障碍厕所。',
    },
    {
      id: 'night',
      category: '夜间与噪音',
      priority: '建议核查',
      question: '天黑后，沿路照明足够、家里安静吗？',
      whyMapCannotSee: '晚上再走一次，进屋开窗听交通和商铺的声音。',
    },
  ];
}
