import type { CompareResult, EvaluationResult, VisitRecord } from './types.js';
import { scoreText, sourceText } from './analysis.js';
import { observations, restSummary } from './fieldNotes.js';
import { poiLabels } from './scoring.js';

function safe(text: string) {
  return text.replace(/[\r\n]+/g, ' ').replace(/[\\|*_[\]<>`]/g, '\\$&');
}
export const timeLabel = (iso: string) =>
  new Date(iso).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
export function generateEvaluationMarkdownReport(r: EvaluationResult, record: VisitRecord = {}) {
  return [
    '# 银龄无障碍城市 · 15 分钟生活圈',
    '',
    `> ${sourceText(r)}。报告依据 ${timeLabel(r.evaluatedAt)}（北京时间）的查询结果。`,
    '',
    `## ${safe(r.queryAddress)}`,
    safe(r.formattedAddress),
    '',
    `${r.persona.name} · ${r.persona.walkingSpeedMps} 米/秒 · ${scoreText(r)}`,
    '',
    r.headlineVerdict,
    restSummary(r),
    ...r.keyWarnings.map((s) => '- ' + safe(s)),
    '',
    '## 常走的路线',
    '',
    '| 去哪里 | 目的地 | 直线 | 路线 | 单程估时 | 其中障碍加时 | 需要留意 |',
    '|---|---|---:|---:|---:|---:|---|',
    ...r.walkingAudits.map(
      (a) =>
        `| ${poiLabels[a.category]} | ${safe(a.targetName)} | ${a.straightDistanceMeters} 米 | ${a.walkingDistanceMeters} 米 | ${a.elderEquivalentMinutes} 分钟 | ${a.barrierPenaltyMinutes} 分钟 | ${a.barriers.map((b) => safe(b.label)).join('、') || '仍需现场确认'} |`,
    ),
    '',
    '单程估时按路线距离、设定步速和障碍加时计算，不含购物、排队或休息。轮椅遇高差需核实电梯，不计入 15 分钟内。',
    '',
    '## 各项得分',
    '',
    '| 项目 | 得分 | 权重 | 依据 |',
    '|---|---:|---:|---|',
    ...r.dimensions.map(
      (d) =>
        `| ${d.label} | ${d.available ? d.score : '缺资料'} | ${d.weight}% | ${d.available ? safe(d.summary) : '不参与评分'} |`,
    ),
    '',
    '## 就医与天气',
    '',
    ...(r.emergencyRoutes.length
      ? r.emergencyRoutes.map((h) => `- ${safe(h.name)}，普通驾车约 ${h.drivingMinutes} 分钟`)
      : ['本次未取得医院车程。']),
    '',
    safe(r.weatherCare?.familyShareCard ?? '未取得天气，请查本地气象预报。'),
    '',
    '## 现场核查',
    '',
    ...observations(r, record).map((s) => '- ' + safe(s)),
    '',
    ...r.offlineChecklist.map(
      (c) =>
        `- ${record.checks?.[c.id]?.answer === 'pass' ? '已确认' : record.checks?.[c.id]?.answer === 'issue' ? '有问题' : '待确认'} · ${safe(c.question)} ${safe(record.checks?.[c.id]?.note || '')}`,
    ),
    '',
    '## 使用范围',
    ...r.limitations.map((s) => '- ' + s),
    '',
    `本次评估关联 ${r.evidence.length} 次高德请求，含 ${r.evidence.filter((e) => e.status === 'error').length} 次失败。不含后续按需加载的地图。`,
    ...r.evidence.map(
      (e) =>
        `- ${e.timestamp} · ${e.toolName} · ${e.endpoint} · ${e.status} · ${e.latencyMs} ms · ${e.summary}`,
    ),
    '',
  ].join('\n');
}
export function generateCompareMarkdownReport(c: CompareResult, warning = '') {
  return [
    '# 两地生活圈对比',
    '',
    ...(warning ? ['> ' + safe(warning), ''] : []),
    safe(c.headlineInsight),
    ...c.decisiveDiffs.map((v) => '- ' + v),
    '',
    '## A',
    generateEvaluationMarkdownReport(c.left),
    '## B',
    generateEvaluationMarkdownReport(c.right),
  ].join('\n');
}
