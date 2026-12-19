import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const roots = ['client/src', 'server/src', 'shared/src', 'mcp-server/src', 'cli/src'];
const read = (file: string) => readFileSync(file, 'utf8');
const files = roots.flatMap((dir) =>
  readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((p) => /\.tsx?$/.test(p))
    .map((p) => path.join(dir, p)),
);
const all = files.map(read).join('\n');
const client = files
  .filter((p) => p.startsWith('client/') || p.startsWith('shared/'))
  .map(read)
  .join('\n');
const service = read('server/src/index.ts'),
  provider = read('server/src/amapClient.ts');
const git = read('.gitignore').split('\n'),
  docker = read('.dockerignore').split('\n');
const policies: [string, boolean][] = [
  ['客户端与共享代码不读取服务端密钥名', !/AMAP_WEB_KEY|VITE_AMAP|LLM_API_KEY/.test(client)],
  [
    'Git 排除本地配置、密钥文件和临时目录',
    ['.env', '.env.*', '*.key', '*.pem', '.tmp/'].every((x) => git.includes(x)),
  ],
  [
    '容器构建仅放行声明的目录，排除环境配置',
    docker[0] === '*' && docker.includes('**/.env*') && read('Dockerfile').includes('USER node'),
  ],
  [
    '服务与前端使用结构化渲染，不拼接 HTML 注入页面',
    !/dangerouslySetInnerHTML|\.innerHTML\s*=/.test(all),
  ],
  [
    '不在业务层执行动态脚本或调用系统命令',
    !/\beval\s*\(|new Function\s*\(|node:child_process/.test(all),
  ],
  [
    '高德请求目标使用固定 HTTPS 域名，禁重定向并设超时',
    provider.includes("'https://restapi.amap.com'") &&
      provider.includes("redirect: 'error'") &&
      provider.includes('AbortSignal.timeout('),
  ],
  [
    '服务声明请求体限制、速率限制与响应头策略',
    service.includes('rateLimit(') && service.includes("limit: '16kb'") && service.includes('helmet('),
  ],
  [
    '查询响应禁止共享缓存，日志仅保留允许的参数字段',
    service.includes('private, no-store') &&
      read('server/src/auditLogger.ts').includes('].includes(key)'),
  ],
  [
    '部署服务以独立账户运行且仅读取根目录配置',
    read('ops/silver-access-city.service').includes('User=silvercity') &&
      read('ops/silver-access-city.service').includes('ProtectSystem=strict') &&
      read('ops/silver-access-city.service').includes('NoNewPrivileges=true'),
  ],
  [
    '示例配置没有实际密钥，依赖有锁文件',
    /^AMAP_WEB_KEY=\s*$/m.test(read('.env.example')) && existsSync('package-lock.json'),
  ],
];
const passed = policies.filter(([, pass]) => pass).length;
const markdown = [
  '# 工程质量与隐私约束检查',
  '',
  `在项目根目录运行 ` + '`npm run scan`' + ` 可重建本表。当前 ${passed}/${policies.length} 项通过。`,
  '',
  `检查了 ${files.length} 份业务源文件，以及仓库、容器、systemd 和示例环境配置。采用固定规则检查约定，不读取本机密钥，不输出源码片段。`,
  '',
  '| 检查约定 | 结果 |',
  '|---|---|',
  ...policies.map(([rule, ok]) => `| ${rule} | ${ok ? '通过' : '未通过'} |`),
  '',
  '## 如何复核',
  '',
  '- 用 `npm ci` 安装锁定版本，再执行 `npm run verify:all`。类型检查、ESLint、Vitest、样例重算、约束检查与生产构建任何一步失败会返回非零状态。',
  '- 接口、客户端和进程测试分别覆盖输入验证、失败恢复、会话内记录、令牌过期、脱敏字段、MCP 与 CLI。真实高德复核另见 [十城记录](live-check.md)，默认验证不消耗接口配额。',
  '- 本表只能验证列出的工程约定。它不提供依赖风险全量审计、第三方安全认证或无障碍合规认证。验收时还要复核服务商政策、部署权限、密钥配额与真实设备表现。',
  '',
].join('\n');
mkdirSync('docs', { recursive: true });
writeFileSync('docs/security-and-quality-report.md', markdown);
console.log(`Repository checks: ${passed}/${policies.length} · ${files.length} source files`);
if (passed !== policies.length) process.exitCode = 1;
