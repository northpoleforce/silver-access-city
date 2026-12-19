import { tripText } from './tripText.js';
import { restSummary, withRest } from './fieldNotes.js';
import { estimateTrip } from './barrierParser.js';
import { compareResults, gridFor, profile, reprofile, scoreText, sourceText } from './analysis.js';
import { matchPresetByAddress } from './presets.js';
import { poiLabels } from './scoring.js';
import { urgent, emergencyMessage } from './safety.js';
import type {
  AgentChatResponse,
  AgentToolTrace,
  EvaluationResult,
  SeniorPersonaId,
  ScoreWeights,
  PoiCategory,
} from './types.js';
import { demoForPreset } from './assessment.js';

export interface AgentChatOptions {
  message: string;
  previous?: { context: EvaluationResult; routeTarget: string };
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
  if (/药店|买药|配药|取药|药房|药铺/.test(text)) return 'pharmacy';
  if (/菜场|买菜|生鲜|菜市场|农贸市场/.test(text)) return 'fresh_market';
  if (/公园|散步|遛弯/.test(text)) return 'park';
  if (
    /社区医院|社区门诊|卫生(?:站|所|院|室|服务)|诊所|社康|社区医疗/.test(text) ||
    (/门诊/.test(text) && !/医院|急诊/.test(text))
  )
    return 'community_clinic';
  if (/食堂|养老服务|助餐|敬老院|养老院/.test(text)) return 'elder_care';
}
export async function runCareAgent(o: AgentChatOptions): Promise<AgentChatResponse> {
  const raw = o.message.trim().normalize('NFKC'),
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
  if (urgent(raw)) return answer('emergency', emergencyMessage, { suggestedFollowUps: [] });
  if (/诊断|吃什么药|吃哪种药|用药|剂量|怎么治|药量|吃几片|怎么服药/.test(raw))
    return answer(
      'general',
      '我只做出行评估，无法诊断或给出用药建议。请向医生或药师咨询。若有急症请立即拨打当地急救电话，中国大陆为 120。',
    );
  if (
    /卫生间|洗手间|厕所|公厕|歇脚(?:处|点|的地方)|座椅|休息(?:处|区|点|的地方)|哪里.{0,4}(?:休息|坐下)/.test(
      raw,
    )
  )
    return answer(
      'general',
      '当前路线没有核实公厕、座椅和休息处。请出发前向场所确认开放时间、无障碍入口和途中能否歇脚，现场核查时可记下位置。',
    );
  const { text, rest, validDistance } = tripText(raw);
  if (!validDistance || /(?:米每秒|米\s*\/\s*秒|半公里|半千米)/.test(text))
    return answer('general', '请单独输入一段以整数米计的距离，步速可在“调整偏好”中设置。');
  if (rest !== undefined && (!Number.isInteger(rest) || rest < 0 || rest > 90))
    return answer(
      'general',
      '请把休息合计成一次，输入 0 到 90 分钟之间的整数休息时间，例如“歇 5 分钟”。',
    );
  // Only carry the previous route into a short, unambiguous follow-up.
  const follow =
    o.previous &&
    rest !== undefined &&
    /^(?:如果|假如|那|再|换成|改成|要是|路上|路途中|中途|途中|这条路|轮椅|慢行|拄杖|助行|轻松步行|就医优先|[，, ])*休息\d+分钟(?:呢|的话|还要多久|要多久|行吗|可以吗|能到吗|会超时吗|怎么样|够吗|[?？。，, ])*$/.test(
      text,
    )
      ? o.previous
      : undefined;
  const activeContext = follow?.context ?? o.currentEvaluation;
  const fallback = follow?.context.persona.id ?? o.personaId ?? activeContext?.persona.id ?? 'slow_cane';
  const personaId = detectPersona(text, fallback);
  const speed =
    personaId === fallback ? (follow?.context.persona.walkingSpeedMps ?? o.speed) : undefined;
  const weights = personaId === fallback ? (follow?.context.weights ?? o.customWeights) : undefined;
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
  if ((text.match(/\d+\s*米/g) ?? []).length > 1)
    return answer('general', '请合计距离后一次只输入一段单程路线，距离用整数米。');
  const meters = text.match(/(-?\d+(?:\.\d+)?)\s*米(?!\/|每|秒)/);
  const ambiguousDistance = /(?:每秒|步速)\s*\d+(?:\.\d+)?\s*米|\d+\s*(公里|千米)/.test(text);
  if (ambiguousDistance && !/^[\u4e00-\u9fa5]*步速怎么算/.test(text))
    return answer(
      'general',
      '请在“调整偏好”中设置每秒步速，再按整数米输入单程距离，例如“走 450 米，有 1 座天桥”。',
    );
  if (meters) {
    const normalized = text
      .replace(/\s+/g, '')
      .replace(
        /(?:没有|没|无|不走|不经过|不需要|无需|不用|避开)(?:经过|通过|走|爬|上|过)?(?=(?:人行)?天桥|地下通道|地道|台阶|过街|红绿灯)/g,
        '0',
      )
      .replace(
        /((?:人行)?天桥|地下通道|地道)(?:上|下)?(?:自带|附带|有|的)(?:[一二两三\d]+[段处]?)?台阶/g,
        '$1',
      )
      .replace(/二十/g, '20')
      .replace(/十([一二三四五六七八九])/g, (_, c: string) =>
        String(10 + '零一二三四五六七八九'.indexOf(c)),
      )
      .replace(/[零一二两三四五六七八九十]/g, (c) =>
        String('零一二三四五六七八九十'.indexOf(c === '两' ? '二' : c)),
      );
    const n = (re: RegExp) => {
      const match = normalized.match(re);
      return match ? Number(match[1] ?? 1) : 0;
    };
    try {
      const result = estimateTrip(
        {
          meters: Number(meters[1]),
          bridges: n(/(\d+)?(?:座|个)?(?:人行)?天桥/),
          tunnels: n(/(\d+)?(?:条|个)?(?:地下通道|地道)/),
          stairs: n(/(\d+)?(?:段|处)?台阶/),
          crossings: n(/(\d+)?(?:处|个)?(?:过街|红绿灯)/),
          rest: rest ?? 0,
        },
        persona,
      );
      trace('手算路线', `单程约 ${result.total} 分钟`);
      return answer(
        'calculator',
        `按你提供的 ${meters[1]} 米，${persona.name}每秒 ${persona.walkingSpeedMps} 米，单程约 ${result.total} 分钟，其中步行 ${result.walk} 分钟、障碍加时 ${result.extra} 分钟、休息 ${rest ?? 0} 分钟。${result.verify ? '请先确认坡道或电梯，暂不计入可达。' : result.within ? '在 15 分钟估算范围内。' : '超过 15 分钟。'}请在“手算路线”中核对障碍数量和休息时间。`,
      );
    } catch {
      return answer(
        'general',
        '请在手算路线中核对输入。距离为 1 到 20000 整数米，每类障碍不超过 20 处，休息最多 90 分钟。',
      );
    }
  }
  const compare =
    /对比|比较(?:一下|这两|两个)|哪(?:里|个|处).{0,5}(更好|适合|好些)|PK/i.test(text) ||
    /比较.+(?:和|与|跟)/.test(text);
  const pair = text.match(
    /(?:对比|比较|PK)\s*(.+?)\s*(?:和|与|跟|vs|、)\s*(.+?)(?:[，,？?。]|哪|谁|$)/i,
  );
  const preset = (name: string) => matchPresetByAddress(name.trim());
  const demo = (p: NonNullable<ReturnType<typeof preset>>) => demoForPreset(p, persona, weights);
  const active = activeContext ? reprofile(activeContext, personaId, weights, speed) : undefined;
  if (compare) {
    if (
      !pair &&
      /(?:和|跟|与|对比|比较).{2,}(?:市|小区|区|村|花园|街道|公园)|.{2,}(?:和|与|跟|vs).{2,}(?:谁|哪)/i.test(
        text,
      )
    )
      return answer('general', '请先在“两地对比”确认两个起点，避免把同名小区混在一起。');
    const a = pair ? preset(pair[1]) : null,
      b = pair ? preset(pair[2]) : null;
    const left = pair ? (a ? demo(a) : undefined) : active;
    const right = pair
      ? b
        ? demo(b)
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
      `${sourceText(left)}。${persona.name}，A 为${left.queryAddress}（${scoreText(cmp.left)}），B 为${right.queryAddress}（${scoreText(cmp.right)}）。${cmp.headlineInsight}\n${cmp.decisiveDiffs.slice(0, 3).join('\n')}`,
      { attachedComparison: cmp, selection: { left, right } },
    );
  }
  const explicit = text.match(
    /(?:评估|查询|看看|分析|住在|测一下)\s*(.+?)(?:是否|适不|适合|怎么|的天气|[，,？?。]|$)/,
  )?.[1];
  const askingAboutHere =
    /^(这里|这个|这套|本地|这个片区|当前|本小区|天气|气温|附近|今天|明天|预报|这条路|这两处|出门|有[没无]|买菜|买药|路线|去药店|散步|清单|生活圈|家人|有哪些|周围)/.test(
      explicit ?? '',
    );
  const asked = explicit && !askingAboutHere;
  const refersToActive = !!active && text.includes(active.queryAddress);
  const sample = refersToActive ? null : asked ? preset(explicit) : preset(text);
  if (
    (asked && !sample && !refersToActive) ||
    (!sample &&
      !asked &&
      /[\u4e00-\u9fa5]{2,}(?:市|区|村|路|街道|花园|小区)/.test(
        text.replace(
          /菜市场|农贸市场|社区|这个片区|本小区|当前小区|这个小区|这条路|哪些路|步行路线|一路|这几条路|哪条路|的路上|走路|路线|过马路|路口|这段路|沿路|街道办|有几条路|查路|去的路|顺路/g,
          '',
        ),
      ) &&
      !text.includes(active?.queryAddress || 'NONE'))
  )
    return answer(
      'general',
      '还没有确认这个地点。请先在“查地点”中选择小区或出入口，我不会套用其他地点的数据。',
    );
  const r = sample ? demo(sample) : active;
  if (!r) return answer('general', '请先选一个地点，也可以直接输入“走 450 米，有 1 座天桥”。');
  const prefix = `${r.queryAddress} · ${persona.name}（${sourceText(r)}）\n`;
  if (rest !== undefined) {
    const category = purpose(text);
    const route = category
      ? r.walkingAudits.find((a) => a.category === category)
      : follow
        ? r.walkingAudits.find((a) => a.targetId === follow.routeTarget)
        : undefined;
    trace('休息时间试算', `单程加 ${rest} 分钟`);
    if (route) {
      const trial = withRest(r, route, rest);
      return answer(
        'route',
        prefix +
          `到${route.targetName}，休息 ${rest} 分钟后，单程约 ${trial.total} 分钟。${trial.verify ? '请先核实电梯或平层路线。' : trial.within ? '在 15 分钟内。' : '超过 15 分钟。'}`,
        {
          context: r,
          routeTarget: route.targetId,
          restMinutes: rest,
          suggestedFollowUps: ['歇 3 分钟呢？', '哪些路要核实电梯？', '列出现场核查清单'],
        },
      );
    }
    return answer('route', prefix + (category ? '没有取得这类路线。' : restSummary(r, rest)));
  }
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
        (grid.summary.topRecommendations.map((i) => i.reason + ' ' + i.recommendedFacility).join('\n') ||
          '已知服务不足两类，暂不排名。请先补查医院、买菜、药店和养老服务点。') +
        '\n仅供走访，未核实人口与网格外服务。',
      { attachedGrid: grid, context: r },
    );
  }
  if (/清单|看房|现场|实地/.test(text) && !purpose(text)) {
    trace('现场核查', '按出行方式整理');
    return answer(
      'checklist',
      prefix + r.offlineChecklist.map((item, i) => `${i + 1}. ${item.question}`).join('\n'),
      { context: r },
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
  if (category || /步行|天桥|障碍|电梯|台阶|轮椅|路线|过街|坡道|高差|走路/.test(text)) {
    const hazards = /天桥|障碍|电梯|台阶|坡道|高差/.test(text);
    const routes = r.walkingAudits.filter((a) =>
      category ? a.category === category : !hazards || a.accessStatus === 'verify_lift',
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
      routes.length === 1
        ? {
            context: r,
            routeTarget: routes[0].targetId,
            suggestedFollowUps: ['路上歇 3 分钟呢？', '有哪些路需要核实电梯？', '给家人写一条天气提醒'],
          }
        : { context: r },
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
