// A precautionary emergency redirect, never a diagnosis. Run locally even without a network.
export const emergencyMessage =
  '如果症状正在发生，请立即拨打 120（中国大陆），在其他地区请拨打当地急救电话。不要自行步行或驾车去医院。请身边的人陪同，告知接线员准确位置和症状，听从急救调度指引。这里无法代叫救护车或判断病情。';
export function urgent(text: string) {
  const compact = text.normalize('NFKC').replace(/[\s，,。！!？?、.]/g, '');
  if (
    /(?:胸口|胸前|胸部|心脏|心口).{0,7}(?:压榨|压迫|不舒服|难受|疼|痛|闷)|大汗淋漓.{0,4}胸|呼吸.{0,3}(?:困难|不了)|吸不上气|喘不过气|喘不动|(?:跌|摔)倒.{0,8}(?:不能动|爬不起来|起不来|站不起来|头部出血)|(?:半边|一侧).{0,6}(?:无力|瘫痪|麻木)|口齿不清|失去知觉|没反应了|(?:打|拨|叫)(?:一下|个)?120|心脏病发作|中风发作|疑似中风|突然倒地|晕过去|晕了过去|昏过去|人没反应|(?:爸爸|妈妈|老人|父亲|母亲|爷爷|奶奶|老伴|突然)晕了|(?:出血|流血).{0,5}(?:不止|止不住)|(?:急需|快叫|帮忙叫|赶紧叫|快打)救护车|(?:叫|喊|怎么叫).{0,3}没反应|突然.{0,6}(?:说不清|口齿|嘴角歪|眼前一黑)|can[’']?tbreathe/.test(
      compact,
    )
  )
    return true;
  return /胸(?:口|部|前)?(?:突然|剧烈|很|好|有点|发|特别|隐隐|一阵|在)*(?:闷|痛|疼)|心口(?:痛|疼)|喘不(?:上|过)|呼吸(?:不上|困难|急促|停止)|不能呼吸|没(?:有)?呼吸|窒息|叫不醒|昏(?:倒|迷|厥)|晕(?:倒|厥)|意识(?:不清|丧失|模糊)|失去意识|不省人事|抽搐|大出血|口角歪|嘴歪|说不出话|言语不清|突然.{0,6}(?:无力|麻木|头痛|摔倒|不能动|动不了|站不起来|看不清)|心梗|脑梗发作|中风了|救命|急救车|叫(?:一下)?救护车|帮我打120|chestpain|unconscious|can'tbreathe/i.test(
    compact,
  );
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
