import React, { useEffect, useState } from 'react';
import { Building2, Grid, Loader2, MapPin } from 'lucide-react';
import type { BlindSpotAnalysisResult, BlindSpotCell } from '../../../shared/src/types';
import { api } from '../api';

export const BlindSpotView: React.FC = () => {
  const [districtAddress, setDistrictAddress] = useState('杭州市余杭区良渚文化村白鹭郡');
  const [gridSize, setGridSize] = useState<3 | 4>(3);
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<BlindSpotAnalysisResult | null>(null);
  const [selectedCell, setSelectedCell] = useState<BlindSpotCell | null>(null);

  const runScan = async (addr = districtAddress, size = gridSize) => {
    setLoading(true);
    try {
      const res = await api.blindspot({ districtAddress: addr, gridSize: size });
      setData(res);
      const worst = [...res.cells].sort((a, b) => a.overallScore - b.overallScore)[0];
      setSelectedCell(worst || null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runScan();
  }, []);

  const cellBg = (cell: BlindSpotCell) => {
    if (cell.priority === '高优补盲') return 'border-[#E6A29E] bg-[#FCECEB] text-[#7F1D1D]';
    if (cell.priority === '中优补盲') return 'border-[#E9C99E] bg-[#FDF3E7] text-[#854D0E]';
    return 'border-[#A7DAD1] bg-[#E6F4F1] text-[#0F5D56]';
  };

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-bold text-[#132623]">
              <Building2 className="h-4 w-4 text-[#0F766E]" />
              民政 / 街道办 15 分钟养老服务圈网格补盲决策台
            </h2>
            <p className="text-xs text-[#6C807B]">
              按 750 米街区网格扫描片区急诊、菜场、24h 药店、长者助餐覆盖盲区，输出财政投入优先级排序
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => {
                setGridSize(3);
                runScan(districtAddress, 3);
              }}
              className={`rounded-md border px-2.5 py-1 ${
                gridSize === 3
                  ? 'border-[#0F766E] bg-[#E6F4F1] font-semibold text-[#0F766E]'
                  : 'border-[#D8E2DE] text-[#435A55]'
              }`}
            >
              3×3 网格 (9格)
            </button>
            <button
              type="button"
              onClick={() => {
                setGridSize(4);
                runScan(districtAddress, 4);
              }}
              className={`rounded-md border px-2.5 py-1 ${
                gridSize === 4
                  ? 'border-[#0F766E] bg-[#E6F4F1] font-semibold text-[#0F766E]'
                  : 'border-[#D8E2DE] text-[#435A55]'
              }`}
            >
              4×4 网格 (16格)
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <input
            type="text"
            value={districtAddress}
            onChange={(e) => setDistrictAddress(e.target.value)}
            placeholder="输入街道/片区中心地址"
            className="min-w-[260px] flex-1 rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] px-3 py-2 text-sm text-[#132623] focus:border-[#0F766E] focus:bg-white focus:outline-none"
          />
          <button
            type="button"
            disabled={loading}
            onClick={() => runScan()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-medium text-white hover:bg-[#0D655E] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            生成社区补盲方案
          </button>
        </div>

        <div className="mt-2.5 flex flex-wrap gap-1.5 text-xs">
          {[
            '杭州市余杭区良渚文化村白鹭郡',
            '北京市朝阳区望京宏昌峻景(紧邻京密路)',
            '武汉市洪山区光谷关山大道保利时代',
            '沈阳市和平区长白岛万科城',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setDistrictAddress(preset);
                runScan(preset, gridSize);
              }}
              className="rounded-md border border-[#D8E2DE] bg-[#F6F8F7] px-2.5 py-1 text-[#435A55] hover:border-[#0F766E] hover:text-[#0F766E]"
            >
              {preset}
            </button>
          ))}
        </div>
      </div>

      {data && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.15fr_1fr]">
          {/* Interactive Grid Heatmap */}
          <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#132623]">
                <Grid className="h-4 w-4 text-[#0F766E]" />
                {data.districtName}
              </div>
              <div className="flex items-center gap-3 text-xs tabular-nums">
                <span className="text-[#C4332B]">高优补盲 {data.summary.highPriorityCount}</span>
                <span className="text-[#B86510]">中优 {data.summary.moderatePriorityCount}</span>
                <span className="text-[#0F766E]">良好 {data.summary.wellCoveredCount}</span>
              </div>
            </div>

            <div
              className="grid gap-2.5"
              style={{ gridTemplateColumns: `repeat(${data.gridSize}, minmax(0, 1fr))` }}
            >
              {data.cells.map((cell) => {
                const isSelected = selectedCell?.cellId === cell.cellId;
                return (
                  <button
                    key={cell.cellId}
                    type="button"
                    onClick={() => setSelectedCell(cell)}
                    className={`rounded-lg border p-3 text-left transition-all ${cellBg(cell)} ${
                      isSelected ? 'ring-2 ring-[#132623]' : 'hover:opacity-90'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span>{cell.cellId}</span>
                      <span className="tabular-nums">{cell.overallScore}分</span>
                    </div>
                    <div className="mt-1 text-xs opacity-90">{cell.label}</div>
                    <div className="mt-1.5 inline-block rounded bg-white/75 px-1.5 py-0.5 text-[11px] font-medium">
                      短板：{cell.deficitCategory}
                    </div>
                  </button>
                );
              })}
            </div>

            {selectedCell && (
              <div className="mt-4 rounded-lg border border-[#D8E2DE] bg-[#F6F8F7] p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#132623]">
                    已选网格：{selectedCell.cellId}（{selectedCell.label}）
                  </span>
                  <span className="font-mono text-[11px] text-[#6C807B] tabular-nums">
                    {selectedCell.center.lng.toFixed(4)}, {selectedCell.center.lat.toFixed(4)}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-4 gap-2 text-center tabular-nums">
                  <div className="rounded bg-white p-1.5">
                    <div className="text-[11px] text-[#6C807B]">急诊</div>
                    <div className="font-bold text-[#132623]">{selectedCell.emergencyScore}</div>
                  </div>
                  <div className="rounded bg-white p-1.5">
                    <div className="text-[11px] text-[#6C807B]">生鲜买菜</div>
                    <div className="font-bold text-[#132623]">{selectedCell.marketScore}</div>
                  </div>
                  <div className="rounded bg-white p-1.5">
                    <div className="text-[11px] text-[#6C807B]">24h药店</div>
                    <div className="font-bold text-[#132623]">{selectedCell.pharmacyScore}</div>
                  </div>
                  <div className="rounded bg-white p-1.5">
                    <div className="text-[11px] text-[#6C807B]">养老助餐</div>
                    <div className="font-bold text-[#132623]">{selectedCell.elderCareScore}</div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Top-3 Fiscal Investment Priority Recommendations */}
          <div className="space-y-3 rounded-xl border border-[#D8E2DE] bg-white p-4">
            <h3 className="text-sm font-bold text-[#132623]">
              财政资金优先补盲选址建议（Top 3）
            </h3>
            <p className="text-xs text-[#6C807B]">
              面向街道办、民政局及老旧小区适老化改造专班，精准将有限预算投向服务覆盖最薄弱网格。
            </p>
            <div className="space-y-3">
              {data.summary.topRecommendations.map((rec) => (
                <div
                  key={rec.targetCellId}
                  className="rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#132623]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#C4332B] text-xs text-white">
                        {rec.rank}
                      </span>
                      {rec.recommendedFacility}
                    </span>
                    <span className="rounded bg-[#E6F4F1] px-2 py-0.5 text-xs font-semibold text-[#0F766E]">
                      {rec.targetCellId}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#435A55]">{rec.reason}</p>
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6C807B]">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3 w-3 text-[#0F766E]" />
                      建议落点 {rec.location.lng.toFixed(4)}, {rec.location.lat.toFixed(4)}
                    </span>
                    <span className="font-medium text-[#0F766E]">{rec.estimatedBeneficiaries}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
