# 银龄无障碍城市 · 银龄生活圈

**家人拄杖去社区门诊，路上歇三分钟，能在十五分钟内走到吗？**

[打开体验站](https://silver.northpoleforce.top/)　·　[移动端双模式交互原型](https://silver.northpoleforce.top/mobile-preview.html)　·　[作品方案](docs/V2作品方案文档.md)　·　[复现与验收](docs/ACCEPTANCE.md)

![银龄生活圈默认演示页，左侧为自绘社区路线，右侧列出五类目的地和按家人步速估算的单程时间](docs/images/home.png)

## 一分钟试用

1. **从示例出发。** 保持“慢行拄杖”，在杭州翠苑一区点击“社区医疗”的详情箭头。单程 520 米，估计 14.1 分钟。歇 3 分钟变成 17.1 分钟。这个案例使用固定资料。
2. **带着问题去现场。** 选择“记实走用时”，在示例中试填“未走通”。重新打开生活圈、两地对比或分享图片，查看现场提醒。用户自行决定是否在本机保存。
3. **查一处真实地点。** 输入“深圳市南山区桃源村”，核对名称、行政区和住宅或出入口，再选起点。在“更多工具 → 来源与评分依据”查看本次高德调用。请只输入公共地名。
4. **核对结论。** 尝试改步速、切轮椅、换另一座城市。也可以问助手“去社区医院要多久”，追问“路上歇 3 分钟呢”。网页问答在浏览器内按规则执行。

在“更多工具 → 方法对照”可切换四种默认步速，分别查看[十城高德检索](docs/live-check.md)与[固定样例](docs/benchmark-report.md)。二者都没有线下通行真值。**地图没有提示台阶时，电梯、坡度和实际通行仍待核实。**

<p>
  <img src="docs/images/mobile.png" alt="手机标准字体" width="224" />
  <img src="docs/images/large.png" alt="手机大字模式" width="224" />
  <img src="docs/images/visit.png" alt="扫描打开体验站" width="162" />
</p>

## 本机运行

采用 Node.js 22.24.0 和 npm 10.9.9 验收。安装前请检查 Node 版本。无密钥即可运行示例、比较、核查、助手、手算和固定基准。

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run dev
```

打开 [本地页面](http://localhost:5173)，开发代理默认指向 127.0.0.1 的 3001 端口。若需真实检索，在本地从 [.env.example](.env.example) 创建只对本人可读的配置文件，按[运维说明](docs/OPERATIONS.md)设置服务端环境变量并重启。浏览器无需输入密钥。

```sh
npm run verify:all
npm start
```

完整检查包括两组 TypeScript 工程、ESLint、Vitest、样例复算、工程约束和生产构建。生产入口默认为 [127.0.0.1:3001](http://127.0.0.1:3001/)。默认校验不消耗高德配额。真实十城检索需显式执行 `npm run study -- --confirm-live`，会重写两份采集材料。

### 断网答辩

完成 `npm run verify:all` 后，可用桌面浏览器直接打开 `artifacts/silver-offline.html`。图标、示意图、固定样例和脚本都在同一份文件。离线文件不发起地图请求，部分浏览器会限制本地文件的复制和持久化，可改用文本或下载报告。`artifacts/silver-study.html` 是单独的四档步速、十个起点交互对照图，两份文件均随版本发布。

### 在脚本和助手里复用

```sh
npm run --silent cli -- evaluate 翠苑一区 --demo
npm run --silent cli -- compare 翠苑一区 良渚文化村 --demo --persona wheelchair_assisted
npm run --silent cli -- benchmark
node dist/server/mcp-server/src/index.js
```

最后一行启动标准输入输出 MCP 服务，等待客户端连接。详见 [HTTP、CLI 和 MCP 示例](docs/INTEGRATIONS.md)。这里使用高德 Web 服务 API，MCP 服务与 CLI 均为本项目实现。

## 数据与使用边界

- 实时检索经过 Cloudflare、腾讯云新加坡应用与高德。请勿填写私人门牌、联系方式或病历。网页助手、个人备注和步速试算不随查地点请求发送。
- 时间是按指定步速、路线长度和规则加时得到的单程估算。家人仍须核实休息条件、过街、坡道和服务是否开放。普通医院车程不能预测救护车响应。中国大陆遇急症请立即拨打 120。
- “演示样例”中的路线、天气及设施为预置数据，仅供试用。服务失败不会拿样例替代真实地点。报告与图片可能包含地名，请确认后再分享。
- 本仓库面向赛事评审公开展示，未附带商业转授权；涉及第三方 API、地图及开源依赖的使用遵循各自条款。
- 附加页面 `/mobile-preview.html` 为面向手机竖屏设计的双模式（标准地图版 + 长辈极简版）交互原型，内置五城固定样例以演示交互演进；真实高德检索请始终使用主站 `/` 或本地配置 `AMAP_WEB_KEY` 后运行。

## 文档导航

| 想做的事 | 从这里开始 |
| --- | --- |
| 了解选题与参赛 | [V2 作品方案](docs/V2作品方案文档.md) · [演示与答辩](docs/演示录屏分镜脚本与复赛答辩卡.md) · [符合性待确认稿](docs/SUBMISSION.md) |
| 检查体验和迭代 | [首轮问题](docs/REVIEW.md) · [交互设计](docs/DESIGN.md) · [验收证据与自评](docs/ACCEPTANCE.md) · [版本变更](CHANGELOG.md) |
| 检查方法和证据 | [算法与数据边界](docs/ARCHITECTURE.md) · [十城复核](docs/live-check.md) · [单次公网调用记录](docs/live-audit.md) · [固定样例](docs/benchmark-report.md) |
| 实施试点 | [合作对象、指标与现场走访模板](docs/PILOT.md) |
| 接入和维护 | [接口文档](docs/INTEGRATIONS.md) · [工程检查](docs/security-and-quality-report.md) · [部署与回滚](docs/OPERATIONS.md) · [贡献指南](CONTRIBUTING.md) |

技术栈为 React 19、Vite、TypeScript、Express 5、Zod 与 MCP SDK。核心计算在 [shared/src](shared/src) 内。网页、服务端、CLI 和 MCP 共用评价规则。原型归档在 `prototype-v1`，请以本版本说明为准。
