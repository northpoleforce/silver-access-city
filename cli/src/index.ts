import 'dotenv/config';
import fs from 'node:fs';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  runStraightVsRealBenchmark,
  searchPlaces,
} from '../../server/src/spatialEngine.js';
import {
  generateCompareMarkdownReport,
  generateEvaluationMarkdownReport,
} from '../../shared/src/reports.js';
import { scoreText } from '../../shared/src/analysis.js';
import { SENIOR_PERSONAS } from '../../shared/src/scoring.js';
import type { SeniorPersonaId } from '../../shared/src/types.js';

function printHelp() {
  console.log(`
银龄无障碍城市 CLI (silvercity-cli)
基于高德空间智能的适老化 15 分钟生活圈评估与康养护航命令行工具

用法
  npm run cli -- places "桃源村" --city 深圳
  npm run cli -- evaluate "桃源村" --residence --city 深圳 --district 南山区
  npm run cli -- evaluate "<地址>"  [--persona slow_cane|active_elder|wheelchair_assisted|cardio_priority] [--out report.md]
  npm run cli -- compare "<方案A地址>" "<方案B地址>" [--persona slow_cane] [--out compare.md]
  npm run cli -- blindspot "<街道/片区中心>" [--grid 3|4]
  npm run cli -- benchmark [--persona slow_cane]
  npm run cli -- audit "<地址>"
  配置 Key 时使用实时查询。传入 --demo 可明确使用内置样例。
`);
}

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx >= 0 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0];

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp();
    return;
  }

  const persona = (getFlag(args, '--persona') as SeniorPersonaId) || 'slow_cane';
  const source =
    args.includes('--demo') || !process.env.AMAP_WEB_KEY ? ('demo' as const) : ('live' as const);
  if (!Object.hasOwn(SENIOR_PERSONAS, persona)) throw new Error('出行方式无效');
  const outPath = getFlag(args, '--out');
  const city = getFlag(args, '--city'),
    district = getFlag(args, '--district');
  if (cmd === 'places') {
    if (!args[1] || source === 'demo') throw new Error('请配置高德并提供公共地点名称。');
    const places = await searchPlaces(args[1], city);
    console.log(
      JSON.stringify(
        places.map(({ name, district, kind }) => ({ name, district, kind })),
        null,
        2,
      ),
    );
    return;
  }

  if (cmd === 'evaluate') {
    const address = args[1];
    if (!address) {
      console.error('错误：请提供评估地址，例如 npm run cli -- evaluate "杭州市西湖区翠苑一区"');
      process.exit(1);
    }
    let placeId: string | undefined;
    if (args.includes('--residence')) {
      if (source !== 'live' || !city || !district)
        throw new Error('精确住宅匹配需要高德、城市和行政区。');
      const matches = (await searchPlaces(city + address, city)).filter(
        (p) =>
          p.name === address &&
          p.district === city.replace(/市$/, '') + '市' + district &&
          p.kind === '住宅',
      );
      if (matches.length !== 1)
        throw new Error('没有唯一匹配的住宅。请用 places 核对名称和行政区，或改用网页选点。');
      placeId = matches[0].placeId;
    }
    const result = await evaluateLocation({ address, city, placeId, personaId: persona, source });
    const md = generateEvaluationMarkdownReport(result);
    if (outPath) {
      fs.writeFileSync(outPath, md, 'utf-8');
      console.log(`已保存评估报告至 ${outPath}`);
    } else {
      console.log(md);
    }
    console.error(
      `\n[Audit] 模式=${result.dataSourceMode} | 综合得分=${scoreText(result)} | 高德调用次数=${result.amapCallIds.length}`,
    );
    return;
  }

  if (cmd === 'compare') {
    const left = args[1];
    const right = args[2];
    if (!left || !right) {
      console.error('错误：请提供两个对比地址');
      process.exit(1);
    }
    const cmp = await compareLocations({
      leftAddress: left,
      rightAddress: right,
      personaId: persona,
      source,
    });
    const md = generateCompareMarkdownReport(cmp);
    if (outPath) {
      fs.writeFileSync(outPath, md, 'utf-8');
      console.log(`已保存双选址对比报告至 ${outPath}`);
    } else {
      console.log(md);
    }
    return;
  }

  if (cmd === 'blindspot') {
    const district = args[1];
    if (!district) throw new Error('请指定片区中心地址');
    const gridRaw = Number(getFlag(args, '--grid')) === 4 ? 4 : 3;
    const scan = await analyzeBlindSpots({ districtAddress: district, gridSize: gridRaw, source });
    console.log(JSON.stringify({ source, ...scan.summary }, null, 2));
    return;
  }

  if (cmd === 'benchmark') {
    const bench = runStraightVsRealBenchmark(persona);
    console.log(
      JSON.stringify(
        {
          source: 'demo',
          personaId: bench.personaId,
          totalRoutesEvaluated: bench.totalRoutesEvaluated,
          citiesCovered: bench.citiesCovered,
          straightPassCount: bench.straightPassCount,
          elderRealPassCount: bench.elderRealPassCount,
          misjudgedCount: bench.misjudgedCount,
          disagreementPct: `${bench.disagreementPct}%`,
          avgDetourRatio: `${bench.avgDetourRatio}x`,
          avgErrorMinutes: `${bench.avgErrorMinutes} min`,
          maxErrorMinutes: `${bench.maxErrorMinutes} min`,
        },
        null,
        2,
      ),
    );
    return;
  }

  if (cmd === 'audit') {
    if (!args[1]) throw new Error('请提供要查询的地址');
    console.log(
      JSON.stringify((await evaluateLocation({ address: args[1], source })).evidence, null, 2),
    );
    return;
  }

  console.error(`未知子命令: ${cmd}`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error('[silvercity-cli] 执行失败', err instanceof Error ? err.message : '请检查参数');
  process.exit(1);
});
