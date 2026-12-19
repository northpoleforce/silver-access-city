// A precautionary emergency redirect, never a diagnosis. Run locally even without a network.
export const emergencyMessage =
  '如果症状正在发生，请立即拨打 120（中国大陆），在其他地区请拨打当地急救电话。不要自行步行或驾车去医院。请身边的人陪同，告知接线员准确位置和症状，听从急救调度指引。这里无法代叫救护车或判断病情。';
export function urgent(text: string) {
  const compact = text.replace(/[\s，,。！!？?、.]/g, '');
  return /胸(?:口|部|前)?(?:突然|剧烈|很|好|有点|发|特别|隐隐|一阵|在)*(?:闷|痛|疼)|心口(?:痛|疼)|喘不(?:上|过)|呼吸(?:不上|困难|急促|停止)|不能呼吸|没(?:有)?呼吸|窒息|叫不醒|昏(?:倒|迷|厥)|晕(?:倒|厥)|意识(?:不清|丧失|模糊)|失去意识|不省人事|抽搐|大出血|口角歪|嘴歪|说不出话|言语不清|突然.{0,6}(?:无力|麻木|头痛|摔倒|不能动|动不了|站不起来|看不清)|心梗|脑梗发作|中风了|救命|急救车|叫(?:一下)?救护车|帮我打120|chestpain|unconscious|can'tbreathe/i.test(
    compact,
  );
}
