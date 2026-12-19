import React, { useState } from 'react';
import { ArrowLeftRight, Award, Download, Loader2 } from 'lucide-react';
import type { CompareResult, SeniorPersonaId } from '../../../shared/src/types';
import { api } from '../api';
import { RadarChart } from './RadarChart';

interface CompareViewProps {
  personaId: SeniorPersonaId;
  initialComparison: CompareResult | null;
  onComparisonReady: (cmp: CompareResult) => void;
  onExportCompare: (cmp: CompareResult) => void;
}

const QUICK_PAIRS = [
  {
    label: '杭州：翠苑一区 vs 良渚文化村',
    left: '杭州市西湖区翠苑一区',
    right: '杭州市余杭区良渚文化村白鹭郡',
  },
  {
    label: '北京：方庄芳城园 vs 望京宏昌峻景',
    left: '北京市丰台区方庄芳城园一区',
    right: '北京市朝阳区望京宏昌峻景(紧邻京密路)',
  },
  {
    label: '跨城养老：成都玉林 vs 广州东山口',
    left: '成都市武侯区玉林东路玉林小区',
    right: '广州市越秀区东山口新河浦社区',
  },
  {
    label: '上海徐汇康健 vs 武汉光谷保利时代',
    left: '上海市徐汇区康健新村街道桂林东街',
    right: '武汉市洪山区光谷关山大道保利时代',
  },
];

export const CompareView: React.FC<CompareViewProps> = ({
  personaId,
  initialComparison,
  onComparisonReady,
  onExportCompare,
}) => {
  const [leftAddress, setLeftAddress] = useState(
    initialComparison?.left.queryAddress || QUICK_PAIRS[0].left,
  );
  const [rightAddress, setRightAddress] = useState(
    initialComparison?.right.queryAddress || QUICK_PAIRS[0].right,
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CompareResult | null>(initialComparison);

  const runCompare = async (l = leftAddress, r = rightAddress) => {
    setLoading(true);
    setError(null);
    try {
      const cmp = await api.compare({
        leftAddress: l,
        rightAddress: r,
        personaId,
      });
      setResult(cmp);
      onComparisonReady(cmp);
    } catch (err) {
      setError(err instanceof Error ? err.message : '对比失败');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[#132623]">
              双房 / 双康养项目空间 PK 决策台
            </h2>
            <p className="text-xs text-[#6C807B]">
              输入任意两处同城或跨城小区/养老院地址，实时对比天桥阻力、晚高峰急诊车程与 15 分钟刚需覆盖
            </p>
          </div>
          {result && (
            <button
              type="button"
              onClick={() => onExportCompare(result)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E2DE] bg-white px-3 py-1.5 text-xs font-medium text-[#132623] hover:bg-[#F6F8F7]"
            >
              <Download className="h-3.5 w-3.5 text-[#0F766E]" />
              导出 PK 报告
            </button>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 items-center gap-3 md:grid-cols-[1fr_auto_1fr_auto]">
          <input
            type="text"
            value={leftAddress}
            onChange={(e) => setLeftAddress(e.target.value)}
            placeholder="方案 A 地址（如：杭州市西湖区翠苑一区）"
            className="rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] px-3 py-2 text-sm text-[#132623] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
          <ArrowLeftRight className="mx-auto h-4 w-4 text-[#6C807B]" />
          <input
            type="text"
            value={rightAddress}
            onChange={(e) => setRightAddress(e.target.value)}
            placeholder="方案 B 地址（如：杭州市余杭区良渚文化村）"
            className="rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] px-3 py-2 text-sm text-[#132623] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runCompare()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D655E] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            对比两处选址
          </button>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5">
          {QUICK_PAIRS.map((pair) => (
            <button
              key={pair.label}
              type="button"
              onClick={() => {
                setLeftAddress(pair.left);
                setRightAddress(pair.right);
                runCompare(pair.left, pair.right);
              }}
              className="rounded-md border border-[#D8E2DE] bg-[#F6F8F7] px-2.5 py-1 text-xs text-[#435A55] hover:border-[#0F766E] hover:text-[#0F766E]"
            >
              {pair.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="mt-3 rounded-lg bg-[#FCECEB] px-3 py-2 text-xs text-[#C4332B]">
            {error}
          </div>
        )}
      </div>

      {result && (
        <>
          {/* Winner Headline Banner */}
          <div className="rounded-xl border border-[#BFE3DC] bg-[#E6F4F1] p-4">
            <div className="flex items-start gap-2.5">
              <Award className="mt-0.5 h-5 w-5 shrink-0 text-[#0F766E]" />
              <div>
                <div className="text-sm font-bold text-[#132623]">{result.headlineInsight}</div>
                <ul className="mt-2 space-y-1 text-xs text-[#1D4742]">
                  {result.decisiveDiffs.map((diff, i) => (
                    <li key={i}>• {diff}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Side-by-Side Score Cards + Overlay Radar */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_290px_1fr]">
            {[
              { side: result.left, tag: '方案 A', accent: '#0F766E', isWinner: result.winner === 'left' },
              { side: result.right, tag: '方案 B', accent: '#B86510', isWinner: result.winner === 'right' },
            ].map((item, idx) => (
              <React.Fragment key={item.tag}>
                {idx === 1 && (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-[#D8E2DE] bg-white p-4">
                    <div className="mb-2 text-xs font-bold text-[#132623]">五维叠加雷达对比</div>
                    <RadarChart
                      primary={result.left.dimensions}
                      secondary={result.right.dimensions}
                      primaryLabel={`A: ${result.left.queryAddress.slice(0, 8)}`}
                      secondaryLabel={`B: ${result.right.queryAddress.slice(0, 8)}`}
                      size={240}
                    />
                  </div>
                )}

                <div
                  className={`rounded-xl border bg-white p-4 ${
                    item.isWinner ? 'border-[#0F766E] ring-1 ring-[#0F766E]/20' : 'border-[#D8E2DE]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span
                        className="inline-block rounded px-2 py-0.5 text-xs font-bold text-white"
                        style={{ backgroundColor: item.accent }}
                      >
                        {item.tag} {item.isWinner ? '· 综合胜出' : ''}
                      </span>
                      <h3 className="mt-1.5 text-base font-bold text-[#132623]">
                        {item.side.queryAddress}
                      </h3>
                      <p className="text-xs text-[#6C807B]">{item.side.city} {item.side.district}</p>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-3xl font-bold text-[#132623]">
                        {item.side.overallScore}
                      </div>
                      <div className="text-xs font-medium text-[#435A55]">
                        {item.side.grade} 级 · {item.side.gradeLabel}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs tabular-nums">
                    <div className="rounded-lg bg-[#F6F8F7] p-2">
                      <div className="text-[#6C807B]">最近晚高峰急诊</div>
                      <div className="mt-0.5 font-bold text-[#132623]">
                        {item.side.emergencyRoutes[0]?.peakMinutes ?? '--'} 分钟
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#F6F8F7] p-2">
                      <div className="text-[#6C807B]">天桥 / 地下通道</div>
                      <div className="mt-0.5 font-bold text-[#132623]">
                        {item.side.walkingAudits.reduce(
                          (a, b) => a + b.overpassCount + b.underpassCount,
                          0,
                        )}{' '}
                        处
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs">
                    {item.side.dimensions.map((d) => (
                      <div key={d.key} className="flex items-center justify-between border-b border-[#F0F4F2] py-1">
                        <span className="text-[#435A55]">{d.label}</span>
                        <span className="font-semibold text-[#132623] tabular-nums">{d.score} 分</span>
                      </div>
                    ))}
                  </div>
                </div>
              </React.Fragment>
            ))}
          </div>
        </>
      )}
    </div>
  );
};
