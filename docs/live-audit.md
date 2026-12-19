# 公网复核 · 深圳市南山区桃源村

在 [体验站](https://silver.northpoleforce.top/) 以新会话查询“深圳市南山区桃源村”，手动选择“桃源村 · 住宅”。记录来自页面的“来源与评分依据 → 查看接口与耗时”。时间为 2026 年 12 月 20 日北京时间，应用构建来自 `2529032af9ed`，地名是事先选定的公共样本。

## 页面所见

- 慢行拄杖，每秒 0.65 米。取得 5 条代表步行路线，估计 4 条在单程 15 分钟内。把每条路线都加 3 分钟休息，散步从 12.2 变成 15.2 分钟，剩 3 条在限时内。
- 浏览器在收到完整结果前分别观察到 1/15、4/15、12/15 的实际处理进度。进度只统计环节处理完毕，失败项不会变成成功。底图按需另载，原始图片为 650 × 440 像素，保留高德图标与审图号。
- 19 次关联请求中有 1 次步行规划返回 10021，后续取得路线。此表保留这一失败。候选和评估之间包括人工选择时间，单次请求耗时不可相加作为等待时间。调整出行方式后复用已取得的路线。

## 单次请求明细

仅保留接口、公共参数、时间和结果摘要。用户输入、坐标、令牌和凭据均不作记录。空的 `types` 表示使用关键词检索，上游未发送空类型参数。表中不含另行加载的静态底图。

| 序号 | 完成时刻 | 能力 | 接口 | 保留参数 | 结果 | 毫秒 |
| ---: | --- | --- | --- | --- | --- | ---: |
| 1 | 03:37:53 | 地点候选 | `/v3/assistant/inputtips` | 已省略 | 返回 10 项 | 2911 |
| 2 | 03:38:16 | 买菜 | `/v3/place/around` | `types= radius=1500 offset=12 sortrule=distance extensions=base` | 返回 8 项 | 412 |
| 3 | 03:38:17 | 社区医疗 | `/v3/place/around` | `types= radius=1500 offset=12 sortrule=distance extensions=base` | 返回 12 项 | 480 |
| 4 | 03:38:17 | 养老服务 | `/v3/place/around` | `types= radius=1500 offset=12 sortrule=distance extensions=base` | 返回 2 项 | 419 |
| 5 | 03:38:18 | 散步 | `/v3/place/around` | `types=110101 radius=1500 offset=12 sortrule=distance extensions=base` | 返回 6 项 | 392 |
| 6 | 03:38:19 | 买药 | `/v3/place/around` | `types=090601 radius=1500 offset=12 sortrule=distance extensions=base` | 返回 12 项 | 2668 |
| 7 | 03:38:19 | 交通干扰 | `/v3/place/around` | `types= radius=400 offset=12 sortrule=distance extensions=base` | 返回 2 项 | 404 |
| 8 | 03:38:19 | 公交地铁 | `/v3/place/around` | `types=150500\|150700 radius=800 offset=12 sortrule=distance extensions=base` | 返回 12 项 | 839 |
| 9 | 03:38:19 | 天气实况 | `/v3/weather/weatherInfo` | `extensions=base` | 返回 1 项 | 357 |
| 10 | 03:38:20 | 天气预报 | `/v3/weather/weatherInfo` | `extensions=all` | 返回 1 项 | 358 |
| 11 | 03:38:20 | 步行规划 | `/v3/direction/walking` | 已省略 | 返回 1 项 | 355 |
| 12 | 03:38:21 | 步行规划 | `/v3/direction/walking` | 已省略 | 返回 1 项 | 359 |
| 13 | 03:38:21 | 步行规划 | `/v3/direction/walking` | 已省略 | 返回 1 项 | 777 |
| 14 | 03:38:21 | 步行规划 | `/v3/direction/walking` | 已省略 | 返回 1 项 | 346 |
| 15 | 03:38:22 | 步行规划 | `/v3/direction/walking` | 已省略 | 高德返回 10021 | 985 |
| 16 | 03:38:23 | 步行规划 | `/v3/direction/walking` | 已省略 | 返回 1 项 | 356 |
| 17 | 03:38:24 | 步行规划 | `/v3/direction/walking` | 已省略 | 返回 1 项 | 361 |
| 18 | 03:38:24 | 医院 | `/v3/place/around` | `types=090101 radius=6000 offset=12 sortrule=distance extensions=base` | 返回 1 项 | 6640 |
| 19 | 03:38:25 | 驾车规划 | `/v5/direction/driving` | `strategy=32 show_fields=cost` | 返回 3 项 | 389 |

## 如何复查

在网页主动发起同名查询，按市、区、名称及类别确认，再进入“更多工具 → 来源与评分依据”，展开明细或下载本次脱敏记录。线上每次结果可随上游数据、网络及配额改变。出现服务缺项时，按当次实际覆盖解释。另见[十城复核](live-check.md)和[方法说明](ARCHITECTURE.md)。
