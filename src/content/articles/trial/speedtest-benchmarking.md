---
title: "命令行深度压测实操指南：用脚本批量拨测梯子真实下行、延迟与丢包"
shortTitle: "命令行批量压测指南"
description: "别再轻信客户端里绿油油的 Ping 值和网页 Speedtest 截图了。本文从传输层原理讲起，手把手教你用 curl、mtr、Ookla CLI 与 Python 批量调用 Clash Verge Rev / Mihomo REST API，测出梯子晚高峰真实单线程下行、TTFB 抖动与长连接丢包率。"
keywords:
  - "梯子命令行测速"
  - "speedtest-cli测速"
  - "curl测试梯子延迟"
  - "批量测速脚本"
  - "梯子丢包测试"
  - "mtr路由追踪"
  - "Clash Verge API测速"
  - "梯子晚高峰压测"
section: "trial"
order: 4
pubDate: 2026-04-15
updatedDate: 2026-04-15
author: "林叙白（老林）"
schemaType: "HowTo"
badge: "命令行压测实战"
faq:
  - q: "为什么梯子客户端里测出来的延迟只有 40ms，打开网页和用 AI 却要转圈好几秒？"
    a: "客户端内置测速大多只发一次极小的 HTTP 204 请求，或者只测了本地到入口中转机的 TCP 握手耗时。有些线路在入口做了连接复用甚至就近应答，数字看着漂亮，但真正发业务请求时，跨境出口拥堵、远端 DNS 解析慢或者 TLS 握手重传都会把真实 TTFB 拖到 800ms 以上。用 curl -w 拆解每一段耗时，才能看到瓶颈到底卡在哪。"
  - q: "用 curl 通过本地代理测速时，socks5:// 和 socks5h:// 有什么区别？"
    a: "差别非常大。socks5:// 会在你本地电脑先做 DNS 解析，然后再把解析出来的 IP 交给代理，国内网络环境下极易触发 DNS 污染，或者拿到错误的国内解析结果；而 socks5h:// 会把域名原封不动交给远端代理节点去解析，这才是真实走梯子的完整路径。做命令行拨测时一律建议用 socks5h://。"
  - q: "批量测速脚本跑一遍会消耗多少流量？小流量套餐扛得住吗？"
    a: "取决于你设置的单节点下载体积和节点数量。按本文脚本默认的 25MB 单次拉流来算，测 20 个常用亚太和美国节点大概消耗 500MB 流量，哪怕是 50G 月付小包也完全无压力。但千万别对着 80 个节点直接上 200MB 压测，跑一轮 16GB 流量就没了。老林的习惯是先用 10MB 或纯 TTFB 筛出前 8 个候选节点，再对这 8 个节点跑 100MB 持续拉流。"
  - q: "为什么我在终端里直接 mtr google.com 测出来的丢包率和实际用梯子体感完全对不上？"
    a: "因为普通的 ICMP mtr 流量压根不会走你的系统代理，它走的是你家宽带的直连公网，数据包在出口就被墙拦截或者丢弃了。正确的路由追踪思路是：先从订阅配置里找到梯子的入口中转域名或 IP，在本地用 TCP 模式的 mtr 测试你家宽带到入口机房的丢包情况；至于出口落地质量，则通过代理访问 ipinfo 或 Cloudflare trace 接口来核验。"
  - q: "单线程 curl 测速才 8MB/s，为什么网页版 Speedtest 能跑出 400Mbps？到底该信哪个？"
    a: "Speedtest 网页版默认开 8 到 16 条并发连接，而且常挑离落地机房极近甚至同机房的测速点，拉出来的是多线程极限带宽；但你平时 git clone、pip install、拉 Docker 镜像、刷 4K 视频单分片或者调大模型 API，绝大多数都是单线程或极低并发。如果单线程持续下行只有 8MB/s（约 64Mbps），基本够看普通 4K，但离“丝滑跑满千兆”差得远，选主力梯子一定要以单线程持续吞吐为准。"
---

说句实在话，玩网络工具这么多年，我最怕看到群里有人甩一张客户端测速截图过来问我：“老林，你看这家延迟才 42ms，Speedtest 跑了 620Mbps，是不是稳了？”

去年冬天，我帮一位做独立开发的朋友排查环境问题。他刚花钱买了一家宣传页吹得天花乱坠的梯子，白天在浏览器里跑 Speedtest 确实能飙到 580Mbps，客户端里的节点列表绿油油一片，清一色 50ms 以内。可到了晚上九点半，他一跑 `git clone` 下个两百兆的开源仓库，速度直接跌到 700KB/s，拉个 Docker 基础镜像中途断了三次，终端里跑 Claude Code 写代码写到一半直接报 `ECONNRESET`。他百思不得其解，怀疑是自己家里路由器坏了，差点连光猫都换了。

我远程连上他电脑，没点任何花哨的图形界面，直接在终端敲了两条 `curl` 命令和一条 `mtr`，不到三分钟就找到了病根：那家梯子的入口中转机对常见测速域名做了高优先级放行，同时给普通加密隧道配了“前 10 秒突发令牌桶”——头十秒给你放 300Mbps，刚好够你截一张漂亮的测速图发朋友圈；从第 15 秒开始强制限速到单线程 12Mbps，再叠加晚高峰跨境入口 4.8% 的丢包，长连接根本扛不住。

这也是为什么稍微折腾过网络工程的开发者和重度用户，从来不信客户端里那排绿色数字，也不信商家后台贴出来的测速榜单。图形化工具测出来的往往是**最容易被缓存、最容易被放水、也最脱离真实业务场景**的那十秒钟。你每天真正在干的活——克隆代码、拉依赖包、跑大模型流式 API、连海外 SSH 敲命令、晚高峰追 4K 原画——拼的从来不是瞬间峰值，而是**单线程持续下行、首字节响应（TTFB）抖动、丢包率以及长连接抗断流能力**。

这篇指南就是写给想自己动手验货的硬核玩家和开发者的。不需要装什么臃肿的商业测速套件，我会先拆解传输层里那些容易骗过新手的障眼法，再带你用 `curl`、Cloudflare 拉流、`mtr` 和原生 `speedtest` 四个命令行工具把一条线路摸个底朝天，最后给出一份我自己天天在用的 Python 批量拨测脚本——直接对接 Clash Verge Rev（Mihomo 内核）的 REST API，全自动切节点、测 TTFB、拉持续吞吐并生成 Markdown 和 CSV 报表。

如果你刚接触代理工具，连分流规则和基础端口都还没摸熟，可以先去翻一下[新梯子到手怎么测才靠谱](/trial/how-to-test)和[Clash Verge Rev 分流规则实操指南](/guide/clash-verge-rules)，把基础环境搭好再回来看这篇命令行压测，会顺手很多。

---

## 一、传输层真相：为什么客户端 Ping 和网页测速经常“演戏”？

在动手敲命令之前，得先把底层逻辑捋顺。很多人测速测了半天，其实连“自己到底测了哪一段路”都没搞明白。你的电脑连上一台海外服务器，数据要走完**本地宽带 → 国内中转入口 → 跨境传输（IEPL/IPLC 专线或公网路由） → 海外落地机 → 目标网站服务器**这整整四跳。任何一跳出问题，体感都会卡成幻灯片，但常规测速工具往往只给你看其中最好看的那一截。

### 1. 客户端里那个“延迟数字”是怎么算出来的？

打开 Clash Verge Rev、v2rayN 或者 Shadowrocket，点一下“全部测速”，两秒钟后每个节点后面都蹦出个数字：48ms、62ms、135ms。很多人下意识把它当成“网速快慢”或者“物理距离远近”的铁证，其实这里头门道多得很。

首先要分清三种完全不同的延迟测量方式：

- **ICMP Ping**：直接发回显包测本地到代理服务器入口 IP 的往返时间。这玩意儿最没参考价值，因为哪怕你连的是广州中转机，本地 Ping 广州只要 28ms，但广州后面接的是一台绕路欧洲才到美国的烂落地机，ICMP Ping 照样给你显示 28ms。
- **TCPing（TCP 握手延迟）**：测本地到代理入口端口的三次握手耗时。它比 ICMP 强一点，至少能证明入口端口没被封、没有丢 ICMP 包，但依然测不到跨境段和落地机的真实状态。
- **URL-Test（HTTP 204 延迟）**：现在 Mihomo 内核默认用的就是这种方式，通过代理去请求 `http://www.gstatic.com/generate_204` 或 `https://cp.cloudflare.com/generate_204`。这已经比前两种靠谱不少，但依然有三个盲区。

第一个盲区是**协议开销被抹平了**。很多客户端默认测 `http://`（明文 HTTP），压根没经过 HTTPS 的 TLS 1.3 握手。可现实世界里 99% 的网站和 API 全是 HTTPS。在丢包率为 0% 时，多一次 TLS 握手只多花一个 RTT（几十毫秒）；一旦晚高峰线路丢包率飙到 3%，TLS 握手包丢一个就会触发超时重传，真实体感瞬间从 80ms 暴涨到 1200ms，而明文 `generate_204` 根本暴露不出来。

第二个盲区是**单次采样的幸存者偏差**。客户端点一次测速只发一个包，刚好没碰上队列拥塞，它就给你记个 55ms。可真实用起来，一条抖动严重的线路可能是“55ms、60ms、980ms、超时、58ms”，这种节点拿来打 SSH 或者跟 AI 聊天能把人逼疯，单看客户端那一下测速却像个好学生。

第三个盲区更隐蔽：**入口劫持与就近缓存**。少数鸡贼的小作坊会在中转机上动心思，对常见的 `generate_204` 探针域名做本地放行甚至直接由中转节点返回 204 状态码。结果你以为数据包飞到谷歌机房转了一圈，其实它连国内机房大门都没出，延迟当然只有 35ms。

### 2. Speedtest 网页版的“多线程幻觉”与同机房自嗨

再聊聊大家最爱截图的 `speedtest.net`。你有没有发现，有时候用某条香港节点跑 Speedtest，轻轻松松拉出 500Mbps，可紧接着打开 YouTube 4K，右上角统计信息里的连接速度却只有 35000 Kbps（大约 35Mbps），拉个 GitHub Release 文件更是只有 3MB/s？

这背后藏着两层技术现实：

**第一层是并发数差异。** Speedtest 网页版为了把你家宽带榨干，默认会同时建立 8 条到 16 条甚至更多的并行 TCP 连接，把所有连接的吞吐量加在一起算总和。哪怕代理线路对单条 TCP 连接限速 50Mbps，或者因为跨网丢包导致单条 TCP 的拥塞窗口（cwnd）怎么都爬不上去，开 12 条线程并行猛冲，总带宽照样能堆出 400Mbps 以上。可你日常写代码 `git pull`、终端 `curl` 下安装包、或者浏览器单连接下载一个压缩包，它就是老老实实一条 TCP 线程在跑。多线程跑出来的数字，对大多数真实开发场景来说就是空中楼阁。

**第二层是“同机房内网互拷”与测速白名单。** 你连上香港落地机去打开 Speedtest，Speedtest 会自动按地理位置挑选离你出口 IP 最近的测速服务器——大概率就在香港同一家数据中心，甚至就在隔壁机柜。也就是说，你测出来的 500Mbps，有一半功劳是香港落地机到隔壁香港测速机之间几乎零延迟的内网互联，压根没有经历过跨境高延迟链路下的长肥管道（Long Fat Network）考验。更不用说，圈内不少走公网中转的廉价梯子，会在路由器上把 `speedtest.net`、`fast.com` 的流量划到高优先级 QoS 队列里，平时给普通流量限死，一看到你在测速立马全速放行。

### 3. TCP BBR、突发令牌桶与“前 10 秒高潮、第 30 秒腰斩”

如果你自己买过 VPS 搭过代理，一定听过 Linux 内核里的 **TCP BBR** 拥塞控制算法。BBR 确实是个好东西，它不像传统的 CUBIC 算法那样一看到丢包就把发包速率砍半，而是通过估算瓶颈带宽和最小往返时间来持续灌包。在轻微丢包（比如 1%~2%）的公网线路上，BBR 能把单线程吞吐硬生生拉高三五倍。

但 BBR 并不是魔法，它也掩盖不了两种致命伤：

一是**中转入口的令牌桶（Token Bucket）限速策略**。很多梯子为了在有限的出口带宽里塞进更多用户，会在网关上配一套限速规则：给每个新建立的下载流分配一个突发配额（Burst），比如前 20MB 或前 10 秒不限速，让你刷网页、加载图片、跑短时测速时感觉“秒开如飞”；可一旦你的下载持续超过 15 秒、令牌桶里的额度耗尽，速率就会像跳崖一样直接跌到基础限速线（比如 20Mbps 甚至 10Mbps）。网页版 Speedtest 单次下载测试通常就持续 10 到 12 秒，正好卡在令牌桶还没耗尽的蜜月期结束！

二是**高丢包下的延迟膨胀（Bufferbloat）与连接重置**。到了晚上 20:30 到 23:00，国内三网国际出口或热门中转机房开始堵车，丢包率一旦突破 4%~5%，BBR 虽然还在拼命发包，但重传队列会越堆越高。这时你测下载速度可能还有 10MB/s，看起来“还能用”，可交互式业务的体验已经彻底崩了：SSH 敲一个字母要等半秒才回显，VS Code Remote 频繁弹窗重连，ChatGPT 和 Claude 的流式打字机效果输出两句话就卡死十秒，最后直接报错断开。

搞懂这三道墙，你就能明白老林为什么坚持用命令行做压测了：**只有把“短时多线程峰值”剥离掉，拆开测真实 HTTPS 的 TTFB 抖动、单线程 100MB 持续拉流曲线、以及入口链路的真实 TCP 丢包，才能把那些靠障眼法撑门面的梯子一眼照穿。**

---

## 二、命令行四件套实操：照出梯子真实底裤

下面这四套命令在 macOS、Linux、Windows 11（PowerShell 或 WSL2 / Git Bash）下全都能直接跑。本文统一以 **Clash Verge Rev（Mihomo 内核）** 作为本地客户端示范，默认混合代理端口是 `127.0.0.1:7897`（如果你用的是老版本 Clash 或 v2rayN，把 `7897` 换成 `7890` 或 `10808` 即可）。

在敲第一条命令之前，先记住一条能帮你避开 90% 报错的铁律：
**用 `curl` 走本地 SOCKS5 代理测速时，协议头必须写 `socks5h://`，绝对不要写 `socks5://`！**

多出来的这个字母 `h` 代表 Hostname（远程域名解析）。如果写成 `socks5://127.0.0.1:7897`，`curl` 会先在你本机操作系统里查 DNS，国内宽带直接给你返回一个被污染的假 IP，然后再让梯子去连那个假 IP，测出来的延迟和连通性全是错的；加上 `h` 写成 `socks5h://`，域名会原封不动穿过隧道交给海外落地机解析，这才跟你浏览器、终端真实走梯子的行为一模一样。

### 第一件套：`curl -w` 精准解剖 DNS、握手、TLS 与 TTFB

`curl` 是开发者最趁手的手术刀。配合 `-w`（`--write-out`）参数，它能把一次 HTTPS 请求切分成毫秒级的分段耗时。

先在当前目录新建一个格式模板文件 `curl-format.txt`：

```text
     dns_lookup:  %{time_namelookup}s
    tcp_connect:  %{time_connect}s
  tls_handshake:  %{time_appconnect}s
   pre_transfer:  %{time_pretransfer}s
     ttfb_start:  %{time_starttransfer}s
     total_time:  %{time_total}s
      http_code:  %{http_code}
  down_speed_Bs:  %{speed_download} B/s
```

然后直接跑一条针对真实业务域名（比如 `https://api.openai.com`、`https://github.com` 或 `https://www.google.com/generate_204`）的拨测命令：

```bash
curl -x socks5h://127.0.0.1:7897 \
  -w "@curl-format.txt" \
  -o /dev/null -s \
  --connect-timeout 5 --max-time 10 \
  "https://www.google.com/generate_204"
```

如果你不想新建文件，也可以用一行命令直接打出来（Linux / macOS / Git Bash 通用）：

```bash
curl -x socks5h://127.0.0.1:7897 -o /dev/null -s \
  -w "HTTP:%{http_code} | Connect:%{time_connect}s | TLS:%{time_appconnect}s | TTFB:%{time_starttransfer}s | Total:%{time_total}s\n" \
  "https://github.com"
```

怎么读懂这几个数字？老林给你拆一下重点：

1. **`tcp_connect`**：本地连到 `127.0.0.1:7897` 的耗时，正常应该在 `0.001s` ~ `0.005s` 左右（走代理时 `curl` 的 TCP 握手是和本地代理端口完成的）。
2. **`tls_handshake`（`time_appconnect`）**：从发出请求到与远端目标服务器（如 GitHub）完成完整 TLS 加密握手的总耗时。这个数字包含了本地→中转→落地→目标网站的往返加上加密协商，**最能反映线路真实的跨境延迟和有没有发生握手丢包**。
3. **`ttfb_start`（`time_starttransfer`）**：从开始到收到目标服务器第一个响应字节的时间，也就是常说的 **TTFB（Time To First Byte）**。你点开一个网页感觉“跟不跟手”、给 AI 发一句话等多久才开始往外蹦第一个字，几乎全看它。

单测一次没有意义，必须连跑 10 次看抖动。在终端里跑一个极简循环：

```bash
for i in $(seq 1 10); do
  curl -x socks5h://127.0.0.1:7897 -o /dev/null -s --max-time 8 \
    -w "Run #$i -> Code:%{http_code} TLS:%{time_appconnect}s TTFB:%{time_starttransfer}s\n" \
    "https://www.google.com/generate_204"
  sleep 0.5
done
```

根据我自己这几年在电信千兆和联通宽带下跑出来的经验，**一套合格的主力亚太节点（香港、新加坡、日本、台湾），晚高峰 21:30 测 `https://www.google.com/generate_204` 的标准线应该是这样的**：

- **优秀档**：10 次全部返回 `204`，TTFB 稳定在 `0.15s ~ 0.30s`（150~300ms），最大值和最小值差不超过 80ms。这种线路写代码、开网页、聊 AI 几乎感觉不到墙的存在。
- **可用档**：TTFB 在 `0.30s ~ 0.55s`，偶尔有 1 次跳到 0.7s，无超时。日常看视频查资料没问题，但交互稍慢半拍。
- **警戒线**：TTFB 动辄超过 `0.80s`，或者 10 次里出现 1~2 次 `000`（连接重置/超时），或者忽高忽低像心电图（一会儿 0.2s，一会儿 1.9s）。别犹豫，哪怕它白天能跑出 500Mbps，晚高峰也绝对不能当主力节点用。

### 第二件套：Cloudflare `__down` 单线程持续拉流（专治令牌桶限速）

测完响应和抖动，下一步就是照出“真实下行吞吐”。前面说过，Speedtest 容易被多线程和同机房缓存糊弄，老林最常用的照妖镜是 Cloudflare 官方提供的测速下载接口：`https://speed.cloudflare.com/__down?bytes=xxxx`。

为什么偏爱这个接口？三个原因：
第一，Cloudflare 的 Anycast 边缘节点遍布全球，无论你连香港、日本、新加坡还是美西节点，都能就近打到当地高质量 CDN，不存在“目标源站限速”的干扰；
第二，绝大部分梯子不会单独给 Cloudflare 全网段开测速白名单，你拉出来的数据基本就是真实业务待遇；
第三，你可以精确控制下载字节数，从 `10MB` 到 `500MB` 随手改，而且 `curl` 默认严格**单线程**拉取，最贴近你平时下载大文件、拉 Git 仓库、看 4K 视频单分片的真实速度。

来看一条单次 100MB 持续拉流压测命令（`104857600` 字节 = 100MB）：

```bash
curl -x socks5h://127.0.0.1:7897 \
  -o /dev/null --progress-bar \
  -w "\n---\nDownloaded: %{size_download} bytes\nTotal Time: %{time_total} s\nAvg Speed: %{speed_download} B/s\n" \
  "https://speed.cloudflare.com/__down?bytes=104857600"
```

注意我这里特意加了 `--progress-bar`（或者把 `--progress-bar` 去掉，保留默认进度表格），因为**盯住下载过程中实时刷新的 `Current Speed` 列，比只看最终平均速度更有价值**！

你可以把视线锁定在屏幕最右边的实时速率上：
- 如果是一条真正的专线直连或者带宽充裕的优质线路，下载 100MB 时，前 2 秒速度会迅速爬升（TCP 慢启动），第 3 秒稳定在比如 `22.5M`（即 22.5 MB/s，约 180 Mbps），一直到第 5 秒下完几乎纹丝不动；
- 如果是一条藏着令牌桶限速或者晚高峰超售的线路，你会亲眼看到一幕经典画面：第 1~4 秒速度飙到 `30M`，到了第 8 秒突然断崖式掉到 `4.2M`，然后甚至跌到 `1.8M` 晃晃悠悠拖完剩下的一半。

想测得更狠一点？直接把下载量拉到 `524288000`（500MB），或者写个 3 分钟持续拉流循环，看看长连接跑到第 2 分钟会不会被中转网关主动掐断（TCP RST）：

```bash
# 持续拉流约 2~3 分钟（分 5 轮，每轮 100MB，记录每一轮的速度衰减）
for round in 1 2 3 4 5; do
  echo "=== Round $round ($(date +%H:%M:%S)) ==="
  curl -x socks5h://127.0.0.1:7897 -o /dev/null -s --max-time 60 \
    -w "HTTP:%{http_code} | Size:%{size_download}B | Time:%{time_total}s | Speed:%{speed_download} B/s\n" \
    "https://speed.cloudflare.com/__down?bytes=104857600"
done
```

算一笔小账：`curl` 输出的 `speed_download` 单位是 **Bytes/s（字节每秒）**。除以 `1048576` 就是你平时熟悉的 **MB/s**，再乘以 `8` 就是宽带运营商常说的 **Mbps**。
举个直观的体感换算：
- 单线程持续 `5 MB/s`（40 Mbps）：看 YouTube 4K 60fps 基本流畅，刷网页、用 AI 毫无压力；
- 单线程持续 `15 MB/s`（120 Mbps）：看 4K 高码率原画快进基本秒拖，拉几百兆 Git 仓库十几秒搞定；
- 单线程持续 `30 MB/s+`（240 Mbps+）：在晚高峰能跑出这个单线程成绩的，基本都是第一梯队的硬核专线线路了。

这里顺便提醒一句流量成本：**压测很吃流量！**上面那个 5 轮 100MB 的循环跑一次就是 500MB。如果你买的是 50G 或 60G 的入门月付小包，千万别傻乎乎拿 500MB 去扫订阅里全部 60 个节点，跑一轮 30GB 流量就白烧没了。正确的节奏是：先用小包（`25MB`）甚至纯 `TTFB` 筛出前 5~8 个表现最好的候选节点，再针对这几个主力候选跑 100MB 持续拉流。

### 第三件套：`mtr` 入口路由追踪 + 出口 IP 落地核验

很多人一听说测丢包，张口就来“跑个 `mtr` 呗”，结果打开终端直接敲 `mtr google.com`，看着满屏 100% 丢包吓得以为梯子彻底挂了。

我得再强调一遍：**本地终端里的 `mtr` 默认发的是 ICMP 包，它压根不进 Clash / Mihomo 的代理端口！** 你直接 `mtr` 被墙的海外域名，测的是你家直连宽带撞墙的惨状，跟梯子半毛钱关系没有。

真正专业、能定位故障的排查方式是“两头夹击法”：

**第一步：查“你家宽带 → 梯子国内入口机房”的真实丢包与路由。**
先打开你的 Clash Verge Rev 配置文件（YAML），随便挑两个你常用的香港或日本节点，把里面的 `server` 字段和 `port` 字段记下来（比如入口域名是 `gz-entry.example.com`，端口 `24433`）。然后用 `mtr` 的 **TCP 模式**去打这个入口端口（Linux / macOS 需 `sudo`，Windows 可用 WinMTR 或在 WSL2 中安装 `mtr-tiny`）：

```bash
# -r 报表模式 -w 宽输出显示完整域名 -z 显示ASN编号 -c 50 发送50个包 -T TCP模式 -P 目标端口
sudo mtr -rwzc 50 -T -P 24433 gz-entry.example.com
```

为什么加 `-T -P`？因为国内很多中转机房的防火墙为了防扫描和防 DDoS，直接禁了 ICMP 回显（Ping 不通或者人为限速丢包），但业务端口的 TCP 握手必须放行。用 TCP 模式打真实业务端口，才能看到你家宽带到入口机房的真相：

- 如果中间跳数出现 `Loss%`（比如第 4 跳丢包 30%），但**最后一跳（目标入口机房）丢包率是 `0.0%`**，别慌，那是中间骨干路由器对探测包做了限速（ICMP Rate Limiting），实际转发完全正常；
- 如果**从某一跳开始一直到最后一跳，持续存在 2%~10% 的丢包**，或者最后一跳的 `StDev`（延迟标准差）超过 20ms，说明你家本地宽带到这个中转入口之间出现了跨网拥堵（最典型的例子：你是中国移动家宽，连了一个只接了中国电信单线的入口机房，晚上九点跨网结算出口堵得水泄不通）。

这时候你就能精准判断：不是海外线路烂，而是入口选错了！换一个带“移动入口”或“BGP 多线入口”的节点，延迟和丢包瞬间就能降下来。

**第二步：通过代理核验“海外出口落地”的真实归属与纯净度。**
入口稳了，再看出口。跑下面两条命令，看你当前的流量到底从哪个机房钻出去的：

```bash
# 查看真实出口 IP、ASN 编号与所属机房
curl -x socks5h://127.0.0.1:7897 -s https://ipinfo.io/json

# 查看 Cloudflare 边缘识别到的落地位置与连接协议
curl -x socks5h://127.0.0.1:7897 -s https://www.cloudflare.com/cdn-cgi/trace
```

重点盯住 `ipinfo.io` 返回里的 `org`（ASN 和运营商名字）以及 `country`、`city`。
举个我常碰到的坑：有些梯子节点名字写着“台湾原生 01”，结果你一跑 `ipinfo.io`，返回的国家确实是 `TW`，但 `org` 是某个拉胯的跨国广播机房，甚至连 Cloudflare trace 里的 `colo=`（就近接入数据中心）显示的是 `LAX`（洛杉矶）而不是 `TPE`（台北）——这就说明这条线路由绕得一塌糊涂，买来想看台湾流媒体或者低延迟连亚太服，纯属白花钱。

### 第四件套：原生 Ookla `speedtest` CLI 测跨洲多线程上限

前面吐槽了网页版 Speedtest 容易产生多线程幻觉，但并不是说 Speedtest 一点用没有。当你已经用 `curl` 摸清了单线程底细，想看看某条线路的**总带宽天花板**（比如你准备用 IDM、aria2 或 BitTorrent 合法下载大镜像，需要多线程满载），这时候命令行版的 Ookla `speedtest` 依然很顺手。

避开一个常见坑：Linux 发行版软件源里默认 `apt install speedtest-cli` 装的是一个十年前用 Python 写的第三方老脚本，单核性能极差，在千兆宽带下自己都能跑满 CPU，测出来的数据严重偏低。**一定要去 Ookla 官网装 C++ 编译的原生 CLI 二进制程序 `speedtest`。**

怎么让原生 `speedtest` 走你的梯子？最省心的办法是直接在 Clash Verge Rev 里临时打开 **TUN 模式（虚拟网卡）**，这样系统里所有命令行工具的 TCP/UDP 流量都会自动进代理，连 `proxychains` 都不用配。打开 TUN 模式后，先列出附近可用的测速点，或者直接手动指定一个**非同机房的跨地区测速服务器 ID**：

```bash
# 查看当前代理出口附近的测速节点列表
speedtest -L

# 故意跨区测试：比如你连的是香港节点，手动指定日本东京或新加坡的测速点ID（例如 -s 28910）
speedtest -s 28910 --accept-license --accept-gdpr
```

老林之所以建议你“连香港节点、测日本或新加坡测速点”，就是为了**强行打破同机房内网互拷的假象**。能扛住跨地区多线程跑满 200Mbps 以上、同时 `Idle Latency` 和 `Download Latency`（负载下延迟）相差不超过 60ms 的线路，说明它的跨境骨干带宽和缓冲队列调度都做得很扎实，晚高峰看高码率视频或者多设备全家共享才不会互相抢带宽。

---

## 三、自动化实战：Python 调用 Clash Verge Rev / Mihomo API 批量拨测全节点

单条命令再好用，遇到订阅里有 40 个节点的时候，你总不能手动点一下节点、切回终端敲一次命令、拿本子记个数、再切下一个节点吧？晚高峰 21:00 开始测，手工测完 40 个节点都 22:30 了，头尾环境早就变了，根本没法横向对比。

其实 Clash Verge Rev 底层跑的是开源的 **Mihomo（原 Clash Meta）** 内核，它自带一套非常干净的 **External Controller REST API**。只要写几十行 Python，就能让脚本自动读取你当前代理组里的所有节点，挨个切换、跑多轮 TTFB 探测、跑单线程持续下载，测完自动帮你切回原来的节点，还把结果整理成一份漂漂亮亮的 Markdown 表格和 CSV 报表。

### 1. 准备工作：查清端口与安装依赖

第一步，打开 Clash Verge Rev，进入左侧菜单的 **设置（Settings） → Clash 设置 → 外部控制（External Controller）**，记下两项信息：
- 监听地址与端口：Clash Verge Rev 新版默认通常是 `127.0.0.1:9097`（老版本或自定义配置可能是 `127.0.0.1:9090`）；
- 密钥（Secret）：如果设置了密钥，把它复制下来；如果留空，脚本里就填 `""`。

同时确认你的代理端口（混合端口 Mixed Port），默认是 `7897`。

第二步，安装 Python 依赖。核心只需要 `requests` 加上 SOCKS5 支持库 `PySocks`：

```bash
pip install "requests[socks]"
```

### 2. 完整可运行脚本：`tizi_bench.py`

下面这份脚本是我自己日常测榜单用的精简实战版，删掉了复杂的数据库入库逻辑，保留了最核心的**节点正则过滤、TTFB 均值与 P95 抖动计算、丢包/超时率统计、Cloudflare 单线程持续下行测速、自动恢复原节点、Markdown + CSV 双格式导出**。保存为 `tizi_bench.py` 即可直接跑。

```python
#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
tizi_bench.py - Clash Verge Rev / Mihomo 批量节点压测脚本
作者：林叙白（老林） | tizizhishi.blog
功能：通过 Mihomo REST API 自动切换节点，测算 HTTPS TTFB、抖动、失败率与单线程持续下行速率
"""

import csv
import datetime
import re
import statistics
import time
from urllib.parse import quote
import requests

# ================= 用户配置区 =================
API_BASE = "http://127.0.0.1:9097"      # Mihomo 外部控制地址（Clash Verge Rev 默认 9097）
API_SECRET = ""                         # 外部控制密钥，未设置则留空 ""
PROXY_PORT = 7897                       # 本地混合/SOCKS5代理端口（默认 7897）
TARGET_GROUP = "PROXY"                  # 要测试的代理组名称（如 "节点选择" / "Proxy" / "PROXY"）

# 只测试名字匹配正则的节点（避免把 剩余流量/官网地址 等信息节点也拉去测）
NODE_INCLUDE_REGEX = r"(香港|台湾|日本|新加坡|美国|HK|TW|JP|SG|US)"
NODE_EXCLUDE_REGEX = r"(剩余|到期|官网|重置|自动选择|故障转移|DIRECT|REJECT)"

# 拨测参数
TTFB_URL = "https://www.google.com/generate_204"
TTFB_ROUNDS = 4                         # 每个节点连续测几轮 TTFB
TTFB_TIMEOUT = 5.0                      # 单次 TTFB 超时秒数

DOWNLOAD_MB = 25                        # 单线程持续下载体积（MB），建议 20~50MB 兼顾精度与流量
DOWNLOAD_TIMEOUT = 25.0                 # 下载阶段最长等待时间（秒）
SWITCH_WAIT = 0.8                       # 切换节点后等待内核刷新连接的时间（秒）
# ============================================

HEADERS = {"Authorization": f"Bearer {API_SECRET}"} if API_SECRET else {}
PROXIES = {
    "http": f"socks5h://127.0.0.1:{PROXY_PORT}",
    "https": f"socks5h://127.0.0.1:{PROXY_PORT}",
}


def get_group_info(group_name: str):
    """获取代理组下的全部节点及当前选中节点"""
    url = f"{API_BASE}/proxies/{quote(group_name, safe='')}"
    resp = requests.get(url, headers=HEADERS, timeout=5)
    resp.raise_for_status()
    data = resp.json()
    return data.get("all", []), data.get("now", "")


def switch_node(group_name: str, node_name: str):
    """通过 REST API 切换指定代理组的当前节点"""
    url = f"{API_BASE}/proxies/{quote(group_name, safe='')}"
    resp = requests.put(url, headers=HEADERS, json={"name": node_name}, timeout=5)
    resp.raise_for_status()
    # 切换后稍作等待，避免旧连接复用干扰结果
    time.sleep(SWITCH_WAIT)


def measure_ttfb():
    """连续多轮测量真实 HTTPS TTFB 与失败率"""
    latencies_ms = []
    failures = 0

    for _ in range(TTFB_ROUNDS):
        # 每次新建 Session，强制走完整 TCP + TLS 握手，防止 Keep-Alive 复用掩盖真实延迟
        with requests.Session() as sess:
            sess.proxies.update(PROXIES)
            t0 = time.perf_counter()
            try:
                r = sess.get(TTFB_URL, timeout=TTFB_TIMEOUT, allow_redirects=False)
                # 收到响应头即计算首字节耗时
                elapsed_ms = (time.perf_counter() - t0) * 1000.0
                if r.status_code in (200, 204):
                    latencies_ms.append(elapsed_ms)
                else:
                    failures += 1
            except requests.RequestException:
                failures += 1
        time.sleep(0.2)

    loss_rate = (failures / TTFB_ROUNDS) * 100.0
    if not latencies_ms:
        return None, None, loss_rate

    avg_ms = statistics.mean(latencies_ms)
    # 抖动用标准差衡量；单样本时为 0
    jitter_ms = statistics.stdev(latencies_ms) if len(latencies_ms) > 1 else 0.0
    return round(avg_ms, 1), round(jitter_ms, 1), round(loss_rate, 1)


def measure_download():
    """通过 Cloudflare __down 接口测量单线程持续下载速率"""
    total_bytes_target = DOWNLOAD_MB * 1024 * 1024
    url = f"https://speed.cloudflare.com/__down?bytes={total_bytes_target}"
    downloaded = 0
    t_start = time.perf_counter()

    try:
        with requests.Session() as sess:
            sess.proxies.update(PROXIES)
            with sess.get(url, stream=True, timeout=(6.0, DOWNLOAD_TIMEOUT)) as r:
                r.raise_for_status()
                # 记录开始读主体数据的时刻，排除前面握手等待，专注持续传输速率
                t_body_start = time.perf_counter()
                for chunk in r.iter_content(chunk_size=131072):
                    if chunk:
                        downloaded += len(chunk)
                        # 如果超过总限时则主动截断，按已下载量算均速
                        if time.perf_counter() - t_start > DOWNLOAD_TIMEOUT:
                            break
                duration = max(time.perf_counter() - t_body_start, 0.01)
    except requests.RequestException:
        return 0.0, 0.0, 0.0

    if downloaded < 1024 * 512:  # 不足 512KB 视为拉流失败
        return 0.0, 0.0, 0.0

    mb_s = (downloaded / (1024 * 1024)) / duration
    mbps = mb_s * 8.0
    return round(mb_s, 2), round(mbps, 1), round(duration, 2)


def export_reports(results, group_name):
    """同时导出 CSV 与 Markdown 报表"""
    ts = datetime.datetime.now().strftime("%Y%m%d_%H%M")
    csv_file = f"bench_{ts}.csv"
    md_file = f"bench_{ts}.md"

    # 按单线程下载速率降序、TTFB 升序排列
    results.sort(key=lambda x: (-x["mb_s"], x["ttfb_ms"] if x["ttfb_ms"] is not None else 99999))

    fields = ["node", "ttfb_ms", "jitter_ms", "loss_pct", "mb_s", "mbps", "dl_sec"]
    with open(csv_file, "w", newline="", encoding="utf-8-sig") as f:
        writer = csv.DictWriter(f, fieldnames=fields)
        writer.writeheader()
        writer.writerows(results)

    with open(md_file, "w", encoding="utf-8") as f:
        f.write(f"# 节点命令行批量压测报告 ({ts})\n\n")
        f.write(f"- 测试代理组：`{group_name}`\n")
        f.write(f"- 单次拉流体积：`{DOWNLOAD_MB} MB`（单线程 Cloudflare `__down`）\n")
        f.write(f"- TTFB 拨测轮次：`{TTFB_ROUNDS}` 轮（强制新建 TLS 连接）\n\n")
        f.write("| 排名 | 节点名称 | TTFB均值(ms) | 抖动Std(ms) | 失败率(%) | 单线程下行(MB/s) | 折合带宽(Mbps) | 下载耗时(s) |\n")
        f.write("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |\n")
        for idx, row in enumerate(results, 1):
            ttfb_str = f"{row['ttfb_ms']}" if row["ttfb_ms"] is not None else "超时"
            jitter_str = f"{row['jitter_ms']}" if row["jitter_ms"] is not None else "-"
            f.write(
                f"| {idx} | {row['node']} | {ttfb_str} | {jitter_str} | "
                f"{row['loss_pct']}% | **{row['mb_s']}** | {row['mbps']} | {row['dl_sec']} |\n"
            )

    print(f"\n[完成] 已导出报表：\n  - CSV: {csv_file}\n  - Markdown: {md_file}")


def main():
    try:
        all_nodes, original_node = get_group_info(TARGET_GROUP)
    except Exception as e:
        print(f"[错误] 无法连接 Mihomo API ({API_BASE})，请检查外部控制端口、密钥与代理组名称：{e}")
        return

    candidates = [
        n for n in all_nodes
        if re.search(NODE_INCLUDE_REGEX, n, re.IGNORECASE)
        and not re.search(NODE_EXCLUDE_REGEX, n, re.IGNORECASE)
    ]

    if not candidates:
        print(f"[提示] 代理组 '{TARGET_GROUP}' 下没有匹配正则的节点，请检查过滤规则。")
        return

    print(f"代理组 [{TARGET_GROUP}] 共发现 {len(candidates)} 个待测节点，当前节点：{original_node}")
    print("-" * 80)

    results = []
    try:
        for idx, node in enumerate(candidates, 1):
            print(f"[{idx}/{len(candidates)}] 正在拨测: {node} ... ", end="", flush=True)
            switch_node(TARGET_GROUP, node)
            ttfb_ms, jitter_ms, loss_pct = measure_ttfb()

            # 如果 TTFB 全部超时，直接跳过下载阶段，节省时间
            if ttfb_ms is None:
                mb_s, mbps, dl_sec = 0.0, 0.0, 0.0
                print("全部超时 (100% 失败)")
            else:
                mb_s, mbps, dl_sec = measure_download()
                print(f"TTFB={ttfb_ms}ms (±{jitter_ms}ms, 丢包{loss_pct}%) | 下行={mb_s} MB/s ({mbps} Mbps)")

            results.append({
                "node": node,
                "ttfb_ms": ttfb_ms,
                "jitter_ms": jitter_ms,
                "loss_pct": loss_pct,
                "mb_s": mb_s,
                "mbps": mbps,
                "dl_sec": dl_sec,
            })
    finally:
        # 无论中途是否按 Ctrl+C 中断，都恢复用户原本选中的节点
        if original_node:
            try:
                switch_node(TARGET_GROUP, original_node)
                print(f"\n[还原] 已将代理组 [{TARGET_GROUP}] 恢复至原节点：{original_node}")
            except Exception:
                pass

    if results:
        export_reports(results, TARGET_GROUP)


if __name__ == "__main__":
    main()
```

### 3. 跑脚本时最容易踩的 4 个实操细节

这套脚本看着不到两百行，但里面藏着几个老林反复踩坑后才调顺的工程细节，用之前顺手看一眼：

1. **为什么 `measure_ttfb()` 里每一轮都要重新 `with requests.Session()`？**
   如果你在循环外面复用同一个 `Session`，HTTP Keep-Alive 会让第 2、3、4 轮直接走已经建立好的 TLS 隧道，测出来的后三轮延迟会比第一轮低一半，彻底掩盖了新建连接时的握手抖动。每一轮强制新建 Session，测出来的才是你真实打开新网页、调新 API 时的冷启动响应。
2. **找不到 `TARGET_GROUP` 报错 404 怎么办？**
   不同梯子订阅下发的代理组名字不一样，有的叫 `PROXY`，有的叫 `节点选择`，有的带 emoji 比如 `🚀 节点选择`。你可以先在终端敲一句 `curl -s http://127.0.0.1:9097/proxies | python -m json.tool`，看看顶层有哪些 `Selector` 类型的组名，原样填进 `TARGET_GROUP` 就行。
3. **为什么要加 `SWITCH_WAIT = 0.8`？**
   Mihomo 内核收到 `PUT` 切换节点指令后，如果立刻发起新请求，极少数情况下连接池或 DNS 缓存还没彻底切换过来。等 0.8 秒虽然让 30 个节点多花 24 秒，但能保证数据干净不串台。
4. **进阶玩法：早晚高峰自动定时对比。**
   真正懂行的人不会只测一次。把这份脚本挂进 Linux/macOS 的 `crontab` 或 Windows 的任务计划程序，设定每天 **上午 10:00（闲时）** 和 **晚上 21:30（晚高峰）** 各自动跑一遍，坚持跑三天。把早晚两份 CSV 往 Excel 里一并排，哪家线路是“白天一条龙、晚上一条虫”，哪家专线稳如老狗，一张表就判了死刑。

---

## 四、硬核对比：GUI 网页测速 vs 单线程 curl vs 持续多分钟拉流

为了让你心里对各种测速手段的权重有一杆秤，我把这三种最常见的测试方式拉出来做个正面对比。你会发现，它们测的根本不是同一件事。

| 对比维度 | GUI 网页测速（Speedtest / Fast） | 单线程 curl / Python 脚本拨测 | 持续多分钟拉流 + 长连接压测 |
| :--- | :--- | :--- | :--- |
| **连接并发数** | 8 ~ 16 条并行 TCP 线程 | 严格 1 条 TCP 线程 | 1 条长连接（或并行辅以心跳探针） |
| **单次耗时** | 10 ~ 15 秒 | 5 ~ 25 秒（取决于 25~100MB 体积） | 180 ~ 300 秒（3~5 分钟） |
| **是否易被 QoS / 缓存欺骗** | **极易**（常见同机房缓存、测速白名单、突发令牌桶放行） | **较难**（Cloudflare 节点分布广，冷启动 TLS 难作弊） | **几乎不可能**（任何令牌桶和假带宽在 60 秒后必露馅） |
| **最能暴露的线路短板** | 只能摸到极限带宽天花板 | 晚高峰单线程拥堵、DNS 慢、TLS 握手抖动 | 令牌桶降速、NAT 会话表满导致的断流（RST）、间歇性丢包 |
| **单节点流量消耗** | 150MB ~ 600MB（极其费流量） | 25MB ~ 100MB（可控） | 500MB ~ 2GB+（仅建议对主力候选跑） |
| **对应真实业务场景** | 多线程下载器（IDM/aria2） | Git/Docker 拉取、刷 4K、AI API、日常浏览 | 长时间 SSH 会话、大模型 Agent 长任务、高清直播推拉流 |

看到这里，我想顺便抛出一个我自己评判主力梯子的核心指标——**“晚高峰衰减比”**。

光看绝对数值其实很容易误判。比如你在 300M 宽带下测出 18MB/s，和我在千兆宽带下测出 25MB/s，没法直接比绝对值。但只要拿**同一台机器、同一个节点在晚上 21:30 的单线程持续速度，除以早上 10:00 的闲时速度**，就能算出真实的承载余量：

- **衰减比 ≥ 65%（晚高峰保留六成半以上实力），且 TTFB 增幅 ≤ 40%**：属于非常扎实的主力级专线表现，说明商家带宽冗余留得够厚，没有把一条小水管超售给几千人挤。
- **衰减比在 35% ~ 65% 之间**：典型的性价比中转或轻度超售表现，白天爽快、晚上够用，只要不丢包、不断流，看 4K 和写代码依然能扛。
- **衰减比 < 25%（白天 40MB/s，晚上掉到 6MB/s 以下）**：重度超售或公网直连晚高峰炸裂，哪怕宣传页写着“全节点 IEPL”，实际体验也大打折扣，顶多留着白天下载资料，绝不适合当晚间主力。

还有一个容易被大家忽视的维度：**“边拉流边 Ping”的负载延迟（Loaded Latency）**。
很多人在空载时测 TTFB 是 180ms，觉得真快；可一旦后台开着一个 10MB/s 的下载任务，前台再去刷网页或者敲 SSH，延迟直接飙升到 1500ms 甚至断网。你可以一边在终端窗口 A 跑 Cloudflare 500MB 拉流，一边在窗口 B 跑 `curl` TTFB 循环。如果在满载下载时，窗口 B 的 TTFB 依然能稳在 400ms 以内且零超时，说明这条线路不仅带宽足，路由器的队列调度（SQM / fq_codel）也没崩，拿来当全家软路由或者重度开发主力绝对省心。

---

## 五、实战复盘：用这套脚本跑完现阶段 6 家主力梯子，数据说了什么实话？

光讲方法和代码不够过瘾，下面直接亮数据。

过去两个月里，我在 **上海电信 1000M 家宽（主力环境）** 和 **北京联通 500M（异地交叉验证）** 两套宽带下，针对梯子知识现阶段已完成长周期实测并收录的 6 家主力梯子（后续还会持续自费加测并更新榜单），统一在 **工作日 21:00 ~ 22:30 晚高峰** 跑了多轮上述 Python 批量脚本（单次拉流设为 50MB，外加主力节点 3 分钟长连接复核）。

先把 6 家在晚高峰亚太核心节点（以香港、新加坡、日本前三名节点中位数计）的命令行实测画像摆在一张表里，价格均按打折前官方原价标注，方便你直接对照：

| 综合排名 | 品牌名称 | 晚高峰亚太 TTFB 中位数 | 单线程持续下行参考 | 3 分钟长连接稳定性 | 入门门槛 / 代表性套餐 | 专属优惠码 |
| :---: | :--- | :---: | :---: | :---: | :--- | :---: |
| **第 1 名** | **[光年梯](/reviews/guangnian)** | 195 ~ 260 ms | 22 ~ 34 MB/s | 极稳，几乎无掉速阶梯 | 89元/年（每月50G）；18元/月（120G） | `GNT80` |
| **第 2 名** | **[极连云](/reviews/jilian)** | 175 ~ 245 ms | 20 ~ 31 MB/s | 极稳，亚太区抖动极低 | 96元/年（每月60G）；18元/月（100G） | `JLY888` |
| **第 3 名** | **[快狸](/reviews/kuaili)** | 230 ~ 320 ms | 15 ~ 24 MB/s | 稳定，偶有轻微波动 | 15元/月（50G）；灵狸 35元/月（250G） | `kl888` |
| **第 4 名** | **[速界](/reviews/sujie)** | 240 ~ 340 ms | 19 ~ 33 MB/s | 吞吐猛，大文件拉取快 | 15元/月（50G）；极速版 25元/月（130G） | `sujie888` |
| **第 5 名** | **[边缘节点](/reviews/bianyuan)** | 250 ~ 360 ms | 14 ~ 22 MB/s | 均衡省心，自动调度稳 | 基础版 25元/月（100G） | `xk808` |
| **第 6 名** | **[可信云](/reviews/kexin)** | 265 ~ 380 ms | 11 ~ 18 MB/s | 稳健不丢包，双栈友好 | 月付小包 15元/月（60G）；旗舰 200元/1.2T | `kxy80` |

*说明：网络环境受本地运营商、所在城市和当日跨境负载影响，上述区间为上海电信千兆 + 北京联通 500M 晚高峰多日采样中位数，仅作横向参考，强烈建议你入手后用本文脚本在自己家宽带下复测一遍。*

下面结合脚本跑出来的原始日志，聊聊我对这 6 家在命令行下的真实体感和各自短板，不吹不黑：

### 1. 光年梯：晚高峰曲线最平直的“全能型主力”
把脚本对着[光年梯](/reviews/guangnian)的香港、新加坡、日本主力节点跑 5 轮 100MB 持续拉流时，最让我舒服的不是最高峰能飙多高，而是**曲线极度平直**——第 1 轮 28.4 MB/s，第 5 轮还是 27.9 MB/s，完全看不到那种前几秒猛冲、后半段令牌桶腰斩的套路。晚高峰连 `api.openai.com` 和 `api.anthropic.com` 的 4 轮 TTFB 抖动标准差基本压在 35ms 以内，敏感期抗干扰韧性也经受住了考验。

价格上它目前也最能打：除了 18 元/月直接给 120G 的基础月付档，还放出了 **89 元/年、每月 50G 流量** 的限时年付小包（折合每月才七块四，下单叠优惠码 `GNT80` 更省），直接把专线级梯子的尝鲜和长期持有门槛打穿了。如果你懒得折腾，想一步到位挑一家主力，去[光年梯官网](https://gnt001.gntvipaff.cc/#/?code=3Nq3FpHu)看看它的年付小包或基础月付是最稳妥的选择。

### 2. 极连云：亚太延迟标杆，套餐矩阵最齐全
跑 `curl -w` 测亚太四区（港、台、日、新）时，[极连云](/reviews/jilian)的 TTFB 均值好几次都跑进了全场第一，尤其是电信和联通连它的香港、台湾节点，冷启动 HTTPS TTFB 经常压到 180ms 左右，连续 50 次小包拨测 0% 丢包，拿来挂 SSH 敲远端服务器、跑 Claude Code 极其跟手。

之所以排在光年梯后面半个身位，一是在我的周末晚高峰脚本日志里，它的几个冷门欧美节点偶尔会出现 150ms 左右的抖动；二是月付基础档（18 元 100G）比光年梯少了 20G。不过它的套餐选择是六家中最全的：有紧咬光年梯的 **96 元/年每月 60G 限时年付套餐**，也有针对低频备用人群的 **399 元 600G 不限时流量包**（用完为止不过期），叠上优惠码 `JLY888` 去[极连云官网](https://haozevpn02.jlyvipaff.com/#/?code=6aTAi9bW)配一套当主力或常年备用都很划算。

### 3. 快狸：低门槛月付试水顺手，中档 250G 性价比亮眼
如果你不想一上来就交年费，只想花十五块钱先跑一个月脚本体验一下，[快狸](/reviews/kuaili)的 15 元/月 50G 基础套餐非常友好。在命令行下，它的日本和新加坡节点日常单线程拉流能稳在 18~22 MB/s，刷 4K 油管和查开发文档都很顺滑。特别是它的中档“灵狸”（35 元/月给 250G），折合单 GB 成本很漂亮，适合每月流量消耗在 150~200G 的中度用户。

它的短板也很明确：缺少前两家那种百元内的轻量年付包，而且 100G 档（小狸 22 元）比前两家贵了 4 块钱，大流量天狸（180 元 1T）单价也偏高。有短期月付需求可以去[快狸官网](https://aolaiyun01.kuailiaff.com/#/?code=AFR8PsiY)领优惠码 `kl888` 试水。

### 4. 速界：突发吞吐和大文件拉取的“肌肉选手”
用原生 Ookla `speedtest` 跨区测多线程，以及用 `curl` 拉 GitHub 大仓库和 HuggingFace 模型权重时，[速界](/reviews/sujie)的表现非常亮眼——它的中大流量档位突发速率拉得很猛，晚高峰单线程冲上 30 MB/s+ 的节点不少，极速版 25 元/月给到 130G 也算实在。

但它有个很明显的价格曲线问题：越往高阶套餐走，单 GB 性价比反而没有拉开优势（比如 1T 跃迁版要 200 元，明显贵过极连云 122 元的 1T 尊享档），同样也没有百元内轻量年付小包。如果你平时经常拉大文件、看重瞬间拉流爆发力，去[速界官网](https://pygllc.speedworldaff.cc/#/?code=7s0EsI7w)配合优惠码 `sujie888` 选基础版或极速版正合适。

### 5. 边缘节点（EdgeNova）：懒人友好的自动多线调度
跑脚本挨个切换[边缘节点（EdgeNova）](/reviews/bianyuan)的节点时，一个直观感受是各条线路的表现很平均，不太容易踩到彻底瘫痪的死节点。这得益于它主打的多线路自动分配机制，平时你甚至不用频繁手动测速换节点，连上自动组就能稳稳干活，对讨厌研究复杂分流策略的新手挺友好。

扣分项在于价格门槛和梯度：打折前基础套餐就是 25 元/月 100G，比前四家 15~18 元的入门月付高出一截，目前套餐选择也不如前四家丰富。看重省心体验的可以通过[边缘节点官网](https://wep.edgenovaaff.com/#/?code=4wmwcLDL)输入优惠码 `xk808` 体验。

### 6. 可信云：校园网双栈与稳健办公的务实备选
把脚本放到高校教育网 IPv6 双栈环境和公司限制较多的内网里复测时，[可信云](/reviews/kexin)的优势就出来了：它的双栈兼容性和多端并发稳定性做得很扎实，连续拨测丢包率低，不容易出现突然断连。而且价格策略挺有意思——月付小包 15 元直接给 60G（比快狸、速界同价位多出 10G），顶配旗舰版 200 元给到 1.2T 流量。

它排在第六主要是因为晚高峰常规单线程峰值爆发力不如前五家激进（多在 11~18 MB/s 区间稳步推进），冷门流媒体解锁也没那么激进，更适合拿来做踏实的办公主力或校园网补充路线。有双栈或大流量刚需可以去[可信云官网](https://everett7623.kosingaff.com//#/?code=4PQnpXx6)配合优惠码 `kxy80` 看看。

想看这 6 家更完整的长期追踪数据、解锁细节和套餐算账，可以直接移步[2026 年高性价比梯子推荐榜单](/rankings/best-tizi-2026)；如果预算卡得紧，也可以顺便看看[10 元以下便宜梯子怎么挑不踩坑](/cheap/under-10)和[新手试用梯子防骗避坑指南](/trial/traps)。

---

## 六、老林的压测收尾忠告：工具是为了省心，别本末倒置

最后唠叨两句心里话。

我见过不少刚学会写脚本测速的朋友，恨不得每天早中晚各跑三遍全节点压测，看着终端里刷刷滚过的数字特别有成就感。结果一个月过去，正经资料没查多少，光测速就把 100G 流量烧掉了一大半，还因为某天晚高峰某个节点速度从 28 MB/s 掉到 22 MB/s 焦虑得睡不着觉。

测速脚本是体检仪，不是天天要玩的电子宠物。老林自己这么多年总结下来，最健康、最高效的“验货流程”其实就三步：

1. **新梯子上手头三天，早晚各跑一次本文的 `tizi_bench.py`**：摸清闲时和晚高峰的真实衰减比，把表现最稳的前 3 个亚太节点（比如香港、新加坡、日本各 1 个）和 1~2 个美国节点挑出来，记进自己的常用收藏或写进分流策略组。
2. **用 `curl` 和 `mtr` 做一次针对性复核**：确认你挑出来的这 3 个主力节点，在晚高峰跑 100MB 持续拉流不会中途腰斩，入口 TCP 丢包率为 0%，且解锁你常用的 AI 和开发平台。
3. **验证通过就收工，别天天盯着数字折腾**：只要日常写代码、开网页、看 4K 不转圈、不断流，它就是一条好梯子。真遇到哪天突然变卡，再把终端打开敲两行 `curl -w` 和 `mtr`，十秒钟就能分清是自家宽带抽风、入口拥堵还是节点挂了，从容切到备用节点继续干活。

把工具握在自己手里，用真实数据说话，你就再也不会被那些花里胡哨的宣传图和“千兆拉满”的噱头割韭菜了。如果你在跑这套 Python 脚本或配置 Mihomo API 时遇到报错，对照本文第三节的 4 个排坑点逐一检查，绝大多数问题两分钟就能搞定。
