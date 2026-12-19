import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  CloudRain,
  Copy,
  Download,
  Footprints,
  Hospital,
  Info,
  RotateCcw,
  Sliders,
} from 'lucide-react';
import {
  computeCompositeScore,
  INSTITUTION_SCENARIOS,
} from '../../../shared/src/scoring';
import type {
  EvaluationResult,
  InstitutionScenarioId,
  ScoreWeights,
} from '../../../shared/src/types';
import { RadarChart } from './RadarChart';

interface EvaluationPanelProps {
  evaluation: EvaluationResult;
  scenarioId: InstitutionScenarioId;
  selectedRouteId: string | null;
  onSelectRoute: (routeId: string | null) => void;
  onExportReport: (customEvaluation: EvaluationResult) => void;
}

const GRADE_BADGE: Record<EvaluationResult['grade'], string> = {
  S: 'bg-[#0F766E] text-white',
  A: 'bg-[#1D6FA5] text-white',
  B: 'bg-[#B86510] text-white',
  C: 'bg-[#C4332B] text-white',
  D: 'bg-[#7F1D1D] text-white',
};

export const EvaluationPanel: React.FC<EvaluationPanelProps> = ({
  evaluation,
  scenarioId,
  selectedRouteId,
  onSelectRoute,
  onExportReport,
}) => {
  const [weightsDraft, setWeightsDraft] = useState<ScoreWeights | null>(null);
  const [showSliders, setShowSliders] = useState(false);
  const [copiedCard, setCopiedCard] = useState(false);
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({});

  // Live instant client-side re-scoring when judges drag weight sliders
  const liveView: EvaluationResult = useMemo(() => {
    if (!weightsDraft) return evaluation;
    const recomputed = computeCompositeScore({
      emergencyRoutes: evaluation.emergencyRoutes,
      walkingAudits: evaluation.walkingAudits,
      pois: evaluation.pois,
      persona: evaluation.persona,
      customWeights: weightsDraft,
    });
    return {
      ...evaluation,
      weights: recomputed.weights,
      overallScore: recomputed.overallScore,
      grade: recomputed.grade,
      gradeLabel: recomputed.gradeLabel,
      dimensions: recomputed.dimensions,
      keyStrengths: recomputed.keyStrengths,
      keyWarnings: recomputed.keyWarnings,
      headlineVerdict: recomputed.headlineVerdict,
    };
  }, [evaluation, weightsDraft]);

  const activeWeights = weightsDraft || evaluation.weights;
  const scenario = INSTITUTION_SCENARIOS[scenarioId];

  const handleWeightChange = (key: keyof ScoreWeights, val: number) => {
    setWeightsDraft({
      ...activeWeights,
      [key]: val,
    });
  };

  const copyFamilyCard = async () => {
    try {
      await navigator.clipboard.writeText(liveView.weatherCare.familyShareCard);
      setCopiedCard(true);
      setTimeout(() => setCopiedCard(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header Verdict & Grade Stamp */}
      <section className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6C807B]">
              <span className="rounded bg-[#E6F4F1] px-2 py-0.5 font-medium text-[#0F766E]">
                {liveView.persona.name}
              </span>
              <span className="rounded bg-[#EDF2F0] px-2 py-0.5 text-[#435A55]">
                视角：{scenario.name}
              </span>
            </div>
            <h2 className="mt-1.5 text-lg font-bold tracking-tight text-[#132623]">
              {liveView.queryAddress}
            </h2>
            <p className="text-xs text-[#6C807B]">{liveView.formattedAddress}</p>
          </div>

          <div className="flex shrink-0 flex-col items-end">
            <div className="flex items-baseline gap-1.5">
              <span className="text-4xl font-bold tracking-tight text-[#132623] tabular-nums">
                {liveView.overallScore}
              </span>
              <span
                className={`rounded-md px-2 py-0.5 text-sm font-bold ${GRADE_BADGE[liveView.grade]}`}
              >
                {liveView.grade} 级
              </span>
            </div>
            <span className="mt-0.5 text-xs font-medium text-[#435A55]">
              {liveView.gradeLabel}
            </span>
          </div>
        </div>

        <p className="mt-3 rounded-lg bg-[#F6F8F7] px-3 py-2 text-sm text-[#132623]">
          {liveView.headlineVerdict}
        </p>

        {/* Warnings */}
        {liveView.keyWarnings.length > 0 && (
          <div className="mt-3 space-y-1.5">
            {liveView.keyWarnings.map((w, i) => (
              <div
                key={i}
                className="flex items-start gap-2 rounded-lg border border-[#F2C3C0] bg-[#FCECEB] px-3 py-2 text-xs text-[#991B1B]"
              >
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EDF2F0] pt-3">
          <button
            type="button"
            onClick={() => setShowSliders((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E2DE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#132623] hover:bg-[#F6F8F7]"
          >
            <Sliders className="h-3.5 w-3.5 text-[#0F766E]" />
            {showSliders ? '收起权重调参' : '调整五维权重（实时重算）'}
          </button>

          <button
            type="button"
            onClick={() => onExportReport(liveView)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#0D655E]"
          >
            <Download className="h-3.5 w-3.5" />
            导出评估与看房报告
          </button>
        </div>

        {/* Interactive Weight Sliders (复赛“现场改权重重新出结论”高光) */}
        {showSliders && (
          <div className="mt-3 rounded-lg border border-[#D8E2DE] bg-[#F6F8F7] p-3">
            <div className="mb-2 flex items-center justify-between text-xs">
              <span className="font-semibold text-[#132623]">
                自定义五维权重（自动归一化为 100%）
              </span>
              {weightsDraft && (
                <button
                  type="button"
                  onClick={() => setWeightsDraft(null)}
                  className="inline-flex items-center gap-1 text-[#0F766E] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  恢复画像默认
                </button>
              )}
            </div>
            <div className="space-y-2">
              {liveView.dimensions.map((d) => (
                <div key={d.key} className="grid grid-cols-[96px_1fr_44px] items-center gap-2 text-xs">
                  <span className="text-[#435A55]">{d.label}</span>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    step={2}
                    value={Math.round(activeWeights[d.key])}
                    onChange={(e) => handleWeightChange(d.key, Number(e.target.value))}
                    className="weight-slider w-full"
                  />
                  <span className="text-right font-semibold text-[#132623] tabular-nums">
                    {d.weight}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Five-Dimension Radar + Metric Breakdown */}
      <section className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <h3 className="text-sm font-bold text-[#132623]">五维空间画像诊断</h3>
        <div className="mt-2 grid grid-cols-1 items-center gap-4 sm:grid-cols-[220px_1fr]">
          <RadarChart primary={liveView.dimensions} size={215} />
          <div className="space-y-2.5">
            {liveView.dimensions.map((d) => (
              <div key={d.key} className="text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#132623]">
                    {d.label}
                    <span className="ml-1 text-[#6C807B]">({d.weight}%)</span>
                  </span>
                  <span
                    className={`font-bold tabular-nums ${
                      d.score >= 80
                        ? 'text-[#0F766E]'
                        : d.score >= 65
                          ? 'text-[#B86510]'
                          : 'text-[#C4332B]'
                    }`}
                  >
                    {d.score} 分
                  </span>
                </div>
                <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#EDF2F0]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${d.score}%`,
                      backgroundColor:
                        d.score >= 80 ? '#0F766E' : d.score >= 65 ? '#B86510' : '#C4332B',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Walking Barrier Route Auditor (Core Spatial Operator #1) */}
      <section className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#132623]">
            <Footprints className="h-4 w-4 text-[#0F766E]" />
            高德真实步行阻力审计（点击高亮路线）
          </h3>
          <span className="text-xs text-[#6C807B] tabular-nums">
            步速 {liveView.persona.walkingSpeedMps} m/s
          </span>
        </div>

        <div className="mt-3 space-y-2">
          {liveView.walkingAudits.map((walk) => {
            const isSelected = selectedRouteId === walk.targetId;
            return (
              <button
                key={walk.targetId}
                type="button"
                onClick={() => onSelectRoute(isSelected ? null : walk.targetId)}
                className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[#0F766E] bg-[#E6F4F1]/60'
                    : 'border-[#E3EAE7] bg-[#FAFBFB] hover:border-[#B6C7C1]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#132623]">{walk.targetName}</span>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-xs font-bold tabular-nums ${
                      walk.isWithin15MinElderReal
                        ? 'bg-[#E6F4F1] text-[#0F766E]'
                        : 'bg-[#FCECEB] text-[#C4332B]'
                    }`}
                  >
                    等效 {walk.elderEquivalentMinutes} 分钟
                  </span>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#435A55] tabular-nums">
                  <span>直线 {walk.straightDistanceMeters}m</span>
                  <span>实走 {walk.walkingDistanceMeters}m ({walk.detourRatio}x)</span>
                  <span>膝盖友好 {walk.kneeFriendlyScore}分</span>
                  {walk.overpassCount > 0 && (
                    <span className="rounded bg-[#FCECEB] px-1.5 py-0.5 font-medium text-[#C4332B]">
                      {walk.overpassCount} 座天桥
                    </span>
                  )}
                  {walk.underpassCount > 0 && (
                    <span className="rounded bg-[#FCECEB] px-1.5 py-0.5 font-medium text-[#C4332B]">
                      {walk.underpassCount} 处地下通道
                    </span>
                  )}
                  {walk.straightLineMisjudged && (
                    <span className="rounded bg-[#FDF3E7] px-1.5 py-0.5 font-semibold text-[#B86510]">
                      直线15分假象
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Emergency Lifeline Table (Core Spatial Operator #2) */}
      <section className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#132623]">
          <Hospital className="h-4 w-4 text-[#C4332B]" />
          急救生命线：平峰 vs 晚高峰耗时与冗余度
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#D8E2DE] text-[#6C807B]">
                <th className="py-1.5 pr-2 font-medium">急诊医院</th>
                <th className="px-2 py-1.5 font-medium">平峰</th>
                <th className="px-2 py-1.5 font-medium">晚高峰</th>
                <th className="px-2 py-1.5 font-medium">备选路</th>
                <th className="py-1.5 pl-2 text-right font-medium">15分红线</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF2F0] tabular-nums">
              {liveView.emergencyRoutes.map((er) => (
                <tr key={er.hospitalId}>
                  <td className="py-2 pr-2">
                    <div className="font-medium text-[#132623]">{er.name}</div>
                    <div className="text-[11px] text-[#6C807B]">
                      {er.level} · 驾车 {(er.drivingDistanceMeters / 1000).toFixed(1)}km
                    </div>
                  </td>
                  <td className="px-2 py-2 text-[#435A55]">{er.offPeakMinutes} 分</td>
                  <td className="px-2 py-2 font-semibold text-[#132623]">{er.peakMinutes} 分</td>
                  <td className="px-2 py-2 text-[#435A55]">{er.alternativeRouteCount} 条</td>
                  <td className="py-2 pl-2 text-right">
                    <span
                      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                        er.golden15MinPassPeak
                          ? 'bg-[#E6F4F1] text-[#0F766E]'
                          : 'bg-[#FCECEB] text-[#C4332B]'
                      }`}
                    >
                      {er.golden15MinPassPeak ? '高峰达标' : '高峰超时'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Dynamic Weather Care Guard (Core Spatial Operator #3) */}
      <section className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#132623]">
            <CloudRain className="h-4 w-4 text-[#0F766E]" />
            未来 72 小时气象康养护航
          </h3>
          <span className="text-xs font-medium text-[#435A55] tabular-nums">
            {liveView.weatherCare.liveWeather} {liveView.weatherCare.liveTemp}℃ · 湿度{' '}
            {liveView.weatherCare.humidity}%
          </span>
        </div>

        <div className="mt-2.5 space-y-2">
          {liveView.weatherCare.alerts.map((al) => (
            <div
              key={al.code}
              className={`rounded-lg border px-3 py-2 text-xs ${
                al.severity === 'critical' || al.severity === 'high'
                  ? 'border-[#F2C3C0] bg-[#FCECEB] text-[#991B1B]'
                  : al.severity === 'moderate'
                    ? 'border-[#F2D6B3] bg-[#FDF3E7] text-[#9A530A]'
                    : 'border-[#BFE3DC] bg-[#E6F4F1] text-[#0F5D56]'
              }`}
            >
              <div className="font-semibold">{al.title}</div>
              <div className="mt-0.5">{al.detail}</div>
              <div className="mt-1 font-medium">出行建议：{al.action}</div>
            </div>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {liveView.weatherCare.forecasts.slice(0, 3).map((f) => (
            <div
              key={f.date}
              className="rounded-lg border border-[#E3EAE7] bg-[#F6F8F7] p-2 text-xs"
            >
              <div className="flex items-center justify-between font-medium text-[#132623]">
                <span>{f.date.slice(5)}</span>
                <span className="text-[#6C807B]">周{f.week}</span>
              </div>
              <div className="mt-1 text-[#435A55]">
                {f.dayWeather} ·{' '}
                <span className="font-semibold text-[#132623] tabular-nums">
                  {f.nightTemp}~{f.dayTemp}℃
                </span>
              </div>
              <div className="mt-1 text-[11px] leading-snug text-[#6C807B]">
                {f.recommendedWindow}
              </div>
            </div>
          ))}
        </div>

        {/* Shareable Family Card */}
        <div className="mt-3 rounded-lg border border-dashed border-[#B6C7C1] bg-[#FAFBFB] p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#132623]">子女关怀短卡片</span>
            <button
              type="button"
              onClick={copyFamilyCard}
              className="inline-flex items-center gap-1 rounded border border-[#D8E2DE] bg-white px-2 py-0.5 text-[11px] font-medium text-[#0F766E] hover:bg-[#E6F4F1]"
            >
              {copiedCard ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copiedCard ? '已复制' : '复制发给父母'}
            </button>
          </div>
          <p className="mt-1.5 leading-relaxed text-[#435A55]">
            {liveView.weatherCare.familyShareCard}
          </p>
        </div>
      </section>

      {/* Human-in-the-Loop Offline Viewing Checklist */}
      <section className="rounded-xl border border-[#D8E2DE] bg-white p-4">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-1.5 text-sm font-bold text-[#132623]">
            <CheckSquare className="h-4 w-4 text-[#0F766E]" />
            线下看房补充核查清单（人机闭环）
          </h3>
          <span className="text-[11px] text-[#6C807B]">坦诚地图边界</span>
        </div>
        <div className="mt-2.5 space-y-2">
          {liveView.offlineChecklist.map((item) => {
            const checked = Boolean(checkedIds[item.id]);
            return (
              <label
                key={item.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#E3EAE7] p-2.5 text-xs hover:bg-[#F6F8F7]"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setCheckedIds((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                  }
                  className="mt-0.5 h-3.5 w-3.5 accent-[#0F766E]"
                />
                <div className={checked ? 'line-through opacity-60' : ''}>
                  <div className="flex items-center gap-1.5 font-medium text-[#132623]">
                    <span className="rounded bg-[#EDF2F0] px-1.5 py-0.5 text-[10px] text-[#435A55]">
                      {item.category}
                    </span>
                    <span>{item.question}</span>
                  </div>
                  <div className="mt-1 flex items-start gap-1 text-[11px] text-[#6C807B]">
                    <Info className="mt-0.5 h-3 w-3 shrink-0" />
                    <span>{item.whyMapCannotSee}</span>
                  </div>
                </div>
              </label>
            );
          })}
        </div>
      </section>
    </div>
  );
};
