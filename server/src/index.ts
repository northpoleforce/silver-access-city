import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { CITY_PRESETS } from '../../shared/src/presets.js';
import { SENIOR_PERSONAS } from '../../shared/src/scoring.js';
import {
  generateEvaluationMarkdownReport,
  generateCompareMarkdownReport,
} from '../../shared/src/reports.js';
import { compareResults, reprofile } from '../../shared/src/analysis.js';
import { urgent, locationWarning } from '../../shared/src/safety.js';
import { runCareAgent } from '../../shared/src/careAgent.js';
import { AmapWebClient } from './amapClient.js';
import type { LookupFrame } from '../../shared/src/types.js';
import { ServiceError } from './errors.js';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  getResult,
  getStaticMap,
  runStraightVsRealBenchmark,
  searchPlaces,
} from './spatialEngine.js';

const address = z
  .string()
  .trim()
  .min(2)
  .max(100)
  .regex(/^[^\p{Cc}<>]*$/u)
  .refine((v) => !locationWarning(v));
const city = z
  .string()
  .trim()
  .max(30)
  .refine((v) => !locationWarning(v))
  .optional();
const uuid = z.string().uuid();
const persona = z.enum(['active_elder', 'slow_cane', 'wheelchair_assisted', 'cardio_priority']);
const weight = z.number().finite().min(0).max(100);
const profile = {
  personaId: persona.optional(),
  speed: z.number().min(0.2).max(2).optional(),
  customWeights: z
    .object({ emergency: weight, walking: weight, daily: weight, park: weight, quiet: weight })
    .partial()
    .strict()
    .optional(),
};
const source = z.enum(['demo', 'live']).optional();
const evaluation = z.object({ ...profile, address, city, source, placeId: uuid.optional() }).strict();
const compare = z
  .object({
    ...profile,
    leftAddress: address,
    rightAddress: address,
    leftCity: city,
    rightCity: city,
    source,
    leftPlaceId: uuid.optional(),
    rightPlaceId: uuid.optional(),
  })
  .strict();
const grid = z
  .object({
    ...profile,
    districtAddress: address,
    city,
    gridSize: z.union([z.literal(3), z.literal(4)]).optional(),
    source,
    placeId: uuid.optional(),
  })
  .strict();
const chat = z
  .object({
    ...profile,
    message: z.string().trim().min(1).max(500),
    requestId: uuid.optional(),
    otherId: uuid.optional(),
  })
  .strict();
const report = z.object({ ...profile, requestId: uuid, otherId: uuid.optional() }).strict();

export function createApp() {
  const app = express();
  const revisionFile = path.resolve('dist/server/REVISION');
  const revision = fs.existsSync(revisionFile) ? fs.readFileSync(revisionFile, 'utf8').trim() : '';
  app.disable('x-powered-by');
  if (process.env.TRUST_LOCAL_PROXY === '1') app.set('trust proxy', 'loopback');
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          connectSrc: ["'self'"],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          frameAncestors: ["'none'"],
          formAction: ["'self'"],
          upgradeInsecureRequests: null,
        },
      },
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (
      req.method === 'POST' &&
      (!req.is('application/json') || req.get('sec-fetch-site') === 'cross-site')
    ) {
      res.status(415).json({ error: '请从本站提交有效的查询。' });
      return;
    }
    next();
  });
  app.get('/api/health', (_req, res) =>
    res.json({
      status: 'ok',
      service: 'silver-access-city',
      version: '2.0.0',
      revision: /^[a-f0-9]{7,40}$/.test(revision) ? revision : null,
      liveAmapConfigured: new AmapWebClient().isConfigured,
    }),
  );
  const limit = (n: number) =>
    rateLimit({
      windowMs: 60_000,
      limit: n,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      message: { error: '操作比较频繁，请稍等一分钟。', code: 'LIMIT' },
    });
  app.use('/api', limit(120), express.json({ limit: '16kb' }));
  app.get('/api/meta', (_req, res) =>
    res.json({
      live: new AmapWebClient().isConfigured,
      personas: Object.values(SENIOR_PERSONAS),
      presets: CITY_PRESETS.map(({ id, queryAddress, city, district }) => ({
        id,
        queryAddress,
        city,
        district,
      })),
    }),
  );
  const queries = limit(20);
  const live = limit(7);
  const liveOnly: express.RequestHandler = (req, res, next) => {
    if (req.body?.source === 'demo' || !new AmapWebClient().isConfigured) return next();
    return live(req, res, next);
  };
  app.post('/api/places', queries, async (req, res) => {
    const data = z.object({ query: address, city }).strict().parse(req.body);
    res.json({ places: await searchPlaces(data.query, data.city) });
  });
  app.post('/api/evaluate', liveOnly, async (req, res) => {
    const data = evaluation.parse(req.body);
    if (req.get('accept') !== 'application/x-ndjson' || data.source !== 'live' || !data.placeId)
      return res.json(await evaluateLocation(data));
    // The regular JSON contract remains available to CLI / other API consumers.
    res.set({
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'X-Accel-Buffering': 'no',
      'Cache-Control': 'private, no-store, no-transform',
    });
    const write = (frame: LookupFrame) => {
      if (!res.destroyed && !res.writableEnded) res.write(JSON.stringify(frame) + '\n');
    };
    try {
      const result = await evaluateLocation({
        ...data,
        progress: (progress) => write({ type: 'progress', progress }),
      });
      write({ type: 'done', result });
    } catch (error) {
      if (error instanceof ServiceError)
        write({ type: 'error', code: error.code, error: error.message });
      else write({ type: 'error', code: 'FAILED', error: '本次查询未完成，请重试。' });
    }
    res.end();
  });
  app.get('/api/map/:id/:index', limit(32), async (req, res) => {
    const { id, index } = z
      .object({ id: uuid, index: z.coerce.number().int().min(0).max(4) })
      .parse(req.params);
    const bytes = await getStaticMap(id, index);
    res.type('image/png').send(Buffer.from(bytes));
  });
  app.post('/api/compare', liveOnly, async (req, res) =>
    res.json(await compareLocations(compare.parse(req.body))),
  );
  app.post('/api/blindspot', liveOnly, async (req, res) =>
    res.json(await analyzeBlindSpots(grid.parse(req.body))),
  );
  app.get('/api/benchmark', (req, res) => {
    res.json(runStraightVsRealBenchmark(persona.default('slow_cane').parse(req.query.personaId)));
  });
  app.post('/api/agent/chat', async (req, res) => {
    const data = chat.parse(req.body);
    if (urgent(data.message)) return res.json(await runCareAgent({ message: data.message }));
    res.json(
      await runCareAgent({
        ...data,
        currentEvaluation: data.requestId ? getResult(data.requestId) : undefined,
        comparisonTarget: data.otherId ? getResult(data.otherId) : undefined,
      }),
    );
  });
  app.post('/api/report/markdown', (req, res) => {
    const data = report.parse(req.body);
    const read = (id: string) => {
      const r = getResult(id);
      return reprofile(
        r,
        data.personaId ?? r.persona.id,
        data.customWeights ?? r.weights,
        data.speed ?? r.persona.walkingSpeedMps,
      );
    };
    const first = read(data.requestId);
    res.json({
      markdown: data.otherId
        ? generateCompareMarkdownReport(compareResults(first, read(data.otherId)))
        : generateEvaluationMarkdownReport(first),
    });
  });
  app.use('/api', (_req, res) => res.status(404).json({ error: '接口不存在。' }));
  const staticPath = [
    path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../client'),
    path.resolve('dist/client'),
  ].find((p) => fs.existsSync(path.join(p, 'index.html')));
  if (staticPath) {
    // Resolve availability before the first paint. Never interpolate credentials into HTML.
    const index = fs
      .readFileSync(path.join(staticPath, 'index.html'), 'utf8')
      .replace(
        '</head>',
        `<meta name="silver-search" content="${new AmapWebClient().isConfigured ? 'live' : 'demo'}"></head>`,
      );
    app.get(['/', '/index.html'], (_req, res) =>
      res.set('Cache-Control', 'no-cache, no-transform').type('html').send(index),
    );
    app.use(
      express.static(staticPath, {
        setHeaders: (res, file) => {
          res.setHeader(
            'Cache-Control',
            file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
        },
      }),
    );
  }
  const onError: express.ErrorRequestHandler = (error, _req, res, _next) => {
    if (error instanceof ServiceError)
      return res.status(error.status).json({ code: error.code, error: error.message });
    if (error instanceof z.ZodError || error instanceof SyntaxError || error?.status === 400)
      return res
        .status(400)
        .json({ error: '输入不完整或格式有误，请检查地点和出行设置。', code: 'INVALID_INPUT' });
    if (error?.status === 413) return res.status(413).json({ error: '输入内容太长，请精简后重试。' });
    res.status(500).json({ error: '本次操作未完成，请稍后重试。' });
  };
  app.use(onError);
  return app;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1',
    port = Number(process.env.PORT) || 3001;
  const server = createApp().listen(port, host, () =>
    console.log(
      `SilverAccess City · ${host}:${port} · ${new AmapWebClient().isConfigured ? '高德查询可用' : '示例与本地计算'}`,
    ),
  );
  for (const signal of ['SIGTERM', 'SIGINT'])
    process.once(signal, () => {
      server.close(() => process.exit(0));
      setTimeout(() => process.exit(1), 20000).unref();
    });
}
