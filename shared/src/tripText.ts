// Normalize only quantities tied to their units. Leave place names intact.
const digits = '零一二三四五六七八九';
function numberInWords(raw: string) {
  const word = raw.replaceAll('两', '二');
  if (/^-?\d+(?:\.\d+)?$/.test(word)) return Number(word);
  if (word.length === 1 && digits.includes(word)) return digits.indexOf(word);
  const parts = word.match(
    /^(?:([一二三四五六七八九])千)?(?:零?([一二三四五六七八九])百)?(?:零?([一二三四五六七八九]?)十)?(?:零?([一二三四五六七八九]))?$/,
  );
  if (!parts) return NaN;
  // 一百二 can mean 102 or 120. Ask for numbers in ambiguous cases.
  if (/[百千][一二三四五六七八九]$|千[一二三四五六七八九]十|[百千]十/.test(word)) return NaN;
  return parts
    .slice(1)
    .reduce((n, v) => n * 10 + (v === undefined ? 0 : v === '' ? 1 : digits.indexOf(v)), 0);
}

export function tripText(input: string) {
  let validDistance = true;
  let text = input.replace(
    /([零一二两三四五六七八九十百千]+)\s*米(?![/每秒])/g,
    (full, word: string) => {
      if (word === '千') return full; // 1千米 requires an explicit unit conversion.
      const n = numberInWords(word);
      if (!Number.isFinite(n)) validDistance = false;
      return n + '米';
    },
  );
  text = text.replace(
    /(?:不需要|不打算|不计|不用|不)(?:休息|歇脚?|停留)(?=[,，。!！?？\s]|$)/g,
    '休息0分钟',
  );
  const breaks = /(?:歇(?:一歇|息)?|休息|停留)(?:了|个)?\s*/g;
  const terms = [...text.matchAll(breaks)];
  const first = terms[0];
  if (!first) return { text, validDistance, rest: undefined };
  const start = first.index! + first[0].length;
  const tail = text.slice(start);
  const result = (rest: number | undefined) => ({ text, validDistance, rest });
  if (terms.length > 1 || /每次|分[两二三四五\d]次/.test(text)) return result(NaN);
  if (/^(?:处|点|区|椅|站|座位)/.test(tail)) return result(undefined);
  const hours = tail.match(/^(?:半个?小时|(?:1|一)个?半小时|(?:1|一)个?小时半)/);
  const regular = tail.match(/^(-?\d+(?:\.\d+)?|[零一二两三四五六七八九十百]+)\s*(分钟?|刻钟|个?小时)/);
  if (!hours && !regular) return result(NaN);
  const unit = regular?.[2];
  let rest = hours
    ? hours[0].startsWith('半')
      ? 30
      : 90
    : numberInWords(regular![1]) * (unit?.endsWith('小时') ? 60 : unit === '刻钟' ? 15 : 1);
  let suffix = tail.slice((hours ?? regular)![0].length);
  if (unit?.endsWith('小时') && !hours) {
    const minutes = suffix.match(/^\s*(?:又)?\s*(\d+|[零一二两三四五六七八九十]+)\s*分钟?/);
    if (minutes) {
      rest += numberInWords(minutes[1]);
      suffix = suffix.slice(minutes[0].length);
    }
  }
  if (/^\s*(?:半|\d|[零一二两三四五六七八九十百]|[到至~—-])/.test(suffix) || /[次遍]，?每/.test(text))
    return result(NaN);
  text = text.slice(0, first.index) + '休息' + rest + '分钟' + suffix;
  return result(rest);
}
