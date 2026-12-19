import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { CITY_PRESETS } from '../../shared/src/presets.js';
import { INSTITUTION_SCENARIOS, SENIOR_PERSONAS } from '../../shared/src/scoring.js';
import type { SeniorPersonaId } from '../../shared/src/types.js';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  runStraightVsRealBenchmark,
} from './spatialEngine.js';
import { runCareAgent } from './careAgent.js';
import { auditLogger } from './auditLogger.js';
import { AmapWebClient } from './amapClient.js';
import {
  generateCompareMarkdownReport,
  generateEvaluationMarkdownReport,
} from './reportGenerator.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const WeightsSchema = z
  .object({
    emergency: z.number().min(0).max(100),
    walking: z.number().min(0).max(100),
    daily: z.number().min(0).max(100),
    park: z.number().min(0).max(100),
    quiet: z.number().min(0).max(100),
  })
  .partial();

const PersonaEnum = z.enum([
  'active_elder',
  'slow_cane',
  'wheelchair_assisted',
  'cardio_priority',
]);

const EvaluateSchema = z.object({
  address: z.string().trim().min(2, '请输入有效的地址或小区名称').max(120),
  city: z.string().trim().max(40).optional(),
  personaId: PersonaEnum.optional(),
  customWeights: WeightsSchema.optional(),
});

const CompareSchema = z.object({
  leftAddress: z.string().trim().min(2).max(120),
  rightAddress: z.string().trim().min(2).max(120),
  leftCity: z.string().trim().max(40).optional(),
  rightCity: z.string().trim().max(40).optional(),
  personaId: PersonaEnum.optional(),
  customWeights: WeightsSchema.optional(),
});

const BlindSpotSchema = z.object({
  districtAddress: z.string().trim().min(2).max(120),
  city: z.string().trim().max(40).optional(),
  gridSize: z.union([z.literal(3), z.literal(4)]).optional(),
});

const ChatSchema = z.object({
  message: z.string().trim().min(1).max(600),
  personaId: PersonaEnum.optional(),
  currentEvaluation: z.any().optional(),
});

function getHeaderKey(req: express.Request, name: string): string | undefined {
  const val = req.header(name);
  return val && val.trim().length > 0 ? val.trim() : undefined;
}

export function createApp() {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'silver-access-city',
      liveAmapConfigured: Boolean(process.env.AMAP_WEB_KEY && process.env.AMAP_WEB_KEY.trim().length >= 16),
      amapJsConfigured: Boolean(process.env.AMAP_JS_KEY && process.env.AMAP_JS_KEY.trim().length >= 16),
      llmConfigured: Boolean(process.env.LLM_API_KEY && process.env.LLM_API_KEY.trim().length >= 10),
      amapJsKey: process.env.AMAP_JS_KEY || '',
      amapJsSecurityCode: process.env.AMAP_JS_SECURITY_CODE || '',
    });
  });

  app.get('/api/meta', (_req, res) => {
    res.json({
      personas: Object.values(SENIOR_PERSONAS),
      scenarios: Object.values(INSTITUTION_SCENARIOS),
      presets: CITY_PRESETS.map((p) => ({
        id: p.id,
        queryAddress: p.queryAddress,
        city: p.city,
        district: p.district,
        description: p.description,
      })),
    });
  });

  app.get('/api/tips', async (req, res) => {
    const keywords = String(req.query.keywords || '').trim();
    const city = String(req.query.city || '').trim() || undefined;
    if (!keywords) {
      return res.json({ tips: [] });
    }
    const key = getHeaderKey(req, 'x-amap-web-key') || process.env.AMAP_WEB_KEY || '';
    const client = new AmapWebClient(key);
    if (client.isConfigured) {
      try {
        const tips = await client.inputTips(keywords, city);
        return res.json({ tips });
      } catch {
        // fall through to preset search
      }
    }
    const tips = CITY_PRESETS.filter(
      (p) =>
        p.queryAddress.includes(keywords) ||
        p.city.includes(keywords) ||
        p.keywords.some((k) => k.includes(keywords)),
    ).map((p) => ({
      name: p.queryAddress,
      district: `${p.city}${p.district}`,
      address: p.formattedAddress,
    }));
    return res.json({ tips });
  });

  app.post('/api/evaluate', async (req, res) => {
    const parsed = EvaluateSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || '请求参数无效' });
    }
    try {
      const result = await evaluateLocation({
        ...parsed.data,
        amapWebKey: getHeaderKey(req, 'x-amap-web-key'),
      });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : '空间评估失败',
      });
    }
  });

  app.post('/api/compare', async (req, res) => {
    const parsed = CompareSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || '对比参数无效' });
    }
    try {
      const result = await compareLocations({
        ...parsed.data,
        amapWebKey: getHeaderKey(req, 'x-amap-web-key'),
      });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : '双选址对比失败',
      });
    }
  });

  app.post('/api/blindspot', async (req, res) => {
    const parsed = BlindSpotSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || '补盲参数无效' });
    }
    try {
      const result = await analyzeBlindSpots({
        ...parsed.data,
        amapWebKey: getHeaderKey(req, 'x-amap-web-key'),
      });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : '社区网格补盲失败',
      });
    }
  });

  app.get('/api/benchmark', (req, res) => {
    const personaRaw = String(req.query.personaId || 'slow_cane');
    const valid = PersonaEnum.safeParse(personaRaw);
    const personaId: SeniorPersonaId = valid.success ? valid.data : 'slow_cane';
    const summary = runStraightVsRealBenchmark(personaId);
    res.json(summary);
  });

  app.post('/api/agent/chat', async (req, res) => {
    const parsed = ChatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.issues[0]?.message || '对话内容不能为空' });
    }
    try {
      const result = await runCareAgent({
        message: parsed.data.message,
        personaId: parsed.data.personaId,
        currentEvaluation: parsed.data.currentEvaluation,
        amapWebKey: getHeaderKey(req, 'x-amap-web-key'),
        llmApiKey: getHeaderKey(req, 'x-llm-api-key'),
        llmBaseUrl: getHeaderKey(req, 'x-llm-base-url'),
        llmModel: getHeaderKey(req, 'x-llm-model'),
      });
      return res.json(result);
    } catch (err) {
      return res.status(500).json({
        error: err instanceof Error ? err.message : '康养护航 Agent 执行失败',
      });
    }
  });

  app.post('/api/report/markdown', (req, res) => {
    if (req.body?.type === 'compare' && req.body?.data) {
      const md = generateCompareMarkdownReport(req.body.data);
      return res.json({ markdown: md });
    }
    if (req.body?.data) {
      const md = generateEvaluationMarkdownReport(req.body.data);
      return res.json({ markdown: md });
    }
    return res.status(400).json({ error: '缺少报告数据' });
  });

  app.get('/api/audit-logs', (req, res) => {
    const limit = Number(req.query.limit) || 60;
    res.json({
      summary: auditLogger.getSummary(),
      logs: auditLogger.list(limit),
    });
  });

  app.get('/api/audit-logs/export', (_req, res) => {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.send(auditLogger.exportMarkdown());
  });

  app.post('/api/audit-logs/clear', (_req, res) => {
    auditLogger.clear();
    res.json({ ok: true });
  });

  // Serve production client build if present
  const clientDist = path.resolve(__dirname, '../../../dist/client');
  const altClientDist = path.resolve(process.cwd(), 'dist/client');
  const staticDir = fs.existsSync(clientDist)
    ? clientDist
    : fs.existsSync(altClientDist)
      ? altClientDist
      : null;

  if (staticDir) {
    app.use(express.static(staticDir));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  return app;
}

const isDirectRun =
  process.argv[1] &&
  (process.argv[1].endsWith('server/src/index.ts') ||
    process.argv[1].endsWith('server/src/index.js'));

if (isDirectRun) {
  const port = Number(process.env.PORT) || 3001;
  const app = createApp();
  app.listen(port, () => {
    console.log(`[SilverAccess City] Spatial API Server running at http://localhost:${port}`);
    console.log(
      `[SilverAccess City] Mode: ${
        process.env.AMAP_WEB_KEY ? 'LIVE AMAP WEB SERVICE' : 'VERIFIED 8-CITY SANDBOX (configure AMAP_WEB_KEY to enable live calls)'
      }`,
    );
  });
}
