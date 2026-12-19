# 运行、发布与回滚

## 1　生产拓扑和边界

[体验站](https://silver.northpoleforce.top/) 使用单独的 Cloudflare 代理 A 记录，指向现有腾讯云轻量服务器。只使用 `silver.northpoleforce.top`。HTTP 跳转 HTTPS。Nginx 按完整域名匹配本站，转发给本机回环端口 3127。站点有单独的 Let's Encrypt 证书、配置、受限用户和服务目录。不要把共享服务器上的其他站点、默认虚拟主机或整个域的 DNS 策略纳入本应用的发布过程。

| 对象 | 约定 |
| --- | --- |
| 服务 | `silver-access-city.service`，使用 `silvercity` 用户，工作目录为 `/opt/silver-access-city/current` |
| 版本 | `/opt/silver-access-city/releases/<提交缩写>`，current 为原子替换的符号链接 |
| 配置 | `/etc/silver-access-city/runtime.env`，root 属主，权限 0600。仅由服务管理器载入 |
| 入口 | [独立 Nginx 配置](../ops/silver.northpoleforce.top.conf) 与 [systemd 单元](../ops/silver-access-city.service) |
| 运行时 | Node.js 22.24.0，Debian 13，非特权应用进程。Node 采用 IPv4 优先以降低跨区域连接超时 |
| 运维命令 | [发布打包](../ops/publish.py) · [切换与失败恢复](../ops/activate.sh) · [公网复核](../ops/smoke.mjs) |

服务使用已有的云资源。部署脚本只更新已预置的项目，不建主机、不写 DNS、不创建证书。主机标识和腾讯云凭据均不保存在仓库。

## 2　开发与生产配置

从 [.env.example](../.env.example) 复制本地文件时避免覆盖已有配置。密钥通过受控编辑器或凭据管理器注入，不写进命令行、截图、客户端变量、日志或版本管理。

```sh
umask 077
test -e .env || cp .env.example .env
chmod 600 .env
npm ci --ignore-scripts --no-audit --no-fund
npm run verify:all
npm start
```

| 环境变量 | 含义 |
| --- | --- |
| `AMAP_WEB_KEY` | 高德 Web 服务专用密钥。留空可运行固定样例与手算。不要使用浏览器端 JS Key |
| `AMAP_DAILY_LIMIT` | 中国标准时间自然日的进程内请求预算，默认 1500 次，重启会重置。真实硬上限应由服务商控制台设置 |
| `HOST`、`PORT` | 本地默认 127.0.0.1、3001。生产回环监听，外部只走站点 HTTPS |
| `TRUST_LOCAL_PROXY` | 默认 0。只有前置代理可信且覆盖 X-Forwarded-For 时才设 1 |

没有配置密钥时，网页用内置样例和本机计算。线上激活脚本要求已完成真实服务配置。`liveAmapConfigured` 是配置状态，不测试授权、配额和地图可用性，需另用公共起点做一次端到端核验。

### 备选容器方式

```sh
docker build -t silver-access-city:2.0.0 .
docker run --rm --name silver-access-city -p 127.0.0.1:3001:3001 --env-file .env -e HOST=0.0.0.0 -e PORT=3001 -e TRUST_LOCAL_PROXY=0 silver-access-city:2.0.0
```

镜像使用多阶段构建、非特权用户和健康检查。生产采用 systemd。交付机没有 Docker 引擎，本次没有完成容器运行验证。

## 3　更新现有腾讯云站点

1. 用 `git status --porcelain` 确认工作区干净。固定 Node 版本，执行 `npm ci --ignore-scripts --no-audit --no-fund`。Python 3 用于发布编排。确认是要发布的提交。
2. 运行 `python3 ops/publish.py` 只会在本机执行全套检查，构建并输出白名单运行包及 SHA-256 文件。只包含编译文件、依赖声明、锁文件、本站 systemd、Nginx 与激活脚本。不要手工加入 .env 或证书。
3. 更新已预置的本站时，使用已认证的腾讯云 tccli 和主机对应的授权环境，设置 `SILVER_TENCENT_REGION` 与 `SILVER_TENCENT_INSTANCE`。确保 TAT 在线且允许对目标实例执行 RunCommand 和 DescribeInvocationTasks。不要打印本地云账户配置。
4. 运行 `python3 ops/publish.py --deploy`。它会重做检查、使用临时 TAT 命令分片、在主机核验 SHA-256、以非特权用户安装锁定的生产依赖、将目录收回 root 所有，再调用激活脚本。不同运行包使用不同修订号，已有目录会阻止重复覆盖。
5. 激活脚本备份服务和虚拟主机配置，加锁后原子切换、重启本项目、检查回环及 HTTPS。仅本站虚拟主机配置变化时才在 `nginx -t` 通过后重载。激活阶段检查失败会尝试恢复上一版本。之后的公网检查位于自动回滚步骤之外，如失败需判断源站或代理问题。
6. 发布会清空进程内缓存和短时令牌，旧标签页可能需要刷新。请保留上一个已验证目录和对应备份。

```sh
npm run smoke -- https://silver.northpoleforce.top/ "$(git rev-parse --short=12 HEAD)"
curl -fsS https://silver.northpoleforce.top/api/health
```

冒烟检查验证发布标识、配置状态、静态资源、示例、规则问答和 120 提示，不消耗高德配额。随后按[复核步骤](live-audit.md)用一个公共起点检验候选、进度、最终来源、文字路线、底图及其署名。检查后退出试用会话，不要在共享设备上保存测试地点。

### 在全新机器准备同一套服务时

仅在已授权迁移时使用。安装并验证 Node、npm、Nginx、Certbot 和 TAT。创建无登录权限的专用系统用户、项目目录、证书验证目录和 root 专读的环境文件。使用独立虚拟主机完成 HTTP-01 验证并安装证书，检查续期定时器。先校验 Nginx 配置，再将本项目配置启用为同名符号链接。第一版通过已授权传输通道上传运行包及校验值。校验后在新版本目录以非特权账户运行 `npm ci --omit=dev --ignore-scripts --no-audit --no-fund`，收回目录属主，最后执行该版本 `bash ops/activate.sh <修订号>`。后续才使用更新脚本。

## 4　紧急回滚和排查

在已授权主机上先检查当前链接、站点证书、服务状态和回环健康。任何输出对外转发前先检查隐私。不要导出完整进程环境。

```sh
readlink -f /opt/silver-access-city/current
systemctl is-active silver-access-city.service nginx
curl -fsS http://127.0.0.1:3127/api/health
nginx -t
systemctl is-enabled certbot.timer
```

人工回滚时，将 `PREVIOUS_REV` 设为已确认仍保留的上一个健康提交缩写，使用该目录随版激活脚本恢复匹配的服务、应用与虚拟主机配置。只在现场确认目标目录后运行。

```sh
test -n "$PREVIOUS_REV" &&
cd "/opt/silver-access-city/releases/$PREVIOUS_REV" &&
bash ops/activate.sh "$PREVIOUS_REV"
```

随后复核 HTTPS、首页和公共起点。早期版本没有 health.revision 字段，可在主机用 current 链接核实。TAT 传输超时先查看该任务结果，可能已完成。若只有不完整暂存目录，先与当前链接和任务状态核对，再单独隔离该版本。禁止批量删除站点目录。

| 现象 | 检查顺序 |
| --- | --- |
| 站点返回 502 | 服务是否运行、回环 3127、当前版本依赖与配置权限，再检查本站 Nginx |
| 能打开示例，没有真实检索 | health 配置位、浏览器旧页面、服务端是否已重载有效的 Web 服务密钥 |
| 真实检索缺项、限流或慢 | 看脱敏调用的时延和状态。少量瞬时错误允许一次重试。上游额度不足时停止重复请求 |
| 地图不加载 | 先看授权和静态图耗时，超过令牌寿命重新选点。文字路线可以独立使用 |
| 进度最后一次性出现 | 检查 NDJSON 请求头、X-Accel-Buffering 与 no-transform，区分缓存命中与网关缓冲 |
| TLS 即将到期 | 检查证书续期服务和本站 ACME 路径。不要更改整个 Cloudflare 区域的加密模式 |

## 5　隐私、成本与轮换

- 真实地名、候选和路线需由高德处理，服务经 Cloudflare 与新加坡应用节点。页面在查询前提示仅用公开地名。普通上游请求超时 7.2 秒，静态图 14.5 秒，部分临时失败最多重试一次。前端单次等待上限 35 秒。取消等待不保证已发出的上游请求停止计费。
- 进程内最多保留 1500 个候选与 170 份评估，最长 15 分钟。同一候选的完整无缺项结果和静态图可复用 5 分钟。浏览器本标签最多复用 5 次候选检索，最长 2 分钟。标识只供当前用户临时操作，勿公开分享。
- API 响应禁止共享缓存。服务记录按单次请求脱敏，Nginx 本站关闭访问日志。网络、云和上游各有自己的管理策略，不能承诺所有层面零日志。反向代理地址可能被多位访问者共用，限流会相互影响。
- 应用限制每分钟 120 次一般 API、20 次候选、7 次实时评估类和 32 次底图请求，健康页除外。共享预算按上游请求计数，单次评估包含多次请求。多进程扩容前应将令牌、预算和队列迁到受控共享机制并复核保留期限。
- 密钥轮换使用服务商新凭据，先用安全编辑器原子更新 root 权限文件，再重启本站、使用公共地点校验，确认成功后撤销旧凭据。如疑似泄露，先在提供方禁用相关凭据，回查用量与可见范围，再部署替代值。
- 默认只持久化大字偏好。用户勾选后才保存公共地点、起点坐标、核查备注和实走记录。可在“更多工具 → 本机核查记录”删除，或清除本站浏览器存储。文本、文件和图片一经下载或自助分享，应用无法远程删除。
