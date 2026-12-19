export type SeniorPersonaId = 'active_elder' | 'slow_cane' | 'wheelchair_assisted' | 'cardio_priority';

export type PoiCategory =
  | 'hospital_er'
  | 'community_clinic'
  | 'pharmacy'
  | 'fresh_market'
  | 'park'
  | 'elder_care'
  | 'transit'
  | 'noise_source';

export type BarrierType =
  'overpass' | 'underpass' | 'stairs' | 'arterial_crossing' | 'complex_intersection' | 'detour_loop';

export type RiskSeverity = 'low' | 'moderate' | 'high' | 'critical';

export interface GeoPoint {
  lng: number;
  lat: number;
}

export interface ScoreWeights {
  emergency: number; // 普通驾车到医院
  walking: number; // 步行负担
  daily: number; // 日常配套
  park: number; // 休闲绿地
  quiet: number; // 交通环境
}

export interface SeniorPersona {
  id: SeniorPersonaId;
  name: string;
  tagline: string;
  walkingSpeedMps: number; // 老人步行速度 m/s
  maxComfortMinutes: number; // 舒适步行上限(分钟)
  overpassPenaltyMinutes: number; // 单次过天桥等效疲劳分钟
  underpassPenaltyMinutes: number; // 单次走地下通道等效疲劳分钟
  stairsPenaltyMinutes: number; // 台阶惩罚
  wheelchairBlockedByOverpass: boolean;
  defaultWeights: ScoreWeights;
}

export interface BarrierEvent {
  type: BarrierType;
  label: string;
  severity: RiskSeverity;
  instruction: string;
  road: string;
  penaltyMinutes: number;
  kneeStressPoints: number;
  location?: GeoPoint;
}

export interface WalkingStepAudit {
  instruction: string;
  road: string;
  distanceMeters: number;
  standardDurationSec: number;
  action: string;
  assistantAction: string;
  barriers: BarrierEvent[];
}

export interface WalkingRouteAudit {
  targetId: string;
  targetName: string;
  category: PoiCategory;
  targetLocation: GeoPoint;
  straightDistanceMeters: number;
  walkingDistanceMeters: number;
  detourRatio: number; // walking / straight
  standardMinutes: number;
  elderActualMinutes: number; // 按老人步速折算纯行走时长
  barrierPenaltyMinutes: number; // 天桥/地道/主干道阻力等效时长
  elderEquivalentMinutes: number; // 最终适老等效体感分钟
  overpassCount: number;
  underpassCount: number;
  crossingCount: number;
  kneeFriendlyScore: number; // 0-100
  // A lack of hints in a step never certifies a step-free route.
  accessStatus: 'verify_lift' | 'unknown';
  hasGeometry: boolean;
  isWithin15MinStraight: boolean;
  isWithin15MinElderReal: boolean;
  straightLineMisjudged: boolean; // 直线在 1 km 内，模型估时超过 15 分钟或提示轮椅受阻
  barriers: BarrierEvent[];
  polyline: GeoPoint[];
  steps: WalkingStepAudit[];
}

export interface EmergencyHospitalRoute {
  hospitalId: string;
  name: string;
  level: '未核实' | '三甲综合' | '三甲专科' | '二级医院' | '社区急诊';
  address: string;
  location: GeoPoint;
  straightDistanceMeters: number;
  drivingDistanceMeters: number;
  drivingMinutes: number;
  alternativeRouteCount: number; // 路线冗余度
  polyline: GeoPoint[];
}

export interface PoiSummaryItem {
  id: string;
  name: string;
  category: PoiCategory;
  address: string;
  location: GeoPoint;
  straightDistanceMeters: number;
  tel?: string;
  tag?: string;
  open24h?: boolean;
}

export interface WeatherForecastDay {
  date: string;
  week: string;
  dayWeather: string;
  nightWeather: string;
  dayTemp: number;
  nightTemp: number;
  dayWindPower: string;
  riskLevel: RiskSeverity;
  recommendedWindow: string;
  careTip: string;
}

export interface WeatherCareAdvisory {
  city: string;
  adcode: string;
  reportTime: string;
  liveWeather: string;
  liveTemp: number;
  humidity: number;
  windDirection: string;
  windPower: string;
  overallRisk: RiskSeverity;
  stale: boolean;
  alerts: Array<{
    code: string;
    title: string;
    severity: RiskSeverity;
    detail: string;
    action: string;
  }>;
  forecasts: WeatherForecastDay[];
  familyShareCard: string; // 一键发给子女/老人的关怀短文案
}

export interface DimensionBreakdown {
  key: keyof ScoreWeights;
  label: string;
  score: number; // 0-100
  available: boolean;
  weight: number; // normalized percentage 0-100
  weightedContribution: number;
  summary: string;
  metrics: Array<{ label: string; value: string; status: 'good' | 'warn' | 'bad' }>;
}

export interface OfflineChecklistItem {
  id: string;
  category: '楼栋电梯' | '微环境步行' | '医疗与应急' | '夜间与噪音';
  question: string;
  whyMapCannotSee: string;
  priority: '必查' | '建议核查';
}

export interface IsochroneRing {
  minutes: 5 | 10 | 15;
  radiusMetersAvg: number;
  polygon: GeoPoint[];
}

export interface EvaluationResult {
  requestId: string;
  evaluatedAt: string;
  dataSourceMode: 'live_amap' | 'demo';
  queryAddress: string;
  formattedAddress: string;
  city: string;
  district: string;
  adcode: string;
  location: GeoPoint;
  persona: SeniorPersona;
  weights: ScoreWeights;
  overallScore: number | null;
  grade: 'S' | 'A' | 'B' | 'C' | 'D' | '—';
  gradeLabel: string;
  headlineVerdict: string;
  keyStrengths: string[];
  keyWarnings: string[];
  dimensions: DimensionBreakdown[];
  walkingAudits: WalkingRouteAudit[];
  emergencyRoutes: EmergencyHospitalRoute[];
  pois: PoiSummaryItem[];
  isochrones: IsochroneRing[];
  weatherCare: WeatherCareAdvisory | null;
  evidence: AmapApiCallLog[];
  missing: string[];
  coverage: 'full' | 'partial' | 'insufficient';
  sourcePlaceId?: string;
  offlineChecklist: OfflineChecklistItem[];
  limitations: string[];
  amapCallIds: string[];
}

export interface CompareResult {
  left: EvaluationResult;
  right: EvaluationResult;
  winner: 'left' | 'right' | 'tie' | 'incomparable';
  scoreDelta: number | null;
  headlineInsight: string;
  dimensionDeltas: Array<{
    key: keyof ScoreWeights;
    label: string;
    leftScore: number;
    rightScore: number;
    delta: number;
    winner: 'left' | 'right' | 'tie';
  }>;
  decisiveDiffs: string[];
}

export interface BlindSpotCell {
  cellId: string;
  row: number;
  col: number;
  center: GeoPoint;
  label: string;
  overallScore: number | null;
  emergencyScore: number;
  marketScore: number;
  pharmacyScore: number;
  elderCareScore: number;
  missingCategories: string[];
  deficitCategory: '医院' | '生鲜买菜' | '药店' | '养老服务' | '综合均衡' | '待调查';
  priority: '高优补盲' | '中优补盲' | '覆盖良好' | '待调查';
}

export interface BlindSpotAnalysisResult {
  districtName: string;
  city: string;
  center: GeoPoint;
  gridSize: number;
  cellSpacingMeters: number;
  dataSourceMode: 'live_amap' | 'demo';
  cells: BlindSpotCell[];
  summary: {
    highPriorityCount: number;
    moderatePriorityCount: number;
    wellCoveredCount: number;
    unscoredCount: number;
    avgScore: number | null;
    topRecommendations: Array<{
      rank: number;
      targetCellId: string;
      location: GeoPoint;
      recommendedFacility: string;
      reason: string;
    }>;
  };
}

export interface BenchmarkCase {
  caseId: string;
  city: string;
  neighborhood: string;
  poiName: string;
  category: PoiCategory;
  straightDistanceMeters: number;
  walkingDistanceMeters: number;
  detourRatio: number;
  overpassCount: number;
  underpassCount: number;
  straightMinutesAssumed: number; // 同画像步速
  sameSpeedPass: boolean;
  routeOnlyMinutes: number;
  frictionMinutes: number;
  elderEquivalentMinutes: number; // 样例路径 + 假设阻力
  straightPass15Min: boolean;
  elderRealPass15Min: boolean;
  misjudged: boolean;
  errorMinutes: number;
}

export interface BenchmarkSummary {
  generatedAt: string;
  personaId: SeniorPersonaId;
  totalRoutesEvaluated: number;
  citiesCovered: string[];
  straightPassCount: number;
  elderRealPassCount: number;
  misjudgedCount: number;
  sameSpeedPassCount: number;
  sameSpeedGapCount: number;
  routeOnlyPassCount: number;
  disagreementPct: number; // 分母为 1 km 内的样例数
  avgDetourRatio: number;
  avgErrorMinutes: number;
  maxErrorMinutes: number;
  overpassInvolvedPct: number;
  cases: BenchmarkCase[];
}

export interface AmapApiCallLog {
  id: string;
  timestamp: string;
  endpoint: string;
  toolName: string;
  mode: 'live_amap' | 'demo';
  params: Record<string, string | number | boolean>;
  status: 'ok' | 'error' | 'fallback';
  latencyMs: number;
  resultCount: number;
  summary: string;
}

export interface AgentToolTrace {
  toolName: string;
  amapCapabilities: string[];
  inputSummary: string;
  outputSummary: string;
  durationMs: number;
}

export interface AgentChatResponse {
  reply: string;
  intent:
    | 'evaluate'
    | 'compare'
    | 'weather'
    | 'blindspot'
    | 'methodology'
    | 'general'
    | 'emergency'
    | 'route'
    | 'checklist'
    | 'calculator';
  engineMode: 'deterministic_spatial_agent';
  traces: AgentToolTrace[];
  context?: EvaluationResult;
  routeTarget?: string;
  restMinutes?: number;
  selection?: { left: EvaluationResult; right: EvaluationResult };
  attachedEvaluation?: EvaluationResult;
  attachedComparison?: CompareResult;
  attachedGrid?: BlindSpotAnalysisResult;
  suggestedFollowUps: string[];
}

export interface PlaceCandidate {
  placeId: string;
  name: string;
  district: string;
  address: string;
  kind: string;
}
export type Source = 'live' | 'demo';
export interface Visit {
  answer: 'pass' | 'issue';
  note?: string;
}
export interface WalkObservation {
  minutes: number | null; // null explicitly records a route that could not be completed.
  reference: number;
  speed: number;
  recordedAt: string;
}
export interface VisitRecord {
  checks?: Record<string, Visit>;
  walks?: Record<string, WalkObservation>;
}

export type LookupProgress = {
  facilities: number;
  walks: number;
  weather: boolean;
  hospitals: boolean;
};
export type LookupFrame =
  | { type: 'progress'; progress: LookupProgress }
  | { type: 'done'; result: EvaluationResult }
  | { type: 'error'; error: string; code: string };
