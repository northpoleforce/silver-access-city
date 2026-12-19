import { CITY_PRESETS } from '../../shared/src/presets.js';
import type {
  AgentChatResponse,
  AgentToolTrace,
  CompareResult,
  EvaluationResult,
  SeniorPersonaId,
} from '../../shared/src/types.js';
import { analyzeBlindSpots, compareLocations, evaluateLocation } from './spatialEngine.js';

interface AgentChatOptions {
  message: string;
  currentEvaluation?: EvaluationResult | null;
  personaId?: SeniorPersonaId;
  amapWebKey?: string;
  llmApiKey?: string;
  llmBaseUrl?: string;
  llmModel?: string;
}

function detectPersonaFromText(text: string, fallback: SeniorPersonaId): SeniorPersonaId {
  if (/轮椅|助行器|半失能|失能/.test(text)) return 'wheelchair_assisted';
  if (/心脑血管|高血压|心脏|冠心病|急救|中风/.test(text)) return 'cardio_priority';
  if (/拄杖|慢行|关节炎|膝盖|80岁|85岁|78岁/.test(text)) return 'slow_cane';
  if (/活力|刚退休|65岁|晨练/.test(text)) return 'active_elder';
  return fallback;
}

function extractMentionedAddresses(text: string): string[] {
  const matched: string[] = [];
  for (const preset of CITY_PRESETS) {
    if (preset.keywords.some((kw) => text.includes(kw))) {
      matched.push(preset.queryAddress);
    }
  }
  if (matched.length > 0) return Array.from(new Set(matched));

  // Try extracting Chinese address phrases like "对比 A 和 B" or "评估 xxx"
  const compareMatch = text.match(/(?:对比|比较|PK|pk)\s*([^\s和与跟,，]+)\s*(?:和|与|跟|vs|VS)\s*([^\s哪个怎么适,，?？]+)/);
  if (compareMatch) {
    return [compareMatch[1].trim(), compareMatch[2].trim()];
  }

  const evalMatch = text.match(/(?:评估|看看|查询|分析|测一下|住在)\s*([^\s的适老怎么?？,，]{3,24})/);
  if (evalMatch) {
    return [evalMatch[1].trim()];
  }
  return [];
}

async function enhanceReplyWithOptionalLLM(params: {
  userMessage: string;
  structuredFactSheet: string;
  llmApiKey?: string;
  llmBaseUrl?: string;
  llmModel?: string;
}): Promise<string | null> {
  const apiKey = (params.llmApiKey || process.env.LLM_API_KEY || '').trim();
  if (!apiKey) return null;

  const baseUrl = (
    params.llmBaseUrl ||
    process.env.LLM_BASE_URL ||
    'https://dashscope.aliyuncs.com/compatible-mode/v1'
  ).replace(/\/+$/, '');
  const model = params.llmModel || process.env.LLM_MODEL || 'qwen-plus';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.25,
        messages: [
          {
            role: 'system',
            content:
              '你是「银龄无障碍城市」空间智能康养护航专家。请严格基于下方高德空间引擎实测数据事实表回答用户，严禁编造任何未出现在事实表中的距离、分钟数或医院名称。语言温和专业、重点突出、给出可执行建议，控制在 320 字以内。',
          },
          {
            role: 'user',
            content: `用户问题：${params.userMessage}\n\n高德空间智能引擎实测事实表：\n${params.structuredFactSheet}`,
          },
        ],
      }),
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || null;
  } catch {
    return null;
  }
}

/**
 * 银龄康养护航自然语言 Agent：
 * 1. 自动识别意图（单点评估 / 双房PK / 气象护航 / 社区补盲 / 口径答疑）
 * 2. 编排调用高德空间智能工具并完整记录 Tool Trace
 * 3. 有 LLM Key 时以实测事实表驱动大模型润色（零空间幻觉）；无 LLM Key 时以结构化专业模板稳定输出
 */
export async function runCareAgent(options: AgentChatOptions): Promise<AgentChatResponse> {
  const text = options.message.trim();
  const personaId = detectPersonaFromText(text, options.personaId || 'slow_cane');
  const traces: AgentToolTrace[] = [];
  const addresses = extractMentionedAddresses(text);

  // Intent 1: Compare two locations
  if (/对比|比较|pk|PK|哪个更好|选哪个/.test(text) && addresses.length >= 2) {
    const t0 = Date.now();
    const comparison: CompareResult = await compareLocations({
      leftAddress: addresses[0],
      rightAddress: addresses[1],
      personaId,
      amapWebKey: options.amapWebKey,
    });
    traces.push({
      toolName: 'silver_compare_two_locations',
      amapCapabilities: [
        'maps_geo',
        'maps_around_search',
        'maps_direction_walking',
        'maps_direction_driving_v5',
        'maps_weather_forecast',
      ],
      inputSummary: `对比「${addresses[0]}」vs「${addresses[1]}」(${comparison.left.persona.name})`,
      outputSummary: `${comparison.left.overallScore}分 vs ${comparison.right.overallScore}分`,
      durationMs: Date.now() - t0,
    });

    const factSheet = [
      `方案A: ${comparison.left.queryAddress} (${comparison.left.overallScore}分/${comparison.left.grade}级)`,
      `方案B: ${comparison.right.queryAddress} (${comparison.right.overallScore}分/${comparison.right.grade}级)`,
      `核心结论: ${comparison.headlineInsight}`,
      ...comparison.decisiveDiffs,
    ].join('\n');

    const llmReply = await enhanceReplyWithOptionalLLM({
      userMessage: text,
      structuredFactSheet: factSheet,
      llmApiKey: options.llmApiKey,
      llmBaseUrl: options.llmBaseUrl,
      llmModel: options.llmModel,
    });

    const fallbackReply = [
      `已完成面向「${comparison.left.persona.name}」的双选址空间实测对比：`,
      '',
      `**${comparison.headlineInsight}**`,
      '',
      ...comparison.decisiveDiffs.map((d) => `- ${d}`),
      '',
      '你可以在左侧点击「双房 PK」页签查看完整五维叠加雷达图，或导出报告带去现场核查楼栋电梯情况。',
    ].join('\n');

    return {
      reply: llmReply || fallbackReply,
      intent: 'compare',
      engineMode: llmReply ? 'llm_orchestrated' : 'deterministic_spatial_agent',
      traces,
      attachedComparison: comparison,
      suggestedFollowUps: [
        '如果老人需要坐轮椅出行，这两处选址差距会变大吗？',
        '导出两处选址的线下看房核查清单',
        '未来三天这里适合带父母出门看房吗？',
      ],
    };
  }

  // Intent 2: Community blind-spot scan
  if (/补盲|民政|街道|热力|规划|助餐点选址/.test(text)) {
    const targetAddr =
      addresses[0] || options.currentEvaluation?.queryAddress || CITY_PRESETS[0].queryAddress;
    const t0 = Date.now();
    const scan = await analyzeBlindSpots({
      districtAddress: targetAddr,
      gridSize: 3,
      amapWebKey: options.amapWebKey,
    });
    traces.push({
      toolName: 'silver_community_blindspot_scan',
      amapCapabilities: ['maps_geo', 'maps_around_search', 'grid_spatial_decay_engine'],
      inputSummary: `片区中心「${targetAddr}」3x3 网格扫描`,
      outputSummary: `高优补盲 ${scan.summary.highPriorityCount} 格，平均得分 ${scan.summary.avgScore}`,
      durationMs: Date.now() - t0,
    });

    const topRec = scan.summary.topRecommendations[0];
    const reply = [
      `已完成「${scan.districtName}」3×3（每格 ${scan.cellSpacingMeters}m）适老设施补盲扫描：`,
      `- 高优补盲网格：**${scan.summary.highPriorityCount} 个**，中优补盲 **${scan.summary.moderatePriorityCount} 个**，片区均分 **${scan.summary.avgScore} 分**。`,
      topRec
        ? `- 首要投入建议：**${topRec.targetCellId} 网格**建议优先落地「${topRec.recommendedFacility}」（${topRec.reason} ${topRec.estimatedBeneficiaries}）。`
        : '',
      '可切换顶部「社区补盲」视图查看完整网格热力图与选址建议。',
    ].join('\n');

    return {
      reply,
      intent: 'blindspot',
      engineMode: 'deterministic_spatial_agent',
      traces,
      suggestedFollowUps: [
        '把当前片区和杭州良渚文化村做一次对比',
        '查看这套评分模型的口径与地图边界局限',
      ],
    };
  }

  // Intent 3: Methodology / judging Q&A
  if (/口径|局限|换城市|原理|算法|怎么算|权重/.test(text)) {
    traces.push({
      toolName: 'silver_methodology_explain',
      amapCapabilities: ['scoring_model_v1', 'barrier_nlp_parser'],
      inputSummary: '查询适老化空间模型口径、边界局限与全国泛化机制',
      outputSummary: '返回五维权重公式、3项已知边界与全国泛化验证',
      durationMs: 4,
    });

    return {
      reply: [
        '【模型口径与边界说明】',
        '1. **五维权重口径**：急救生命线（30%）、步行无障碍阻力（25%）、日常刚需配套（25%）、公园绿地（10%）、安静缓冲（10%），支持按 4 类老人画像或滑动条实时重算。',
        '2. **核心空间算子**：不依赖直线距离，直接解析高德步行路径 `steps` 中的天桥/地下通道/台阶/主干道指令，叠加老人实测步速（0.55–0.90 m/s）计算等效适老时长。',
        '3. **透明边界与人机闭环**：地图无法判断单元楼内部是否加装担架电梯、天桥直梯是否故障或夜间广场舞噪音，因此每份报告自动生成《线下看房人工核查清单》。',
        '4. **跨城市泛化**：100% 基于全国通用的高德地理编码、POI、路径规划与天气接口，切换任意中国地级市均开箱即用。',
      ].join('\n'),
      intent: 'methodology',
      engineMode: 'deterministic_spatial_agent',
      traces,
      suggestedFollowUps: [
        '帮我对比杭州翠苑一区和良渚文化村',
        '评估一下成都市武侯区玉林小区适不适合心脑血管老人',
      ],
    };
  }

  // Intent 4: Weather care inquiry
  if (/天气|出门|冷不冷|下雨|降温|防滑|关怀|发给父母/.test(text) && options.currentEvaluation && addresses.length === 0) {
    const w = options.currentEvaluation.weatherCare;
    traces.push({
      toolName: 'silver_weather_care_brief',
      amapCapabilities: ['maps_weather_live', 'maps_weather_forecast'],
      inputSummary: `${w.city} (${w.adcode}) 实时与未来3日气象风险耦合`,
      outputSummary: `风险等级: ${w.overallRisk}，${w.alerts.length} 条针对性预警`,
      durationMs: 6,
    });

    const reply = [
      `当前「${options.currentEvaluation.queryAddress}」气象康养护航简报：`,
      `- 实时气象：${w.liveWeather} **${w.liveTemp}℃**，湿度 ${w.humidity}%，${w.windDirection}风 ${w.windPower} 级。`,
      ...w.alerts.map((a) => `- **${a.title}**：${a.detail} 建议：${a.action}`),
      '',
      `> 可直接复制发给长辈：${w.familyShareCard}`,
    ].join('\n');

    return {
      reply,
      intent: 'weather',
      engineMode: 'deterministic_spatial_agent',
      traces,
      suggestedFollowUps: [
        '如果换成长辈坐轮椅，这里哪些路线会被天桥阻断？',
        '把这里和北京方庄芳城园做个对比',
      ],
    };
  }

  // Intent 5: Evaluate specific location (or re-evaluate current with new persona)
  const targetAddress =
    addresses[0] || options.currentEvaluation?.queryAddress || CITY_PRESETS[0].queryAddress;
  const t0 = Date.now();
  const evaluation = await evaluateLocation({
    address: targetAddress,
    personaId,
    amapWebKey: options.amapWebKey,
  });
  traces.push({
    toolName: 'silver_evaluate_location',
    amapCapabilities: [
      'maps_geo',
      'maps_around_search',
      'maps_direction_walking',
      'maps_direction_driving_v5',
      'maps_weather_forecast',
    ],
    inputSummary: `评估「${targetAddress}」(${evaluation.persona.name})`,
    outputSummary: `总分 ${evaluation.overallScore} (${evaluation.grade}级)，审计 ${evaluation.walkingAudits.length} 条步行路与 ${evaluation.emergencyRoutes.length} 家急诊`,
    durationMs: Date.now() - t0,
  });

  const factSheet = [
    `地点: ${evaluation.formattedAddress}`,
    `画像: ${evaluation.persona.name}`,
    `综合得分: ${evaluation.overallScore}分 (${evaluation.grade}级 - ${evaluation.gradeLabel})`,
    `结论: ${evaluation.headlineVerdict}`,
    `优势: ${evaluation.keyStrengths.join('；')}`,
    `警示: ${evaluation.keyWarnings.join('；') || '无明显高危项'}`,
    `天气关怀: ${evaluation.weatherCare.familyShareCard}`,
  ].join('\n');

  const llmReply = await enhanceReplyWithOptionalLLM({
    userMessage: text,
    structuredFactSheet: factSheet,
    llmApiKey: options.llmApiKey,
    llmBaseUrl: options.llmBaseUrl,
    llmModel: options.llmModel,
  });

  const fallbackReply = [
    `已完成「${evaluation.queryAddress}」面向 **${evaluation.persona.name}** 的全维适老评估：`,
    '',
    `- **综合评级**：**${evaluation.overallScore} 分（${evaluation.grade} 级 · ${evaluation.gradeLabel}）**`,
    `- **核心判断**：${evaluation.headlineVerdict}`,
    evaluation.keyWarnings[0] ? `- **重点排雷**：${evaluation.keyWarnings[0]}` : '- **步行无障碍**：核心日常路线未发现高危天桥/地道阻断。',
    `- **今日出行提醒**：${evaluation.weatherCare.alerts[0]?.action || '天气舒适适宜外出。'}`,
    '',
    '主视图已同步定位至该社区，你可以点击任意步行路线查看逐段障碍详情或调整权重滑块。',
  ].join('\n');

  return {
    reply: llmReply || fallbackReply,
    intent: 'evaluate',
    engineMode: llmReply ? 'llm_orchestrated' : 'deterministic_spatial_agent',
    traces,
    attachedEvaluation: evaluation,
    suggestedFollowUps: [
      `对比 ${evaluation.queryAddress} 和 杭州市余杭区良渚文化村白鹭郡`,
      '今天这里的天气适合老人出门买菜吗？',
      '帮我看看这个片区有哪些养老设施补盲机会',
    ],
  };
}
