// A precautionary emergency redirect, never a diagnosis. Run locally even without a network.
export const emergencyMessage =
  '如果是紧急情况或症状正在发生，请立即拨打 120（中国大陆），在其他地区请拨打当地急救电话。不要自行步行或驾车去医院。请身边的人陪同，告知接线员准确位置和症状，听从急救调度指引。这里无法代叫救护车或判断病情。';
// Match calls for help before parsing an address, a distance or a destination.
// These are language examples, not a diagnostic checklist. Keep 120 米 / 120 号 usable.
const urgentSignals = [
  /^(?:120|幺二零|一二零|急救|求救)$|(?:拨打?|打|叫|呼叫|联系)(?:一下|个)?(?:120(?!\d|米|号)|幺二零|一二零)|(?:120|幺二零|一二零)(?:怎么|如何|快来|在哪|救我|救命|来了吗|多久|电话)/,
  /救命|救救我|快(?:来|点)?救人|求救|呼救|急救车|救护车|急救电话|急救号码|紧急求助|需要急救|紧急就医|ambulance/i,
  /(?:胸口|胸前|胸部|心脏|心口).{0,7}(?:压榨|压迫|不舒服|难受|疼|痛|闷)|大汗淋漓.{0,4}胸|胸(?:口|部|前)?(?:突然|剧烈|很|好|有点|发|特别|隐隐|一阵|在)*(?:闷|痛|疼)|心梗|心肌梗|心脏病发作|心脏骤停|心跳停止|chestpain/i,
  /呼吸.{0,3}(?:困难|不了|不上|急促|停止|微弱)|不能呼吸|没(?:有)?呼吸|吸不上气|喘不(?:上|过|动)|窒息|噎住|卡住喉咙|can(?:not|[’']?t)breathe/i,
  /(?:跌|摔)倒.{0,8}(?:不能动|爬不起来|起不来|站不起来|头部出血|动不了|撞到头)|突然倒地|(?:出血|流血).{0,5}(?:不止|止不住)|大出血|吐血|呕血|药物过量|误服.{0,4}(?:药|毒)|中毒了/,
  /叫不醒|失去知觉|没反应了|人没反应|(?:叫|喊).{0,3}没反应|晕(?:了)?过去|昏过去|(?:爸爸|妈妈|老人|父亲|母亲|爷爷|奶奶|老伴|突然)晕了|昏(?:倒|迷|厥)|晕(?:倒|厥)|意识(?:不清|丧失|模糊)|失去意识|不省人事|抽搐|突然抽风|unconscious/i,
  /(?:半边|一侧).{0,6}(?:无力|瘫痪|麻木)|口齿不清|口角歪|嘴(?:角)?歪|说不出话|言语不清|突然.{0,6}(?:无力|麻木|头痛|摔倒|不能动|动不了|站不起来|看不清|说不清|口齿|眼前一黑)|脑出血|脑溢血|脑梗(?:塞|死|发作|了)|中风(?:发作|了)|疑似(?:中风|脑梗)|卒中发作/,
];
export function urgent(text: string) {
  const compact = text.normalize('NFKC').replace(/[\s，,。！!？?、.]/g, '');
  return urgentSignals.some((signal) => signal.test(compact));
}

// Reject common private identifiers before any location provider call.
export function locationWarning(query: string): string | undefined {
  if (urgent(query)) return emergencyMessage;
  const text = query.normalize('NFKC').replace(/[\s-]/g, '');
  if (
    /1[3-9]\d{9}|\d{17}[0-9xX]|\d+(?:单元|室|房间)|身份证|电话[：:]|住院号|病历号|病历|\S+@\S+\.\S+/.test(
      text,
    )
  )
    return '请删除电话、门牌、病历等私人信息，只输入城市和公共地点。';
}
