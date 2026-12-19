import { randomUUID } from 'node:crypto';
import type { AmapApiCallLog } from '../../shared/src/types.js';

// One log per client/evaluation. Never retain full URLs, user text or coordinates.
export class AuditLogger {
  readonly entries: AmapApiCallLog[] = [];
  record(
    endpoint: string,
    toolName: string,
    params: Record<string, string | number>,
    start: number,
    status: 'ok' | 'error',
    count: number,
    summary: string,
  ) {
    const safe = Object.fromEntries(
      Object.entries(params).filter(([key]) =>
        [
          'radius',
          'offset',
          'extensions',
          'strategy',
          'show_fields',
          'types',
          'sortrule',
          'zoom',
          'size',
        ].includes(key),
      ),
    );
    const log: AmapApiCallLog = {
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      mode: 'live_amap',
      endpoint,
      toolName,
      params: safe,
      status,
      latencyMs: Math.max(0, Date.now() - start),
      resultCount: count,
      summary,
    };
    this.entries.push(log);
    return log;
  }
}
