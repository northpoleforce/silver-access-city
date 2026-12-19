import { estimateTrip } from '../../shared/src/barrierParser.js';
import {
  compareResults,
  gridFor,
  profile,
  reprofile,
  scoreText,
  sourceText,
} from '../../shared/src/analysis.js';
import { matchPresetByAddress } from '../../shared/src/presets.js';
import { poiLabels } from '../../shared/src/scoring.js';
import { urgent, emergencyMessage } from '../../shared/src/safety.js';
import type {
  AgentChatResponse,
  AgentToolTrace,
  EvaluationResult,
  SeniorPersonaId,
  ScoreWeights,
  PoiCategory,
} from '../../shared/src/types.js';
import { evaluateLocation } from './spatialEngine.js';

export interface AgentChatOptions {
  message: string;
  currentEvaluation?: EvaluationResult | null;
  comparisonTarget?: EvaluationResult;
  personaId?: SeniorPersonaId;
  speed?: number;
  customWeights?: Partial<ScoreWeights>;
}
function detectPersona(text: string, fallback: SeniorPersonaId): SeniorPersonaId {
  if (/轮椅|助行器/.test(text)) return 'wheelchair_assisted';
  if (/心脑血管|高血压|就医优先/.test(text)) return 'cardio_priority';
  if (/拄杖|拐杖|慢行|膝盖/.test(text)) return 'slow_cane';
  if (/轻松步行|活力/.test(text)) return 'active_elder';
  return fallback;
}
function purpose(text: string): PoiCategory | undefined {
  if (/药店|买药|配药|取药|药房/.test(text)) return 'pharmacy';
  if (/菜场|买菜|生鲜|菜市场/.test(text)) return 'fresh_market';
  if (/公园|散步|遛弯/.test(text)) return 'park';
  if (/社区医院|卫生|诊所/.test(text)) return 'community_clinic';
  if (/食堂|养老服务|助餐/.test(text)) return 'elder_care';
}
export async function runCareAgent(o: AgentChatOptions): Promise<AgentChatResponse> {
  const text = o.message.trim(),
    traces: AgentToolTrace[] = [];
  const answer = (
    intent: AgentChatResponse['intent'],
    reply: string,
    extra: Partial<AgentChatResponse> = {},
  ): AgentChatResponse => ({
    intent,
    reply,
    traces,
    engineMode: 'deterministic_spatial_agent',
    suggestedFollowUps: ['买药要走多久？', '有哪些路需要核实电梯？', '给家人写一条天气提醒'],
    ...extra,
  });
  if (urgent(text)) return answer('emergency', emergencyMessage, { suggestedFollowUps: [] });
  if (/诊断|吃什么药|吃哪种药|用药|剂量|怎么治|药量/.test(text))
    return answer(
      'general',
      '我只做出行评估，无法诊断或给出用药建议。请向医生或药师咨询。若有急症请立即拨打当地急救电话，中国大陆为 120。',
    );
  const fallback = o.personaId ?? o.currentEvaluation?.persona.id ?? 'slow_cane';
  const personaId = detectPersona(text, fallback);
  const speed = personaId === fallback ? o.speed : undefined;
  const weights = personaId === fallback ? o.customWeights : undefined;
  const persona = profile(personaId, speed);
  const start = Date.now();
  const trace = (name: string, output: string) =>
    traces.push({
      toolName: name,
      amapCapabilities: [],
      inputSummary: persona.name,
      outputSummary: output,
      durationMs: Date.now() - start,
    });
  if (/口径|权重|怎么算|怎么计算|怎么算分|原理|换城|公式|评分方式|数据来源/.test(text)) {
    trace('评分说明', '本地计算，无新增地图请求');
    return answer(
      'methodology',
      `五维权重口径采用医院车程、步行负担、日常配套、休闲绿地和交通环境。按${persona.name}每秒 ${persona.walkingSpeedMps} 米估算，用路线米数除以步速和 60，再加天桥、台阶、过街等假设耗时。15 分钟只算单程。缺项会注明，未查到障碍也不能确认无障碍。换城市需要重新搜索设施并核实入口。`,
    );
  }
  const meters = text.match(/(\d{1,5})\s*米(?!\/|每|秒)/);
  if (meters) {
    const n = (re: RegExp) => {
      const match = text.match(re);
      return match ? Number(match[1] ?? 1) : 0;
    };
    const result = estimateTrip(
      {
        meters: Number(meters[1]),
        bridges: n(/(\d+)?(?:座|个)?(?:人行)?天桥/),
        tunnels: n(/(\d+)?(?:条|个)?地下通道/),
        stairs: n(/(\d+)?(?:段|处)?台阶/),
        crossings: n(/(\d+)?(?:处|个)?(?:过街|红绿灯)/),
        rest: Number(text.match(/休息\s*(\d+)\s*分/)?.[1] ?? 0),
      },
      persona,
    );
    trace('手算路线', `单程约 ${result.total} 分钟`);
    return answer(
      'calculator',
      `按你提供的 ${meters[1]} 米，${persona.name}每秒 ${persona.walkingSpeedMps} 米，单程约 ${result.total} 分钟，其中步行 ${result.walk} 分钟、障碍加时 ${result.extra} 分钟。${result.verify ? '请先确认坡道或电梯，暂不计入可达。' : result.within ? '在 15 分钟估算范围内。' : '超过 15 分钟。'}请在“手算路线”中核对障碍数量和休息时间。`,
    );
  }
  const compare = /比较|对比|哪(?:里|个).{0,5}(更好|适合)|PK/i.test(text);
  const pair = text.match(
    /(?:对比|比较|PK)\s*(.+?)\s*(?:和|与|跟|vs|、)\s*(.+?)(?:[，,？?。]|哪|谁|$)/i,
  );
  const preset = (name: string) => matchPresetByAddress(name.trim());
  const demo = async (name: string) =>
    evaluateLocation({ address: name, source: 'demo', personaId, customWeights: weights, speed });
  const active = o.currentEvaluation
    ? reprofile(o.currentEvaluation, personaId, weights, speed)
    : undefined;
  if (compare) {
    const a = pair ? preset(pair[1]) : null,
      b = pair ? preset(pair[2]) : null;
    const left = pair ? (a ? await demo(a.id) : undefined) : active;
    const right = pair
      ? b
        ? await demo(b.id)
        : undefined
      : o.comparisonTarget
        ? reprofile(o.comparisonTarget, personaId, weights, speed)
        : undefined;
    if (!left || !right)
      return answer(
        'general',
        '请在“两地对比”里选择两处具体地点，我会用同一种出行方式来比较。也可以试试“对比翠苑一区和良渚文化村”。',
      );
    const cmp = compareResults(left, right);
    trace('两地对比', '同一套规则计算');
    return answer(
      'compare',
      `${sourceText(left)}。${persona.name}，A 为${left.queryAddress}（${scoreText(left)}），B 为${right.queryAddress}（${scoreText(right)}）。${cmp.headlineInsight}\n${cmp.decisiveDiffs.slice(0, 3).join('\n')}`,
      { attachedComparison: cmp },
    );
  }
  const explicit = text.match(
    /(?:评估|查询|看看|分析|住在|测一下)\s*(.+?)(?:是否|适不|适合|怎么|的天气|[，,？?。]|$)/,
  )?.[1];
  const asked = explicit && !/^(这里|这个|这套|本地|这个片区|当前|本小区)/.test(explicit);
  const sample = asked ? preset(explicit) : preset(text);
  if (
    (asked && !sample && explicit !== active?.queryAddress) ||
    (!sample &&
      !asked &&
      /[\u4e00-\u9fa5]{2,}(?:市|区|村|路|街道|花园|小区)/.test(
        text.replace(/菜市场|社区|这个片区|本小区|当前小区|这条路|哪些路|步行路线|这几条路|哪条路/g, ''),
      ) &&
      !text.includes(active?.queryAddress || 'NONE'))
  )
    return answer(
      'general',
      '还没有确认这个地点。请先在“查地点”中选择小区或出入口，我不会套用其他地点的数据。',
    );
  const r = sample ? await demo(sample.id) : active;
  if (!r) return answer('general', '请先选一个地点，也可以直接输入“走 450 米，有 1 座天桥”。');
  const prefix = `${r.queryAddress} · ${persona.name}（${sourceText(r)}）\n`;
  if (/气温|天气|出门|下雨|预报|关怀|降温|气象/.test(text)) {
    trace('天气提醒', '读取本次结果的天气与路径');
    return answer(
      'weather',
      prefix + (r.weatherCare?.familyShareCard ?? '这次没有取得天气，请查当地气象预报。'),
    );
  }
  if (/网格|补盲|街道办/.test(text)) {
    const grid = gridFor(r, 3);
    trace('社区走访', '3 × 3 网格');
    return answer(
      'blindspot',
      prefix +
        grid.summary.topRecommendations.map((i) => i.reason + ' ' + i.recommendedFacility).join('\n') +
        '\n仅供走访，未核实人口与网格外服务。',
      { attachedGrid: grid },
    );
  }
  if (/清单|看房|现场|实地/.test(text)) {
    trace('现场核查', '按出行方式整理');
    return answer(
      'checklist',
      prefix + r.offlineChecklist.map((item, i) => `${i + 1}. ${item.question}`).join('\n'),
    );
  }
  if (/就医|医院|急救|急诊|救护/.test(text) && !purpose(text)) {
    trace('医院车程', '普通驾车估算');
    const hospital = r.emergencyRoutes[0];
    return answer(
      'route',
      prefix +
        (hospital
          ? `本次查询中，前往${hospital.name}的普通驾车参考为 ${hospital.drivingMinutes} 分钟。`
          : '本次未取得医院车程。') +
        '急诊是否开放、救护车多久能到都需另行确认。出现急症请立即拨打当地急救电话，中国大陆为 120。',
    );
  }
  const category = purpose(text);
  if (category || /步行|天桥|障碍|电梯|台阶|轮椅|路线|过街/.test(text)) {
    const routes = r.walkingAudits.filter((a) =>
      category ? a.category === category : a.accessStatus === 'verify_lift',
    );
    trace('查看路线', `找到 ${routes.length} 条相关路线`);
    return answer(
      'route',
      prefix +
        (routes
          .map(
            (a) =>
              `${poiLabels[a.category]}到${a.targetName}，单程 ${a.walkingDistanceMeters} 米，约 ${a.elderEquivalentMinutes} 分钟。${a.accessStatus === 'verify_lift' ? '先确认电梯或平层路线。' : '还需实地核实台阶和坡度。'}`,
          )
          .join('\n') ||
          (category
            ? '这次没有取得该类步行路线。'
            : '说明中没有发现明显高差提示。仍需实地确认台阶、坡度和电梯。')),
    );
  }
  if (!sample && !/评估|适合|住|养老|方便|生活圈|概括|总结/.test(text))
    return answer(
      'general',
      '我可以帮你看去菜场或药店要多久，列出需要核实的台阶，或对比两个住处。试试“买菜要走多久？”',
    );
  trace('生活圈评估', scoreText(r));
  return answer(
    'evaluate',
    prefix + r.headlineVerdict + ' ' + scoreText(r) + '。' + (r.keyWarnings[0] ?? ''),
    { attachedEvaluation: r },
  );
}
