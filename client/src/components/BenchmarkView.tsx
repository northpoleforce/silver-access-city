import React, { useEffect, useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, ShieldCheck } from 'lucide-react';
import { INSTITUTION_SCENARIOS, SENIOR_PERSONAS } from '../../../shared/src/scoring';
import type { BenchmarkSummary, SeniorPersonaId } from '../../../shared/src/types';
import { api } from '../api';

export const BenchmarkView: React.FC = () => {
  const [personaId, setPersonaId] = useState<SeniorPersonaId>('slow_cane');
  const [bench, setBench] = useState<BenchmarkSummary | null>(null);
  const [agencyCount, setAgencyCount] = useState(12);
  const [districtCount, setDistrictCount] = useState(4);

  useEffect(() => {
    api.benchmark(personaId).then(setBench).catch(() => {});
  }, [personaId]);

  const annualRevenueWan = Math.round(agencyCount * 22 + districtCount * 45);
  const seniorHouseholdsCovered = agencyCount * 3200 + districtCount * 18000;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      {/* Experiment Header */}
      <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-bold text-[#132623]">
              <BarChart3 className="h-4 w-4 text-[#0F766E]" />
              定量基准验证实验：传统「直线距离 1km 圈」vs 高德真实适老步行阻力算子
            </h2>
            <p className="mt-0.5 text-xs text-[#6C807B]">
              覆盖北京、杭州、成都、广州、武汉、上海、沈阳、西安 8 城实景路线，用实证数据回答评委「为什么必须做、相比传统做法好在哪里」
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.values(SENIOR_PERSONAS).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPersonaId(p.id)}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                  personaId === p.id
                    ? 'border-[#0F766E] bg-[#0F766E] font-medium text-white'
                    : 'border-[#D8E2DE] bg-[#F6F8F7] text-[#435A55]'
                }`}
              >
                {p.name.split('（')[0]}
              </button>
            ))}
          </div>
        </div>

        {bench && (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-[#F2C3C0] bg-[#FCECEB] p-3">
              <div className="text-xs text-[#991B1B]">传统直线距离误判率</div>
              <div className="mt-1 text-2xl font-bold text-[#C4332B] tabular-nums">
                {bench.falsePositiveRatePct}%
              </div>
              <div className="mt-0.5 text-[11px] text-[#991B1B]">
                {bench.misjudgedCount}/{bench.straightPassCount} 条看似15分内实则超标
              </div>
            </div>
            <div className="rounded-lg border border-[#D8E2DE] bg-[#F6F8F7] p-3">
              <div className="text-xs text-[#6C807B]">平均路网绕行系数</div>
              <div className="mt-1 text-2xl font-bold text-[#132623] tabular-nums">
                {bench.avgDetourRatio}x
              </div>
              <div className="mt-0.5 text-[11px] text-[#6C807B]">
                围墙/宽主干道推高实走里程
              </div>
            </div>
            <div className="rounded-lg border border-[#D8E2DE] bg-[#F6F8F7] p-3">
              <div className="text-xs text-[#6C807B]">平均体感时长低估</div>
              <div className="mt-1 text-2xl font-bold text-[#B86510] tabular-nums">
                +{bench.avgErrorMinutes} 分
              </div>
              <div className="mt-0.5 text-[11px] text-[#6C807B]">
                最大单条低估达 +{bench.maxErrorMinutes} 分钟
              </div>
            </div>
            <div className="rounded-lg border border-[#BFE3DC] bg-[#E6F4F1] p-3">
              <div className="text-xs text-[#0F5D56]">跨城泛化覆盖规模</div>
              <div className="mt-1 text-2xl font-bold text-[#0F766E] tabular-nums">
                {bench.citiesCovered.length} 城 · {bench.totalRoutesEvaluated} 线
              </div>
              <div className="mt-0.5 text-[11px] text-[#0F5D56]">
                含天桥/地道占比 {bench.overpassInvolvedPct}%
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Benchmark Case Table */}
      {bench && (
        <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
          <h3 className="mb-3 text-sm font-bold text-[#132623]">
            典型路线实测对照明细（含误判陷阱高亮）
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#D8E2DE] text-[#6C807B]">
                  <th className="py-2 pr-2 font-medium">城市 / 社区</th>
                  <th className="px-2 py-2 font-medium">目的地</th>
                  <th className="px-2 py-2 font-medium">直线距离</th>
                  <th className="px-2 py-2 font-medium">高德实走</th>
                  <th className="px-2 py-2 font-medium">天桥/地道</th>
                  <th className="px-2 py-2 font-medium">直线估算</th>
                  <th className="px-2 py-2 font-medium">适老等效</th>
                  <th className="py-2 pl-2 text-right font-medium">基准对照结论</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EDF2F0] tabular-nums">
                {bench.cases.map((c) => (
                  <tr key={c.caseId} className={c.misjudged ? 'bg-[#FCECEB]/45' : undefined}>
                    <td className="py-2 pr-2">
                      <span className="font-semibold text-[#132623]">{c.city}</span>
                      <span className="ml-1 text-[#6C807B]">{c.neighborhood.slice(0, 12)}</span>
                    </td>
                    <td className="px-2 py-2 text-[#132623]">{c.poiName}</td>
                    <td className="px-2 py-2 text-[#435A55]">{c.straightDistanceMeters}m</td>
                    <td className="px-2 py-2 text-[#132623]">
                      {c.walkingDistanceMeters}m ({c.detourRatio}x)
                    </td>
                    <td className="px-2 py-2">
                      {c.overpassCount + c.underpassCount > 0 ? (
                        <span className="rounded bg-[#FCECEB] px-1.5 py-0.5 font-medium text-[#C4332B]">
                          {c.overpassCount}桥/{c.underpassCount}道
                        </span>
                      ) : (
                        <span className="text-[#6C807B]">无</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-[#6C807B]">{c.straightMinutesAssumed} 分</td>
                    <td className="px-2 py-2 font-bold text-[#132623]">
                      {c.elderEquivalentMinutes} 分
                    </td>
                    <td className="py-2 pl-2 text-right">
                      {c.misjudged ? (
                        <span className="inline-flex items-center gap-1 rounded bg-[#FCECEB] px-2 py-0.5 font-semibold text-[#C4332B]">
                          <AlertTriangle className="h-3 w-3" />
                          直线误判 (+{c.errorMinutes}分)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#0F766E]">
                          <CheckCircle2 className="h-3 w-3" />
                          判定一致
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Commercial & Social Value Quantification */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.2fr_1fr]">
        <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#132623]">
            <ShieldCheck className="h-4 w-4 text-[#0F766E]" />
            具名商业落地路径与收费模型（对齐复赛 20% 商业权重）
          </h3>
          <div className="mt-3 space-y-2">
            {Object.values(INSTITUTION_SCENARIOS).map((sc) => (
              <div
                key={sc.id}
                className="rounded-lg border border-[#E3EAE7] bg-[#FAFBFB] p-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#132623]">{sc.name}</span>
                  <span className="rounded bg-[#E6F4F1] px-2 py-0.5 font-medium text-[#0F766E]">
                    {sc.pricingReference}
                  </span>
                </div>
                <div className="mt-1 text-[#435A55]">目标机构：{sc.organizationExamples}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-[#D8E2DE] bg-white p-4">
          <h3 className="text-sm font-bold text-[#132623]">规模化营收与社会普惠测算器</h3>
          <p className="mt-1 text-xs text-[#6C807B]">
            拖拽调整首年签约机构数与合作区县民政数，动态测算商业营收与公共普惠覆盖老人规模。
          </p>

          <div className="mt-4 space-y-3 text-xs">
            <div>
              <div className="flex justify-between">
                <span className="text-[#435A55]">签约房产/康养/保险 B 端机构数</span>
                <span className="font-bold text-[#132623] tabular-nums">{agencyCount} 家</span>
              </div>
              <input
                type="range"
                min={2}
                max={40}
                value={agencyCount}
                onChange={(e) => setAgencyCount(Number(e.target.value))}
                className="weight-slider mt-1.5 w-full"
              />
            </div>

            <div>
              <div className="flex justify-between">
                <span className="text-[#435A55]">合作区县民政/街道补盲试点</span>
                <span className="font-bold text-[#132623] tabular-nums">{districtCount} 个</span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                value={districtCount}
                onChange={(e) => setDistrictCount(Number(e.target.value))}
                className="weight-slider mt-1.5 w-full"
              />
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 tabular-nums">
            <div className="rounded-lg border border-[#BFE3DC] bg-[#E6F4F1] p-3">
              <div className="text-xs text-[#0F5D56]">预估年化 ARR</div>
              <div className="mt-1 text-2xl font-bold text-[#0F766E]">¥{annualRevenueWan}万</div>
            </div>
            <div className="rounded-lg border border-[#D8E2DE] bg-[#F6F8F7] p-3">
              <div className="text-xs text-[#435A55]">惠及银龄家庭规模</div>
              <div className="mt-1 text-2xl font-bold text-[#132623]">
                {(seniorHouseholdsCovered / 10000).toFixed(1)}万户
              </div>
            </div>
          </div>

          <div className="mt-3 rounded-lg bg-[#F6F8F7] p-2.5 text-xs text-[#435A55]">
            <strong>社会价值锚点：</strong>
            ① 公共普惠：降低高龄老人天桥跌倒与晚高峰急救延误风险；② 资源均衡：精准识别城市边缘网格养老助餐与社区医疗盲区；③ 绿色低碳：提升 15 分钟适老慢行比例。
          </div>
        </div>
      </div>
    </div>
  );
};
