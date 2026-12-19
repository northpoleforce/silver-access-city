import 'dotenv/config';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  runStraightVsRealBenchmark,
  searchPlaces,
} from '../../server/src/spatialEngine.js';
import { generateEvaluationMarkdownReport } from '../../shared/src/reports.js';

const server = new McpServer({ name: 'silver-access-city-amap-mcp', version: '2.0.0' });
const name = z.string().trim().min(2).max(100);
const city = z.string().trim().max(30).optional();
const placeId = z
  .string()
  .uuid()
  .optional()
  .describe('从 silver_find_places 取得的候选令牌，15 分钟内有效，须同时传入对应名称');
const source = z
  .enum(['live', 'demo'])
  .optional()
  .describe('demo 仅取固定示例，live 仅查询高德。省略时按服务端配置选择。');
const personaId = z
  .enum(['active_elder', 'slow_cane', 'wheelchair_assisted', 'cardio_priority'])
  .default('slow_cane');
const profile = { personaId, speed: z.number().min(0.2).max(2).optional() };
const location = { address: name.describe('具体公共小区或出入口名称'), city, source, placeId };
function response(data: unknown) {
  return {
    content: [
      { type: 'text' as const, text: typeof data === 'string' ? data : JSON.stringify(data, null, 2) },
    ],
  };
}
server.tool(
  'silver_find_places',
  '查询同名地点。展示所在区、名称及类别，用户确认后再评估。只用公共地名，不收门牌。',
  {
    query: name,
    city,
  },
  async ({ query, city }) => response({ source: 'live_amap', places: await searchPlaces(query, city) }),
);

server.tool(
  'silver_evaluate_location',
  '生成包含步行、医院车程、天气、现场清单与来源的适老化生活圈报告。',
  {
    ...location,
    ...profile,
  },
  async (args) => response(generateEvaluationMarkdownReport(await evaluateLocation(args))),
);

server.tool(
  'silver_compare_two_locations',
  '按共同路线和同一出行偏好比较两处住址。覆盖不足时保留差异，暂停排名。',
  {
    leftAddress: name,
    rightAddress: name,
    leftPlaceId: placeId,
    rightPlaceId: placeId,
    source,
    ...profile,
  },
  async (args) => {
    const { left, right, headlineInsight, winner, scoreDelta, dimensionDeltas, decisiveDiffs } =
      await compareLocations(args);
    const view = (r: typeof left) => ({
      address: r.queryAddress,
      score: r.overallScore,
      grade: r.grade,
      coverage: r.coverage,
    });
    return response({
      source: left.dataSourceMode,
      headlineInsight,
      winner,
      scoreDelta,
      left: view(left),
      right: view(right),
      dimensionDeltas,
      decisiveDiffs,
    });
  },
);
server.tool(
  'silver_walking_barrier_audit',
  '查看天桥、地下通道、台阶及绕行提示。缺少提示时仍需现场核实。',
  {
    ...location,
    ...profile,
  },
  async (args) => {
    const r = await evaluateLocation(args);
    return response({
      source: r.dataSourceMode,
      routes: r.walkingAudits.map((a) => ({
        targetName: a.targetName,
        straightDistanceMeters: a.straightDistanceMeters,
        walkingDistanceMeters: a.walkingDistanceMeters,
        detourRatio: a.detourRatio,
        elderEquivalentMinutes: a.elderEquivalentMinutes,
        accessStatus: a.accessStatus,
        within15: a.isWithin15MinElderReal,
        overpassCount: a.overpassCount,
        underpassCount: a.underpassCount,
        barriers: a.barriers.map((b) => ({
          label: b.label,
          extraMinutes: b.penaltyMinutes,
          instruction: b.instruction,
        })),
      })),
      notice: r.limitations.slice(0, 2),
    });
  },
);
server.tool(
  'silver_emergency_lifeline_check',
  '仅向普通就医出行提供医院驾车时间。遇急症立即拨当地急救电话，不能据此推断急救响应。',
  location,
  async (args) => {
    const r = await evaluateLocation({ ...args, personaId: 'cardio_priority' });
    return response({
      source: r.dataSourceMode,
      hospitals: r.emergencyRoutes.map(({ name, drivingMinutes, drivingDistanceMeters }) => ({
        name,
        drivingMinutes,
        drivingDistanceMeters,
      })),
      notice: r.limitations.at(-1),
    });
  },
);
server.tool(
  'silver_weather_care_brief',
  '根据实况、预报及路线提示生成出门提醒和家人转发文案。',
  {
    ...location,
    ...profile,
  },
  async (args) => {
    const r = await evaluateLocation(args);
    return response({
      source: r.dataSourceMode,
      weather: r.weatherCare,
      notice: '请复核发布时间和本地预警。',
    });
  },
);
server.tool(
  'silver_community_blindspot_scan',
  '列出 3×3 或 4×4 网格内需要先走访的地方，直线接近度不代表服务缺口。',
  {
    districtAddress: name,
    placeId,
    source,
    gridSize: z.union([z.literal(3), z.literal(4)]).default(3),
  },
  async (args) => {
    const r = await analyzeBlindSpots(args);
    return response({
      source: r.dataSourceMode,
      summary: r.summary,
      notice: '不含人口、实地测量与边界外设施。',
    });
  },
);
server.tool(
  'silver_straight_vs_real_benchmark',
  '用 8 城 35 条固定样例拆分直线、路网和障碍的影响。分歧不能解释为现实误判率。',
  { personaId },
  async ({ personaId }) => response({ source: 'demo', ...runStraightVsRealBenchmark(personaId) }),
);
await server.connect(new StdioServerTransport());
