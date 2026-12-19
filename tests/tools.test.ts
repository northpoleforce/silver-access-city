import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';

const sdk = new Client({ name: 'silver-acceptance', version: '1.0.0' });
const child = { AMAP_WEB_KEY: '', DOTENV_CONFIG_PATH: '.env.example' };
describe('MCP stdio 客户端连接实际服务', () => {
  beforeAll(async () => {
    await sdk.connect(
      new StdioClientTransport({
        command: process.execPath,
        args: ['--import', 'tsx', 'mcp-server/src/index.ts'],
        env: child,
        stderr: 'pipe',
      }),
    );
  }, 15000);
  afterAll(async () => sdk.close());
  it('八个工具可发现，未配置高德时不可伪造候选', async () => {
    expect((await sdk.listTools()).tools).toHaveLength(8);
    const res = await sdk.callTool({ name: 'silver_find_places', arguments: { query: '翠苑一区' } });
    expect(res.isError).toBe(true);
  });
  const location = { address: '翠苑一区', source: 'demo' };
  it.each([
    ['silver_evaluate_location', location, '演示样例'],
    [
      'silver_compare_two_locations',
      { leftAddress: '翠苑一区', rightAddress: '良渚文化村', source: 'demo' },
      '仅按双方共同',
    ],
    ['silver_walking_barrier_audit', location, 'walkingDistanceMeters'],
    ['silver_emergency_lifeline_check', location, '普通驾车'],
    ['silver_weather_care_brief', location, '天气示例'],
    ['silver_community_blindspot_scan', { districtAddress: '良渚文化村', source: 'demo' }, '网格'],
    ['silver_straight_vs_real_benchmark', {}, 'misjudgedCount'],
  ] as const)('%s 返回带来源的结果', async (name, args, part) => {
    const response = await sdk.callTool({ name, arguments: args });
    expect(response.isError).toBeFalsy();
    const content = JSON.stringify(response.content);
    expect(content).toContain(part);
    expect(content).toMatch(/demo|演示样例/);
  });
});
describe('CLI 进程', () => {
  it.each([
    [['evaluate', '翠苑一区', '--demo'], '演示样例'],
    [['compare', '翠苑一区', '良渚文化村', '--demo'], '仅按双方共同'],
    [['benchmark', '--persona', 'wheelchair_assisted'], 'wheelchair_assisted'],
  ] as const)('%s', async (args, term) => {
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['--import', 'tsx', 'cli/src/index.ts', ...args],
      { env: child },
    );
    expect(stdout).toContain(term);
  });
});
