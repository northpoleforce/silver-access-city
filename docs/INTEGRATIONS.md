# 接入指南 · HTTP、CLI 与 MCP

源码、命令和路径都从仓库根目录开始。开发、测试与生产构建方式见 [README](../README.md)。外部集成可先用固定样例走通调用，真实查询仅使用公开地名。地点数据、返回报告及个人记录均不应原样写入日志。

## 1　HTTP

本地生产服务的默认地址是 `http://127.0.0.1:3001`。接口前缀为 `/api`，POST 接受 `application/json`，上限 16 KiB，拒绝浏览器跨站提交。请求模式 `source` 可指定 `demo` 或 `live`。省略时按服务配置选择。调用方应显式填写来源，并检查返回的 `dataSourceMode` 为 `demo` 或 `live_amap`。

| 方法与路径 | 输入 | 关键输出 |
| --- | --- | --- |
| GET `/api/health` | 无 | 进程状态、版本、发布提交缩写或 null、是否配置高德。不能证明上游此刻可用 |
| GET `/api/meta` | 无 | live、四种出行方式和十个固定示例 |
| POST `/api/places` | query，city 可选 | places 列表，含 name、kind、district、address、placeId |
| POST `/api/evaluate` | address、city、placeId、source 和出行设置 | requestId、walkingAudits、emergencyRoutes、weatherCare、dimensions、coverage、missing、evidence |
| GET `/api/map/{requestId}/{index}` | 本次真实评估的标识与从 0 开始的路线下标 0 至 4 | 高德静态 PNG。无可用地图时返回错误 |
| POST `/api/compare` | leftAddress、rightAddress，可附 leftCity、rightCity、leftPlaceId、rightPlaceId、source 和出行设置 | winner、scoreDelta、headlineInsight、decisiveDiffs 和两侧结果 |
| POST `/api/blindspot` | districtAddress、gridSize 为 3 或 4，可附 city、placeId、source 和出行设置 | 网格 cells、summary。少于两类已知服务时无网格总分和排名 |
| GET `/api/benchmark` | 查询参数 personaId 可选 | 35 条固定样例与汇总，无网络实测 |
| POST `/api/agent/chat` | message，可附 requestId、otherId 和出行设置 | intent、reply、traces、相关结果。该接口接收调用方提交的信息，网页内问答另行本地执行 |
| POST `/api/report/markdown` | requestId，可附 otherId 和出行设置 | markdown 文本，不含浏览器核查记录 |

出行设置均可省略。`personaId` 取 `active_elder`、`slow_cane`、`wheelchair_assisted`、`cardio_priority`，默认慢行拄杖。`speed` 为每秒 0.2 至 2 米。`customWeights` 只接受 `emergency`、`walking`、`daily`、`park`、`quiet`，每项 0 至 100。省略项按出行方式默认权重补齐。HTTP 不接受自带密钥、任意上游地址或外部模型参数。

### 最小离线数据示例

先启动本地服务。此例只在本地服务和脚本之间通信，不调用地图服务。

```sh
node --input-type=module <<'NODE'
const post = async (path, data) => {
  const response = await fetch('http://127.0.0.1:3001/api/' + path, {
    method: 'POST',
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify(data)
  })
  const body = await response.json()
  if (!response.ok) throw Error(body.error)
  return body
}
const result = await post('evaluate', { address: '翠苑一区', source: 'demo' })
const answer = await post('agent/chat', {
  requestId: result.requestId, message: '去社区医院歇三分钟呢？'
})
console.log(result.dataSourceMode, answer.reply)
NODE
```

预计返回 `demo` 和约 17.1 分钟的示例答复。整站复核可执行 `npm run smoke -- http://127.0.0.1:3001/`。

### 真实检索与进度

1. POST `/api/places`，例如 `{"query":"桃源村","city":"深圳"}`。展示候选名称、类别和行政区，等待用户选择。
2. 在同一进程存活期内把候选 `name` 原样放到 `address`，连同其 `placeId` 与 `source:"live"` 传给 `/api/evaluate`，禁止把其他地点名称拼到候选上。
3. 普通调用默认返回一个 JSON。若明确发送 `Accept: application/x-ndjson` 且携带 live 和 placeId，则逐行解析。每行 `type` 为 `progress`、`done` 或 `error`。进度体包含设施数、步行数以及医院与天气是否已处理。最终结果从 `done.result` 读取。已发送响应头后也可能出现 `error` 帧，务必检查最终帧并处理连接意外中断。
4. 如需地图，用未裁剪的原始评估结果定位路线下标，按需请求。仅把短时标识交给当前调用方。评估标识不能用作长期公开报告链接。

### 错误与处理

| HTTP / 代码 | 应对 |
| --- | --- |
| 400、413、415 | 检查 JSON 类型、长度、未知字段、范围与敏感信息提示 |
| 410 EXPIRED | 令牌过期、进程重启或已被淘汰。重新检索确认 |
| 422 NO_DEMO、AMBIGUOUS、NO_ROUTES | 选已收录的样例，或确认更具体的公共起点。仍无数据时手算 |
| 429 LIMIT | 遵循限流响应，避免自动连续重试。上游配额不足时改用样例 |
| 502、503 | 检查服务配置、配额和上游可用性。不能将失败伪装成示例结果 |

## 2　命令行

```sh
npm run --silent cli -- help
npm run --silent cli -- evaluate 翠苑一区 --demo --out report.md
npm run --silent cli -- compare 翠苑一区 良渚文化村 --persona slow_cane --demo
npm run --silent cli -- blindspot 翠苑一区 --grid 4 --demo
npm run --silent cli -- benchmark --persona wheelchair_assisted
npm run --silent cli -- audit 翠苑一区 --demo
```

示例审计结果为 `[]`。以下两条会产生真实地图请求，需先配置服务端密钥。

```sh
npm run --silent cli -- places 桃源村 --city 深圳
npm run --silent cli -- evaluate 桃源村 --residence --city 深圳 --district 南山区 --out report.md
```

`--residence` 要求名称、城市、行政区和住宅类别唯一匹配。需要指定具体出入口时可用网页或 MCP 选点。单次 CLI 调用独立启动进程，应用层限额不能代替服务商配额。

## 3　标准输入输出 MCP

先执行 `npm run build`。下面是客户端配置结构，使用本地实际绝对路径替换示意路径。配置只启动本机进程，未在公网开放 MCP 端口。真实查询凭据通过受信启动环境注入，不写进配置示例。使用开发入口时请用 `npm run --silent mcp` 防止 npm 标题干扰标准输出。

```json
{
  "mcpServers": {
    "silver-access-city": {
      "command": "node",
      "args": ["/absolute/path/silver-access-city/dist/server/mcp-server/src/index.js"]
    }
  }
}
```

| 工具 | 输入重点 | 用途 |
| --- | --- | --- |
| `silver_find_places` | query、city | 高德真实候选检索，交给用户确认 |
| `silver_evaluate_location` | address、placeId、source、personaId、speed | 单点 Markdown 报告 |
| `silver_compare_two_locations` | leftAddress、rightAddress、两侧 placeId、source、personaId、speed | 两处同条件比较 |
| `silver_walking_barrier_audit` | 同单点评估 | 距离、绕行、高差、加时与达标状态 |
| `silver_emergency_lifeline_check` | address、placeId、source | 兼容工具名。只返回普通车程和使用边界 |
| `silver_weather_care_brief` | 同单点评估 | 天气、时间与家人提醒 |
| `silver_community_blindspot_scan` | districtAddress、placeId、source、gridSize | 社区走访优先核实方向 |
| `silver_straight_vs_real_benchmark` | personaId | 固定样例方法对照 |

准确的参数定义见 [MCP 服务](../mcp-server/src/index.ts)。真实调用请在同一个 MCP 会话里先取候选，再用对应名称和令牌评估。没有 Key 时可传 `{"address":"翠苑一区","source":"demo"}` 直接复核单点报告。第三方 MCP 客户端可能把报告转给其模型提供方，接入前应确认数据使用授权。
