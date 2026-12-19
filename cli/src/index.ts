import 'dotenv/config';
import fs from 'node:fs';
import {
  analyzeBlindSpots,
  compareLocations,
  evaluateLocation,
  runStraightVsRealBenchmark,
} from '../../server/src/spatialEngine.js';
import {
  generateCompareMarkdownReport,
  generateEvaluationMarkdownReport,
} from '../../server/src/reportGenerator.js';
import { auditLogger } from '../../server/src/auditLogger.js';
import type { SeniorPersonaId } from '../../shared/src/types.js';

function printHelp() {
  console.log(`
银龄无障碍城市 CLI (silvercity-cli)
基于高德空间智能的适老化 15 分钟生活圈评估与康养护航命令行工具

用法:
  npm run cli -- evaluate "<地址>" [--persona slow_cane|active_elder|wheelchair_assisted|cardio_priority] [--out report.md]
  npm run cli -- compare "<方案A地址>" "<方案B地址>" [--persona slow_cane] [--out compare.md]
  npm run cli -- blindspot "<街道/片区中心>" [--grid 3|4]
  npm run cli -- benchmark [--persona slow_cane]
  npm run cli -- help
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
  const outPath = getFlag(args, '--out');

  if (cmd === 'evaluate') {
    const address = args[1];
    if (!address) {
      console.error('错误：请提供评估地址，例如 npm run cli -- evaluate "杭州市西湖区翠苑一区"');
      process.exit(1);
    }
    const result = await evaluateLocation({ address, personaId: persona });
    const md = generateEvaluationMarkdownReport(result);
    if (outPath) {
      fs.writeFileSync(outPath, md, 'utf-8');
      console.log(`已保存评估报告至 ${outPath}`);
    } else {
      console.log(md);
    }
    console.error(
      `\n[Audit] 模式=${result.dataSourceMode} | 综合得分=${result.overallScore}(${result.grade}级) | 高德调用次数=${result.amapCallIds.length}`,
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
    const cmp = await compareLocations({ leftAddress: left, rightAddress: right, personaId: persona });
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
    const district = args[1] || '杭州市余杭区良渚文化村白鹭郡';
    const gridRaw = Number(getFlag(args, '--grid')) === 4 ? 4 : 3;
    const scan = await analyzeBlindSpots({ districtAddress: district, gridSize: gridRaw });
    console.log(JSON.stringify(scan.summary, null, 2));
    return;
  }

  if (cmd === 'benchmark') {
    const bench = runStraightVsRealBenchmark(persona);
    console.log(
      JSON.stringify(
        {
          personaId: bench.personaId,
          totalRoutesEvaluated: bench.totalRoutesEvaluated,
          citiesCovered: bench.citiesCovered,
          straightPassCount: bench.straightPassCount,
          elderRealPassCount: bench.elderRealPassCount,
          misjudgedCount: bench.misjudgedCount,
          falsePositiveRatePct: `${bench.falsePositiveRatePct}%`,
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
    console.log(auditLogger.exportMarkdown());
    return;
  }

  console.error(`未知子命令: ${cmd}`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error('[silvercity-cli] 执行失败:', err);
  process.exit(1);
});
