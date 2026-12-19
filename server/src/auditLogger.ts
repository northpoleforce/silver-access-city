import type { AmapApiCallLog } from '../../shared/src/types.js';

const MAX_LOG_ENTRIES = 300;
let seq = 1;

class AuditLogger {
  private logs: AmapApiCallLog[] = [];

  record(entry: Omit<AmapApiCallLog, 'id' | 'timestamp'>): AmapApiCallLog {
    const log: AmapApiCallLog = {
      id: `amap-${Date.now()}-${seq++}`,
      timestamp: new Date().toISOString(),
      ...entry,
    };
    this.logs.unshift(log);
    if (this.logs.length > MAX_LOG_ENTRIES) {
      this.logs.length = MAX_LOG_ENTRIES;
    }
    return log;
  }

  list(limit = 60): AmapApiCallLog[] {
    return this.logs.slice(0, Math.max(1, Math.min(limit, MAX_LOG_ENTRIES)));
  }

  getByIds(ids: string[]): AmapApiCallLog[] {
    const idSet = new Set(ids);
    return this.logs.filter((l) => idSet.has(l.id));
  }

  clear(): void {
    this.logs = [];
  }

  getSummary() {
    const byEndpoint: Record<string, { count: number; avgLatencyMs: number; liveCount: number }> = {};
    for (const log of this.logs) {
      if (!byEndpoint[log.endpoint]) {
        byEndpoint[log.endpoint] = { count: 0, avgLatencyMs: 0, liveCount: 0 };
      }
      const stat = byEndpoint[log.endpoint];
      stat.avgLatencyMs = Math.round(
        (stat.avgLatencyMs * stat.count + log.latencyMs) / (stat.count + 1),
      );
      stat.count += 1;
      if (log.mode === 'live_amap') stat.liveCount += 1;
    }
    return {
      totalCalls: this.logs.length,
      liveCalls: this.logs.filter((l) => l.mode === 'live_amap').length,
      sandboxCalls: this.logs.filter((l) => l.mode === 'sandbox_verified').length,
      byEndpoint,
    };
  }

  exportMarkdown(): string {
    const summary = this.getSummary();
    const lines = [
      '# 高德空间智能能力调用日志与参数审计清单',
      '',
      `- 导出时间：${new Date().toISOString()}`,
      `- 累计记录调用：${summary.totalCalls} 次（高德实时 API：${summary.liveCalls} 次，沙盒验证回放：${summary.sandboxCalls} 次）`,
      '',
      '## 一、高德开放平台接口使用清单',
      '',
      '| 接口端点 | 调用次数 | 平均耗时(ms) | 实时调用数 |',
      '| :--- | :---: | :---: | :---: |',
      ...Object.entries(summary.byEndpoint).map(
        ([ep, st]) => `| \`${ep}\` | ${st.count} | ${st.avgLatencyMs} | ${st.liveCount} |`,
      ),
      '',
      '## 二、近期调用明细（敏感 Key 已自动脱敏）',
      '',
      '| 时间 | 接口端点 | 模式 | 关键参数 | 状态 | 耗时 | 结果摘要 |',
      '| :--- | :--- | :---: | :--- | :---: | :---: | :--- |',
      ...this.logs.slice(0, 50).map((l) => {
        const paramStr = Object.entries(l.params)
          .map(([k, v]) => `${k}=${v}`)
          .join(', ')
          .slice(0, 80);
        return `| ${l.timestamp.slice(11, 19)} | \`${l.endpoint}\` | ${l.mode} | ${paramStr} | ${l.status} | ${l.latencyMs}ms | ${l.summary} |`;
      }),
    ];
    return lines.join('\n');
  }
}

export const auditLogger = new AuditLogger();
