import type { BlindSpotAnalysisResult, CompareResult, EvaluationResult, VisitRecord } from './types.js';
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

export function generateGridWorksheet(r: EvaluationResult, grid: BlindSpotAnalysisResult) {
  const priorities = grid.summary.topRecommendations;
  const missing = grid.cells[0]?.missingCategories ?? [];
  return [
    '# 银龄生活圈 · 社区走访单',
    '',
    `> ${sourceText(r)}。${timeLabel(r.evaluatedAt)}（北京时间）· ${safe(r.city)} · ${safe(r.queryAddress)}`,
    '',
    `${grid.gridSize} × ${grid.gridSize} 网格，北在上，相邻中心相隔 ${grid.cellSpacingMeters} 米。按已知点位的直线接近度安排补查方向。`,
    missing.length
      ? `未取得 ${missing.join('、')} 的有效点位，请先补录，不能据此断定周边没有。`
      : '本次检索覆盖四类服务，仍需确认营业状态和服务对象。',
    '',
    '## 先看哪些地方',
    '',
    ...(priorities.length
      ? priorities.map((p) => `- [ ] ${p.targetCellId} · ${p.recommendedFacility}。${p.reason}`)
      : ['已知服务不足两类，暂停排名。请先补查医院、买菜、药店与养老服务点。']),
    '',
    '## 现场记录',
    '',
    '| 编号 | 方向 | 接近度 | 建议核实 | 观察日期与问题 | 后续行动及复核日 |',
    '| --- | --- | ---: | --- | --- | --- |',
    ...grid.cells.map(
      (c) => `| ${c.cellId} | ${c.label} | ${c.overallScore ?? '待查'} | ${c.deficitCategory} |  |  |`,
    ),
    '',
    '## 走访要点',
    '',
    '- [ ] 核对网格外是否有更近的设施，记录开放时间、服务资格、预约与费用。',
    '- [ ] 从常用公共出入口试走，记录坡道、台阶、电梯状态和安全过街等待。',
    '- [ ] 区分亲眼所见、口头信息与未核实事项，遇到危险立即停止。',
    '- [ ] 整理问题、责任岗位和回访日期，不填写姓名、私人门牌、电话或健康信息。',
    '',
    '直线接近度使用已知点位，不含人口、拥堵、服务容量和实走数据。地图边缘可能低估覆盖，不推算受益人数或指导财政选址。',
    '',
  ].join('\n');
}
