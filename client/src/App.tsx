import React, { useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeftRight,
  BarChart3,
  Bot,
  Building2,
  Compass,
  KeyRound,
  Loader2,
  MapPin,
  Search,
  Type,
} from 'lucide-react';
import { INSTITUTION_SCENARIOS, SENIOR_PERSONAS } from '../../shared/src/scoring';
import type {
  CompareResult,
  EvaluationResult,
  InstitutionScenarioId,
  SeniorPersonaId,
} from '../../shared/src/types';
import { api, loadRuntimeKeys, type HealthStatus, type MetaPayload, type RuntimeKeysConfig } from './api';
import { SpatialMap } from './components/SpatialMap';
import { EvaluationPanel } from './components/EvaluationPanel';
import { CompareView } from './components/CompareView';
import { BlindSpotView } from './components/BlindSpotView';
import { BenchmarkView } from './components/BenchmarkView';
import { CareAgentDrawer } from './components/CareAgentDrawer';
import { ApiAuditDrawer } from './components/ApiAuditDrawer';
import { SettingsModal } from './components/SettingsModal';

type NavTab = 'evaluate' | 'compare' | 'blindspot' | 'benchmark';

function downloadTextFile(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('evaluate');
  const [seniorLargeFont, setSeniorLargeFont] = useState(false);
  const [personaId, setPersonaId] = useState<SeniorPersonaId>('slow_cane');
  const [scenarioId, setScenarioId] = useState<InstitutionScenarioId>('family_home');
  const [addressInput, setAddressInput] = useState('杭州市西湖区翠苑一区');
  const [cityInput, setCityInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [meta, setMeta] = useState<MetaPayload | null>(null);
  const [runtimeKeys, setRuntimeKeys] = useState<RuntimeKeysConfig>(() => loadRuntimeKeys());

  const [evaluation, setEvaluation] = useState<EvaluationResult | null>(null);
  const [comparison, setComparison] = useState<CompareResult | null>(null);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);

  const [agentOpen, setAgentOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    document.documentElement.classList.toggle('senior-large-font', seniorLargeFont);
  }, [seniorLargeFont]);

  useEffect(() => {
    api.health().then(setHealth).catch(() => {});
    api.meta().then(setMeta).catch(() => {});
  }, []);

  const runEvaluate = async (
    targetAddress = addressInput,
    targetCity = cityInput,
    targetPersona = personaId,
  ) => {
    if (!targetAddress.trim()) return;
    setLoading(true);
    setError(null);
    setSelectedRouteId(null);
    try {
      const res = await api.evaluate({
        address: targetAddress.trim(),
        city: targetCity.trim() || undefined,
        personaId: targetPersona,
      });
      setEvaluation(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : '空间评估失败，请稍后重试');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runEvaluate('杭州市西湖区翠苑一区', '', 'slow_cane');
  }, []);

  const handlePersonaChange = (nextPersona: SeniorPersonaId) => {
    setPersonaId(nextPersona);
    if (activeTab === 'evaluate' && addressInput.trim()) {
      runEvaluate(addressInput, cityInput, nextPersona);
    }
  };

  const handleExportEval = async (ev: EvaluationResult) => {
    try {
      const { markdown } = await api.exportMarkdownReport('evaluate', ev);
      downloadTextFile(`银龄适老评估报告_${ev.city}_${ev.queryAddress.slice(0, 12)}.md`, markdown);
    } catch {
      setError('导出报告失败');
    }
  };

  const handleExportCompare = async (cmp: CompareResult) => {
    try {
      const { markdown } = await api.exportMarkdownReport('compare', cmp);
      downloadTextFile(`银龄双选址PK报告_${cmp.left.city}.md`, markdown);
    } catch {
      setError('导出对比报告失败');
    }
  };

  const effectiveJsKey = runtimeKeys.amapJsKey || health?.amapJsKey || '';
  const effectiveJsSec = runtimeKeys.amapJsSecurityCode || health?.amapJsSecurityCode || '';
  const isLiveConfigured = Boolean(runtimeKeys.amapWebKey || health?.liveAmapConfigured);

  return (
    <div className="flex min-h-screen flex-col bg-[#F6F8F7] text-[#132623]">
      {/* Top Civic Cartography Command Bar */}
      <header className="sticky top-0 z-30 border-b border-[#D8E2DE] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
          {/* Brand Identity */}
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F766E] text-white">
              <Compass className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-[#132623]">
                  银龄无障碍城市
                </h1>
                <span className="hidden rounded border border-[#BFE3DC] bg-[#E6F4F1] px-1.5 py-0.5 text-[10px] font-semibold text-[#0F766E] sm:inline-block">
                  SilverAccess City
                </span>
              </div>
              <p className="text-[11px] text-[#6C807B]">
                基于高德空间智能的适老化 15 分钟生活圈评估与康养护航 Agent
              </p>
            </div>
          </div>

          {/* Primary Navigation Tabs */}
          <nav className="flex items-center gap-1 rounded-lg bg-[#EDF2F0] p-1 text-xs">
            {[
              { id: 'evaluate' as const, label: '单点诊断', icon: MapPin },
              { id: 'compare' as const, label: '双房 PK', icon: ArrowLeftRight },
              { id: 'blindspot' as const, label: '社区补盲', icon: Building2 },
              { id: 'benchmark' as const, label: '基准实证与商业', icon: BarChart3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition-colors ${
                    active
                      ? 'bg-white text-[#0F766E] shadow-2xs'
                      : 'text-[#435A55] hover:text-[#132623]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Utility Actions */}
          <div className="flex items-center gap-1.5 text-xs">
            <button
              type="button"
              onClick={() => setSeniorLargeFont((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium transition-colors ${
                seniorLargeFont
                  ? 'border-[#0F766E] bg-[#E6F4F1] text-[#0F766E]'
                  : 'border-[#D8E2DE] bg-white text-[#435A55] hover:bg-[#F6F8F7]'
              }`}
              title="切换适老化大字模式"
            >
              <Type className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{seniorLargeFont ? '标准字号' : '长辈大字'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAuditOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#D8E2DE] bg-white px-2.5 py-1.5 font-medium text-[#435A55] hover:bg-[#F6F8F7]"
              title="查看高德 API 调用清单与实时存证日志"
            >
              <Activity className="h-3.5 w-3.5 text-[#0F766E]" />
              <span className="hidden md:inline">高德调用存证</span>
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 font-medium ${
                isLiveConfigured
                  ? 'border-[#BFE3DC] bg-[#E6F4F1] text-[#0F766E]'
                  : 'border-[#D8E2DE] bg-white text-[#435A55] hover:bg-[#F6F8F7]'
              }`}
              title="配置高德 Web/JS Key 切换实时模式"
            >
              <KeyRound className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">
                {isLiveConfigured ? '高德实时已启用' : '配置高德 Key'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAgentOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#132623] px-3 py-1.5 font-medium text-white hover:bg-[#1E3B36]"
            >
              <Bot className="h-3.5 w-3.5 text-[#5EEAD4]" />
              康养护航 Agent
            </button>
          </div>
        </div>

        {/* Sub-Toolbar: Persona + Scenario Selector (visible on Evaluate & Compare) */}
        {(activeTab === 'evaluate' || activeTab === 'compare') && (
          <div className="border-t border-[#EDF2F0] bg-[#FAFBFB]">
            <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-semibold text-[#435A55]">长辈画像：</span>
                {Object.values(SENIOR_PERSONAS).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePersonaChange(p.id)}
                    className={`rounded-full border px-2.5 py-0.5 transition-colors ${
                      personaId === p.id
                        ? 'border-[#0F766E] bg-[#0F766E] font-medium text-white'
                        : 'border-[#D8E2DE] bg-white text-[#435A55] hover:border-[#0F766E]'
                    }`}
                    title={p.tagline}
                  >
                    {p.name}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-[#6C807B]">业务视角：</span>
                <select
                  value={scenarioId}
                  onChange={(e) => setScenarioId(e.target.value as InstitutionScenarioId)}
                  className="rounded-md border border-[#D8E2DE] bg-white px-2 py-1 text-xs text-[#132623] focus:border-[#0F766E] focus:outline-none"
                >
                  {Object.values(INSTITUTION_SCENARIOS).map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Main Content Area */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 p-4">
        {activeTab === 'evaluate' && (
          <div className="space-y-4">
            {/* Search & Cross-City Preset Strip */}
            <div className="rounded-xl border border-[#D8E2DE] bg-white p-3.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runEvaluate();
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <input
                  type="text"
                  value={cityInput}
                  onChange={(e) => setCityInput(e.target.value)}
                  placeholder="城市（可选，如 苏州）"
                  className="w-36 rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] px-3 py-2 text-sm text-[#132623] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                />
                <div className="relative min-w-[240px] flex-1">
                  <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-[#6C807B]" />
                  <input
                    type="text"
                    value={addressInput}
                    onChange={(e) => setAddressInput(e.target.value)}
                    placeholder="输入全国任意小区、养老院或街道地址（配置高德 Key 即实时全国查询）"
                    className="w-full rounded-lg border border-[#D8E2DE] bg-[#FAFBFB] py-2 pl-9 pr-3 text-sm text-[#132623] focus:border-[#0F766E] focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-medium text-white hover:bg-[#0D655E] disabled:opacity-60"
                >
                  {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                  开始适老评估
                </button>
              </form>

              {/* 8-City Verified Presets */}
              <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[#6C807B]">全国 8 城实景验证样本：</span>
                {(
                  meta?.presets || [
                    { id: 'hz-cuiyuan', queryAddress: '杭州市西湖区翠苑一区', city: '杭州市', district: '西湖区' },
                    { id: 'hz-liangzhu', queryAddress: '杭州市余杭区良渚文化村白鹭郡', city: '杭州市', district: '余杭区' },
                    { id: 'bj-fangzhuang', queryAddress: '北京市丰台区方庄芳城园一区', city: '北京市', district: '丰台区' },
                    { id: 'bj-wangjing', queryAddress: '北京市朝阳区望京宏昌峻景(紧邻京密路)', city: '北京市', district: '朝阳区' },
                    { id: 'cd-yulin', queryAddress: '成都市武侯区玉林东路玉林小区', city: '成都市', district: '武侯区' },
                    { id: 'gz-dongshankou', queryAddress: '广州市越秀区东山口新河浦社区', city: '广州市', district: '越秀区' },
                    { id: 'wh-guanggu', queryAddress: '武汉市洪山区光谷关山大道保利时代', city: '武汉市', district: '洪山区' },
                    { id: 'sh-xuhui', queryAddress: '上海市徐汇区康健新村街道桂林东街', city: '上海市', district: '徐汇区' },
                    { id: 'sy-heping', queryAddress: '沈阳市和平区长白岛万科城', city: '沈阳市', district: '和平区' },
                    { id: 'xa-qujiang', queryAddress: '西安市雁塔区曲江池南路中海城', city: '西安市', district: '雁塔区' },
                  ]
                ).map((preset) => {
                  const isCurrent = evaluation?.queryAddress === preset.queryAddress;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => {
                        setAddressInput(preset.queryAddress);
                        setCityInput('');
                        runEvaluate(preset.queryAddress, '', personaId);
                      }}
                      className={`rounded-md border px-2 py-0.5 transition-colors ${
                        isCurrent
                          ? 'border-[#0F766E] bg-[#E6F4F1] font-semibold text-[#0F766E]'
                          : 'border-[#E3EAE7] bg-[#F6F8F7] text-[#435A55] hover:border-[#0F766E] hover:text-[#0F766E]'
                      }`}
                    >
                      {preset.city.replace(/市$/, '')}·{preset.district.replace(/区$/, '')}
                    </button>
                  );
                })}
              </div>

              {error && (
                <div className="mt-2.5 rounded-lg bg-[#FCECEB] px-3 py-2 text-xs text-[#C4332B]">
                  {error}
                </div>
              )}
            </div>

            {/* Asymmetric Map-First Split Workbench (58% Map / 42% Diagnostics) */}
            {evaluation && (
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
                <div className="lg:sticky lg:top-[116px] lg:h-[calc(100vh-136px)]">
                  <SpatialMap
                    evaluation={evaluation}
                    selectedRouteId={selectedRouteId}
                    onSelectRoute={setSelectedRouteId}
                    amapJsKey={effectiveJsKey}
                    amapJsSecurityCode={effectiveJsSec}
                  />
                </div>

                <div>
                  <EvaluationPanel
                    evaluation={evaluation}
                    scenarioId={scenarioId}
                    selectedRouteId={selectedRouteId}
                    onSelectRoute={setSelectedRouteId}
                    onExportReport={handleExportEval}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === 'compare' && (
          <CompareView
            personaId={personaId}
            initialComparison={comparison}
            onComparisonReady={setComparison}
            onExportCompare={handleExportCompare}
          />
        )}

        {activeTab === 'blindspot' && <BlindSpotView />}

        {activeTab === 'benchmark' && <BenchmarkView />}
      </main>

      {/* Footer */}
      <footer className="border-t border-[#D8E2DE] bg-white px-4 py-2.5 text-center text-[11px] text-[#6C807B]">
        银龄无障碍城市 (SilverAccess City) · 2026 高德空间智能开发者大赛「探图者计划」参赛作品 ·
        支持高德 Web API / JS API 2.0 / MCP Server / CLI 四端协同
      </footer>

      {/* Drawers & Modals */}
      <CareAgentDrawer
        open={agentOpen}
        onClose={() => setAgentOpen(false)}
        personaId={personaId}
        currentEvaluation={evaluation}
        onApplyEvaluation={(ev) => {
          setEvaluation(ev);
          setAddressInput(ev.queryAddress);
          setActiveTab('evaluate');
        }}
        onApplyComparison={(cmp) => {
          setComparison(cmp);
          setActiveTab('compare');
        }}
      />

      <ApiAuditDrawer open={auditOpen} onClose={() => setAuditOpen(false)} />

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(cfg) => {
          setRuntimeKeys(cfg);
          if (addressInput.trim()) {
            runEvaluate(addressInput, cityInput, personaId);
          }
        }}
      />
    </div>
  );
}
