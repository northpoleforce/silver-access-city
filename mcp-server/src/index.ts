import 'dotenv/config';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  runStraightVsRealBenchmark,
} from '../../server/src/spatialEngine.js';
import { generateEvaluationMarkdownReport } from '../../shared/src/reports.js';

const PersonaSchema = z
  .enum(['active_elder', 'slow_cane', 'wheelchair_assisted', 'cardio_priority'])
  .default('slow_cane');

const server = new McpServer({
  name: 'silver-access-city-amap-mcp',
  version: '2.0.0',
});

server.tool(
  'silver_evaluate_location',
  '基于高德空间智能评估指定小区/养老院的适老化 15 分钟生活圈综合得分、步行天桥阻力、普通驾车到医院的时间与天气护航建议',
  {
    address: z.string().describe('小区、养老院或具体街道地址，例如：杭州市西湖区翠苑一区'),
    city: z.string().optional().describe('可选城市名称，例如：杭州市'),
    personaId: PersonaSchema.describe(
      '长辈画像：active_elder | slow_cane | wheelchair_assisted | cardio_priority',
    ),
  },
  async ({ address, city, personaId }) => {
    const result = await evaluateLocation({ address, city, personaId });
    return {
      content: [
        {
          type: 'text',
          text: generateEvaluationMarkdownReport(result),
        },
      ],
    };
  },
);

server.tool(
  'silver_compare_two_locations',
  '对比两处候选小区或康养项目的适老化五维空间指标，输出决定性差距（天桥数、医院车程、买菜步行体感）',
  {
    leftAddress: z.string().describe('方案 A 地址'),
    rightAddress: z.string().describe('方案 B 地址'),
    personaId: PersonaSchema,
  },
  async ({ leftAddress, rightAddress, personaId }) => {
    const cmp = await compareLocations({ leftAddress, rightAddress, personaId });
    const summary = {
      source: cmp.left.dataSourceMode,
      headlineInsight: cmp.headlineInsight,
      winner: cmp.winner,
      scoreDelta: cmp.scoreDelta,
      left: {
        address: cmp.left.queryAddress,
        score: cmp.left.coverage === 'insufficient' ? null : cmp.left.overallScore,
        grade: cmp.left.grade,
      },
      right: {
        address: cmp.right.queryAddress,
        score: cmp.right.coverage === 'insufficient' ? null : cmp.right.overallScore,
        grade: cmp.right.grade,
      },
      dimensionDeltas: cmp.dimensionDeltas,
      decisiveDiffs: cmp.decisiveDiffs,
    };
    return {
      content: [{ type: 'text', text: JSON.stringify(summary, null, 2) }],
    };
  },
);

server.tool(
  'silver_walking_barrier_audit',
  '专项审计候选小区周边日常高频路线中的人行天桥、地下通道、台阶与绕行陷阱（直线距离误判检测）',
  {
    address: z.string().describe('目标地址'),
    personaId: PersonaSchema,
  },
  async ({ address, personaId }) => {
    const res = await evaluateLocation({ address, personaId });
    const payload = res.walkingAudits.map((w) => ({
      targetName: w.targetName,
      straightDistanceMeters: w.straightDistanceMeters,
      walkingDistanceMeters: w.walkingDistanceMeters,
      detourRatio: w.detourRatio,
      overpassCount: w.overpassCount,
      underpassCount: w.underpassCount,
      elderEquivalentMinutes: w.elderEquivalentMinutes,
      kneeFriendlyScore: w.kneeFriendlyScore,
      accessStatus: w.accessStatus,
      straightLineMisjudged: w.straightLineMisjudged,
      barriers: w.barriers.map((b) => `${b.label}(+${b.penaltyMinutes}分钟): ${b.instruction}`),
    }));
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            { source: res.dataSourceMode, routes: payload, notice: '仍需核实电梯及通行条件' },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  'silver_emergency_lifeline_check',
  '评估至候选医院的普通驾车时间，不能推断急救响应，急症请立即拨打当地急救电话',
  {
    address: z.string().describe('目标地址'),
    city: z.string().optional(),
  },
  async ({ address, city }) => {
    const res = await evaluateLocation({ address, city, personaId: 'cardio_priority' });
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              source: res.dataSourceMode,
              hospitals: res.emergencyRoutes,
              notice: '普通驾车时间，不代表急救响应',
            },
            null,
            2,
          ),
        },
      ],
    };
  },
);

server.tool(
  'silver_weather_care_brief',
  '结合高德实时气象预报与小区实际空间阻力，生成针对长辈的防滑/防寒/防暑出行窗口与子女关怀文案',
  {
    address: z.string().describe('目标地址'),
    personaId: PersonaSchema,
  },
  async ({ address, personaId }) => {
    const res = await evaluateLocation({ address, personaId });
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ source: res.dataSourceMode, weather: res.weatherCare }, null, 2),
        },
      ],
    };
  },
);

server.tool(
  'silver_community_blindspot_scan',
  '面向民政/街道办进行 3x3 或 4x4 社区网格适老服务补盲扫描，输出供实地调查的直线距离线索',
  {
    districtAddress: z.string().describe('街道或片区中心地址'),
    gridSize: z.union([z.literal(3), z.literal(4)]).default(3),
  },
  async ({ districtAddress, gridSize }) => {
    const res = await analyzeBlindSpots({ districtAddress, gridSize });
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify({ source: res.dataSourceMode, summary: res.summary }, null, 2),
        },
      ],
    };
  },
);

server.tool(
  'silver_straight_vs_real_benchmark',
  '运行 8 城 35 条固定示例，展示 1km 阈值、同步速直线与路径估算分歧，不代表实测准确率',
  {
    personaId: PersonaSchema,
  },
  async ({ personaId }) => {
    const res = runStraightVsRealBenchmark(personaId);
    return {
      content: [{ type: 'text', text: JSON.stringify(res, null, 2) }],
    };
  },
);

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error('[silver-access-city-mcp] fatal error:', err);
  process.exit(1);
});
