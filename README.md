# 银龄无障碍城市（SilverAccess City）

> **2026 高德空间智能开发者大赛「探图者计划」参赛作品（形态 B｜产品与服务落地型）**  
> 基于高德空间智能（Web 服务 API / JS API 2.0 / MCP Server / CLI 四端协同）的适老化 15 分钟生活圈评估与康养护航 Agent

---

## 核心定位与痛点突破

传统房产、生活和地图工具在评估“老人适不适合住这里”时，往往采用**“1000 米直线距离画圆”**的粗暴口径，忽视了三大致命现实：
1. **直线距离假象**：小区围墙、快速路、高架桥导致平均路网绕行 **1.38x**（高架割裂片区可达 **2.06x**），且老人步速仅为 0.55–0.90 m/s；
2. **膝盖与轮椅隐形杀手**：高德步行路径 `steps` 中暗藏的**人行天桥、地下通道、长台阶**对 75+ 岁老人与轮椅家庭几乎构成“一票否决”；
3. **晚高峰急救生命线缩水**：三甲医院平峰 9 分钟可达，但晚高峰拥堵膨胀至 19 分钟以上，突破心脑血管“黄金 15 分钟”急救红线。

通过我们在全国 **8 城 35 条真实生活路线** 上的定量基准验证（见 [`docs/benchmark-report.md`](./docs/benchmark-report.md)），传统直线距离 1km 法对 75–84 岁慢行拄杖老人的 **15 分钟生活圈误判率高达 45.7%**（轮椅/助行器群体高达 **51.4%**），单条路线最高低估实际体感耗时 **+34.2 分钟**。

---

## 核心功能矩阵

| 模块 | 核心能力 | 对应高德开放平台能力 |
| :--- | :--- | :--- |
| **单点适老诊断工作台** | 5/10/15 分钟不规则适老等时圈、五维评分雷达图、**现场拖动权重滑块实时重算**、**长辈大字关怀模式** | `/v3/geocode/geo`、`/v3/place/around`、`/v3/direction/walking`、`/v5/direction/driving`、`/v3/weather/weatherInfo`、JS API 2.0 |
| **适老步行阻力 NLP 算子** | 逐段解析步行路径指令，精准识别天桥/地道/台阶/宽主干道过街，计算等效适老时长与膝盖友好度 | `/v3/direction/walking` (`steps`, `instruction`, `assistant_action`) |
| **双房 / 双康养项目 PK 台** | 任意两处同城/跨城地址同屏对比，五维叠加雷达图 + 天桥数/晚高峰急诊差/买菜体感决定性洞察 | 并发双路全管线编排 |
| **民政 / 街道办社区补盲台** | 3×3 / 4×4 街区网格扫描，识别急诊、菜场、24h药店、养老助餐薄弱网格，输出财政投入 Top-3 点位建议 | 空间网格衰减算子 + 高德 POI 扫描 |
| **动态气象康养护航** | 结合实时/72h 预报（低温/温差/雨雪/大风）与小区天桥隐患联动预警，一键复制「子女关怀短卡片」 | `/v3/weather/weatherInfo` (`base` + `all`) |
| **自然语言康养护航 Agent** | 意图识别（单点评估 / 双房PK / 社区补盲 / 气象护航 / 口径答疑）+ 工具链可视化 Trace + 零空间幻觉约束 | 可选接入 DashScope 通义千问 / OpenAI 兼容模型；无 Key 稳定降级 |
| **人机闭环线下核查清单** | 坦诚地图边界（楼栋担架电梯、天桥直梯故障、夜间广场舞噪音），自动生成带勾选状态与 Markdown 导出的看房清单 | 人机协同验证闭环 |
| **高德调用清单与存证抽屉** | 实时记录每次调用的端点、脱敏参数、耗时、条数，支持一键导出评审存证 Markdown | `server/src/auditLogger.ts` |

---

## 架构总览（四端一体）

```text
silver-access-city/
├── shared/src/              # 前后端/MCP/CLI 共享纯函数空间算子与类型
│   ├── types.ts             # 全链路类型定义
│   ├── barrierParser.ts     # 适老步行阻力 NLP 算子（天桥/地道/绕行/误判检测）
│   ├── scoring.ts           # 4类长辈画像 + 5维评分公式 + 机构视角 + 不规则等时圈 + 看房核查清单
│   ├── weatherGuard.ts      # 72小时气象 × 空间阻力耦合护航引擎
│   └── presets.ts           # 全国 8 城（京/杭/蓉/穗/汉/沪/沈/西）10组实景基准数据集
├── server/src/              # Express 5 API 服务端 + 高德客户端 + Agent 编排
│   ├── amapClient.ts        # 高德 Web 服务 API 完整封装（自动超时熔断 + 审计日志）
│   ├── spatialEngine.ts     # 单点评估 / 双房PK / 社区网格补盲 / 基准对比四大管线
│   ├── careAgent.ts         # 康养护航自然语言 Agent（LLM 润色 + 确定性工具编排）
│   ├── auditLogger.ts       # 密钥自动脱敏的高德 API 调用存证器
│   ├── reportGenerator.ts   # Markdown 评估报告与 PK 报告生成器
│   └── index.ts             # REST API 与生产构建静态托管
├── mcp-server/src/index.ts  # 标准 Model Context Protocol (MCP) Server（暴露 7 个适老空间工具）
├── cli/src/index.ts         # 命令行工具（evaluate / compare / blindspot / benchmark / audit）
├── client/src/              # React 19 + Vite 6 + Tailwind v4 双引擎地图工作台（支持高德 JS API 2.0）
├── scripts/
│   ├── run-benchmark.ts     # 8城35线定量基准对比实验自动化脚本
│   └── security-scan.ts     # 静态安全与代码质量扫描脚本
├── tests/                   # Vitest 单元测试与集成测试
└── docs/                    # 作品方案文档、基准实验报告、安全扫描报告、录屏分镜与答辩卡
```

---

## 快速启动与复现指南

### 1. 环境准备（开箱即用，零 Key 门槛）
- Node.js >= 20（本项目在 Node v26.15.0 下验证通过）

```bash
cd silver-access-city
npm install
```

### 2. 一键全流程验收（类型检查 + ESLint + 单元测试 + 基准实验 + 安全扫描 + 生产构建）
```bash
npm run verify:all
```

### 3. 启动完整 Web 应用（开发模式 / 生产模式）
```bash
# 开发模式（后端 :3001 + 前端 Vite :5173 热更新）
npm run dev

# 或运行已构建的生产单进程服务（http://localhost:3001）
npm run build
npm start
```

### 4. 切换 100% 高德全国实时 API 模式（两种方式任选）
- **方式 A（界面免重启配置，推荐演示用）**：点击页面右上角 **「配置高德 Key」**，填入在 `lbs.amap.com` 申请的 Web 服务 Key（及可选 JS API 2.0 Key / 通义千问 Key），保存即刻生效，可在「高德调用存证」抽屉实时查看每一条 `LIVE` 调用日志。
- **方式 B（环境变量）**：复制 `.env.example` 为 `.env`，填写 `AMAP_WEB_KEY`、`AMAP_JS_KEY`、`AMAP_JS_SECURITY_CODE`、`LLM_API_KEY`。

### 5. 启动 MCP Server（供 Claude Desktop / Cursor / OpenCode / Cherry Studio 接入）
```bash
npm run mcp
```
暴露 7 个标准 MCP 工具：
- `silver_evaluate_location`
- `silver_compare_two_locations`
- `silver_walking_barrier_audit`
- `silver_emergency_lifeline_check`
- `silver_weather_care_brief`
- `silver_community_blindspot_scan`
- `silver_straight_vs_real_benchmark`

### 6. 使用 CLI 批量评估与导出报告
```bash
npm run cli -- evaluate "杭州市西湖区翠苑一区" --persona slow_cane --out /tmp/cuiyuan.md
npm run cli -- compare "杭州市西湖区翠苑一区" "杭州市余杭区良渚文化村白鹭郡"
npm run cli -- blindspot "北京市朝阳区望京宏昌峻景(紧邻京密路)" --grid 3
npm run cli -- benchmark --persona wheelchair_assisted
```

### 7. Docker 容器化部署
```bash
docker build -t silver-access-city:1.0 .
docker run -p 3001:3001 -e AMAP_WEB_KEY=你的高德WebKey silver-access-city:1.0
```

---

## 配套参赛文档

- [`docs/V2作品方案文档.md`](./docs/V2作品方案文档.md)：完整作品方案文档（背景痛点、高德能力清单、方法论与公式、实证基准、商业模式、社会价值、透明局限与部署指南）
- [`docs/benchmark-report.md`](./docs/benchmark-report.md)：自动化生成的 8 城 35 线定量基准对比实验报告
- [`docs/security-and-quality-report.md`](./docs/security-and-quality-report.md)：自动化生成的静态安全与代码质量扫描报告
- [`docs/演示录屏分镜脚本与复赛答辩卡.md`](./docs/演示录屏分镜脚本与复赛答辩卡.md)：5 分钟内演示录屏分镜脚本 + 复赛 3 个必答题标准答辩卡
