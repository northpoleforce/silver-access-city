import React, { useEffect, useState } from 'react';
import { Activity, Download, RefreshCw, Trash2, X } from 'lucide-react';
import type { AmapApiCallLog } from '../../../shared/src/types';
import { api } from '../api';

interface ApiAuditDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const ApiAuditDrawer: React.FC<ApiAuditDrawerProps> = ({ open, onClose }) => {
  const [logs, setLogs] = useState<AmapApiCallLog[]>([]);
  const [summary, setSummary] = useState<{
    totalCalls: number;
    liveCalls: number;
    sandboxCalls: number;
    byEndpoint: Record<string, { count: number; avgLatencyMs: number; liveCount: number }>;
  } | null>(null);

  const loadLogs = async () => {
    try {
      const res = await api.auditLogs();
      setLogs(res.logs);
      setSummary(res.summary);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (open) loadLogs();
  }, [open]);

  if (!open) return null;

  const exportAuditMd = () => {
    window.open('/api/audit-logs/export', '_blank');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-[#132623]/30 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-2xl flex-col border-l border-[#D8E2DE] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#D8E2DE] px-4 py-3">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[#0F766E]" />
            <div>
              <h2 className="text-sm font-bold text-[#132623]">
                高德空间智能能力调用清单与实时日志存证
              </h2>
              <p className="text-[11px] text-[#6C807B]">
                自动脱敏 API Key，记录每次高德端点、参数、耗时与返回条数（评审可核验）
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={loadLogs}
              className="rounded-lg border border-[#D8E2DE] p-1.5 text-[#435A55] hover:bg-[#F6F8F7]"
              title="刷新日志"
            >
              <RefreshCw className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={exportAuditMd}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0F766E] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#0D655E]"
            >
              <Download className="h-3.5 w-3.5" />
              导出存证清单
            </button>
            <button
              type="button"
              onClick={async () => {
                await api.clearAuditLogs();
                loadLogs();
              }}
              className="rounded-lg border border-[#D8E2DE] p-1.5 text-[#C4332B] hover:bg-[#FCECEB]"
              title="清空日志"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#6C807B] hover:bg-[#EDF2F0]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {summary && (
            <div className="grid grid-cols-3 gap-2.5 text-xs tabular-nums">
              <div className="rounded-lg border border-[#D8E2DE] bg-[#F6F8F7] p-2.5">
                <div className="text-[#6C807B]">累计调用次数</div>
                <div className="mt-0.5 text-xl font-bold text-[#132623]">
                  {summary.totalCalls}
                </div>
              </div>
              <div className="rounded-lg border border-[#BFE3DC] bg-[#E6F4F1] p-2.5">
                <div className="text-[#0F5D56]">高德实时 API</div>
                <div className="mt-0.5 text-xl font-bold text-[#0F766E]">
                  {summary.liveCalls}
                </div>
              </div>
              <div className="rounded-lg border border-[#F2D6B3] bg-[#FDF3E7] p-2.5">
                <div className="text-[#9A530A]">沙盒实景回放</div>
                <div className="mt-0.5 text-xl font-bold text-[#B86510]">
                  {summary.sandboxCalls}
                </div>
              </div>
            </div>
          )}

          {summary && Object.keys(summary.byEndpoint).length > 0 && (
            <div className="rounded-lg border border-[#D8E2DE] p-3">
              <div className="mb-2 text-xs font-bold text-[#132623]">已调用高德开放平台接口清单</div>
              <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                {Object.entries(summary.byEndpoint).map(([ep, stat]) => (
                  <span
                    key={ep}
                    className="rounded border border-[#D8E2DE] bg-[#FAFBFB] px-2 py-1 font-mono text-[#132623]"
                  >
                    {ep} ({stat.count}次 · {stat.avgLatencyMs}ms)
                  </span>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-2">
            {logs.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#6C807B]">
                暂无调用记录，执行任意地点评估后将自动记录完整调用链。
              </div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className="rounded-lg border border-[#E3EAE7] bg-[#FAFBFB] p-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                          log.mode === 'live_amap'
                            ? 'bg-[#E6F4F1] text-[#0F766E]'
                            : 'bg-[#FDF3E7] text-[#B86510]'
                        }`}
                      >
                        {log.mode === 'live_amap' ? 'LIVE' : 'SANDBOX'}
                      </span>
                      <span className="font-mono font-semibold text-[#132623]">
                        {log.endpoint}
                      </span>
                      <span className="text-[11px] text-[#6C807B]">({log.toolName})</span>
                    </div>
                    <div className="flex items-center gap-2 text-[11px] text-[#6C807B] tabular-nums">
                      <span>{log.latencyMs}ms</span>
                      <span>{log.timestamp.slice(11, 19)}</span>
                    </div>
                  </div>
                  <div className="mt-1 text-[#435A55]">{log.summary}</div>
                  <div className="mt-1 overflow-x-auto font-mono text-[10px] text-[#6C807B]">
                    params: {JSON.stringify(log.params)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
