import type { CompareResult, EvaluationResult } from '../../shared/src/types.js';
import { auditLogger } from './auditLogger.js';

export function generateEvaluationMarkdownReport(evalRes: EvaluationResult): string {
  const logs = auditLogger.getByIds(evalRes.amapCallIds);
  const lines: string[] = [
    `# 银龄无障碍城市｜适老化 15 分钟生活圈深度评估报告`,
    '',
    `> **评估对象**：${evalRes.formattedAddress}`,
    `> **评估画像**：${evalRes.persona.name}（步速 ${evalRes.persona.walkingSpeedMps} m/s）`,
    `> **综合评级**：**${evalRes.overallScore} 分（${evalRes.grade} 级 · ${evalRes.gradeLabel}）**`,
    `> **数据源模式**：${evalRes.dataSourceMode === 'live_amap' ? '高德开放平台实时 API' : '全国8城实景沙盒验证数据集'} ｜ 评估时间：${evalRes.evaluatedAt}`,
    '',
    '## 一、综合结论与核心发现',
    '',
    evalRes.headlineVerdict,
    '',
    '### 突出优势',
    ...evalRes.keyStrengths.map((s) => `- ${s}`),
    '',
    '### 重点排雷与风险提示',
    ...(evalRes.keyWarnings.length > 0
      ? evalRes.keyWarnings.map((w) => `- ${w}`)
      : ['- 核心 15 分钟生活圈未发现明显高危空间短板']),
    '',
    '## 二、五维量化评分明细',
    '',
    '| 评估维度 | 得分 | 权重 | 加权贡献 | 核心诊断 |',
    '| :--- | :---: | :---: | :---: | :--- |',
    ...evalRes.dimensions.map(
      (d) => `| ${d.label} | **${d.score}** | ${d.weight}% | ${d.weightedContribution} | ${d.summary} |`,
    ),
    '',
    '## 三、高德真实步行阻力与「直线距离假象」审计',
    '',
    '| 目标地点 | 直线距离 | 实际步行 | 绕行率 | 天桥/地道 | 适老等效时长 | 膝盖友好度 | 直线是否误判 |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
    ...evalRes.walkingAudits.map(
      (w) =>
        `| ${w.targetName} | ${w.straightDistanceMeters}m | ${w.walkingDistanceMeters}m | ${w.detourRatio}x | ${w.overpassCount}天桥/${w.underpassCount}地道 | **${w.elderEquivalentMinutes}分** | ${w.kneeFriendlyScore} | ${w.straightLineMisjudged ? '是（超15分）' : '否'} |`,
    ),
    '',
    '## 四、黄金 15 分钟急救生命线分析（平峰 vs 晚高峰）',
    '',
    '| 急诊医院 | 等级 | 驾车距离 | 平峰耗时 | 晚高峰耗时 | 拥堵膨胀 | 备选路线 | 晚高峰15分达标 |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |',
    ...evalRes.emergencyRoutes.map(
      (h) =>
        `| ${h.name} | ${h.level} | ${h.drivingDistanceMeters}m | ${h.offPeakMinutes}分 | **${h.peakMinutes}分** | ${h.congestionRatio}x | ${h.alternativeRouteCount}条 | ${h.golden15MinPassPeak ? '达标' : '超时预警'} |`,
    ),
    '',
    '## 五、动态气象康养护航建议',
    '',
    `- **实时气象**：${evalRes.weatherCare.city} ${evalRes.weatherCare.liveWeather} ${evalRes.weatherCare.liveTemp}℃（湿度 ${evalRes.weatherCare.humidity}%，${evalRes.weatherCare.windDirection}风 ${evalRes.weatherCare.windPower}级）`,
    ...evalRes.weatherCare.alerts.map((a) => `- **${a.title}**：${a.detail} 行动建议：${a.action}`),
    '',
    `> **子女转发关怀卡片**：${evalRes.weatherCare.familyShareCard}`,
    '',
    '## 六、子女线下看房 / 机构尽调补充核查清单（人机闭环）',
    '',
    '| 优先级 | 类别 | 现场核查事项 | 地图能力边界说明 |',
    '| :---: | :---: | :--- | :--- |',
    ...evalRes.offlineChecklist.map(
      (c) => `| ${c.priority} | ${c.category} | ${c.question} | ${c.whyMapCannotSee} |`,
    ),
    '',
    '## 七、透明口径声明与高德 API 调用存证',
    '',
    ...evalRes.limitations.map((l) => `- ${l}`),
    '',
    `本次评估共触发 **${logs.length}** 次高德空间能力调用（${logs.map((l) => l.endpoint).join(' / ')}）。`,
  ];

  return lines.join('\n');
}

export function generateCompareMarkdownReport(cmp: CompareResult): string {
  return [
    '# 银龄无障碍城市｜双选址适老化对比决策报告',
    '',
    `> **方案 A**：${cmp.left.queryAddress}（**${cmp.left.overallScore} 分 · ${cmp.left.grade} 级**）`,
    `> **方案 B**：${cmp.right.queryAddress}（**${cmp.right.overallScore} 分 · ${cmp.right.grade} 级**）`,
    `> **核心结论**：${cmp.headlineInsight}`,
    '',
    '## 五维分数对比',
    '',
    '| 维度 | 方案 A | 方案 B | 分差 (A-B) | 占优方 |',
    '| :--- | :---: | :---: | :---: | :---: |',
    ...cmp.dimensionDeltas.map(
      (d) =>
        `| ${d.label} | ${d.leftScore} | ${d.rightScore} | ${d.delta > 0 ? `+${d.delta}` : d.delta} | ${d.winner === 'left' ? '方案 A' : d.winner === 'right' ? '方案 B' : '持平'} |`,
    ),
    '',
    '## 决定性差异洞察',
    ...cmp.decisiveDiffs.map((x) => `- ${x}`),
  ].join('\n');
}
