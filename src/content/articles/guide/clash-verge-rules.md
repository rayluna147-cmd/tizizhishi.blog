---
title: "Clash Verge Rev 智能分流规则与负载均衡精细化配置深度指南"
shortTitle: "Clash Verge Rev 分流教程"
description: "手把手教你把 Clash Verge Rev（Mihomo 内核）调校到极致：Fake-IP 与 DNS 防泄漏配置、四大策略组避坑、六层规则优先级、开箱即用的覆写脚本与双梯子 proxy-providers 主备容灾合并方案，帮你直接省下 40%-60% 流量。"
keywords:
  - "Clash Verge Rev教程"
  - "Clash分流规则"
  - "Mihomo配置"
  - "梯子负载均衡"
  - "DNS防泄漏"
  - "ChatGPT分流规则"
  - "fallback容灾"
  - "Fake-IP配置"
  - "proxy-providers双梯子合并"
section: "guide"
order: 2
pubDate: 2026-04-08
updatedDate: 2026-04-12
author: "林叙白（老林）"
schemaType: "HowTo"
badge: "客户端进阶实操"
faq:
  - q: "Clash Verge Rev 平时开系统代理就够了吗，什么情况下必须开 TUN 模式？"
    a: "如果你平时只在 Chrome、Edge 这类遵循系统代理设置的浏览器里查资料、看视频，只开系统代理就够用，资源占用也最轻。但只要你用到了终端命令行（git、curl、pip、npm）、Docker 拉镜像、桌面端 AI 工具（Cursor、Claude Desktop）、Steam 或外服游戏，或者发现微信、Telegram 桌面版部分流量不走代理，就必须开启 TUN 模式（推荐 stack 设为 mixed），这样系统底层所有网卡流量都会被 Mihomo 内核统一接管和分流。"
  - q: "配置了精细分流后，真能省下 40% 到 60% 的梯子流量吗？"
    a: "完全不是夸张，我自己实测过好几次。很多人图省事开全局模式，或者套用某些服务商给的粗糙规则，结果 B 站视频缓存、微信朋友圈小视频、百度网盘后台同步、苹果 iCloud 照片备份、Windows 系统更新和 Steam 国内 CDN 下载全都偷偷走了代理通道。把 geosite:cn、国内大厂 CDN 和本地下载进程显式直连后，同样一个月的上网习惯，像光年梯 89元/年（每月 50G）或极连云 96元/年（每月 60G）这种轻量年付包，月底往往还能剩下一小半流量。"
  - q: "ChatGPT 和 Claude 为什么老是跳验证甚至被封号，用 load-balance 负载均衡行不行？"
    a: "千万别给 ChatGPT、Claude 或海外网银开 round-robin（轮询）负载均衡！轮询会把你连续发出的请求随机分到日本、新加坡、美国等不同节点，平台风控一秒就能识别出异常 IP 漂移，轻则不停弹人机验证，重则直接封号。AI 工具和金融类业务必须单独建一个 select 手动选择组，或者用 fallback 故障转移组锁定在一个干净的非香港节点（比如日本、新加坡或美国原生节点），保证长期会话出口 IP 稳定。"
  - q: "用了 Fake-IP 模式之后，家里 NAS、公司内网或者网银插件打不开怎么办？"
    a: "这是 Fake-IP 最常见的副作用，因为这些设备或软件需要拿到真实的局域网 IP 或特定域名解析结果，不认 198.18.0.1/16 这段虚拟地址。解决办法非常简单：在配置文件的 dns.fake-ip-filter 列表里把局域网后缀（如 +.lan、+.local）、公司内网域名、NTP 对时服务器、微信和 QQ 语音相关域名以及国内网银域名加进去，让它们绕过 Fake-IP 直接返回真实 IP，同时把规则最顶层设为私有地址直连即可。"
  - q: "每次在 Clash Verge Rev 里更新梯子订阅，我自己改好的分流规则就被覆盖清零了，怎么解决？"
    a: "千万不要直接去编辑订阅本身生成的原始配置文件，因为每次点更新订阅都会重新拉取远端文件把本地修改冲掉。正确做法是使用 Clash Verge Rev 左侧的“覆写（Overrides）”功能，新建一个全局扩展脚本（JavaScript）或全局扩展配置（Merge YAML），把你的 DNS、Sniffer、策略组和规则集写进覆写里。这样不管订阅怎么更新、节点怎么增减，你的精细分流规则都会在加载时自动注入并生效。"
---

前两天有个做前端开发的朋友找我吐槽，说自己刚续费了一个月付 120G 的梯子，平时也就是白天查查技术文档、写代码问问 Claude、晚上偶尔在油管看两集科技评测，结果才过了十八天，后台就弹短信提醒流量用超了 85%。他一开始还怀疑商家偷偷虚标倍率、扣了他的流量，气冲冲地准备换一家。

我让他把 Clash Verge Rev 的“连接”面板截图发我看了三秒钟，直接就笑了。好家伙，他开着全局模式忘了切回来，后台挂着的 Steam 正在默默更新一个 42G 的游戏补丁，苹果 iCloud 也在同步相册，再加上浏览器里开着 B 站 4K 直播当背景音，全一股脑从日本节点绕了一圈又回到了国内。42G 游戏补丁要是走直连，家里千兆宽带十分钟就下完了，一分钱代理流量不花；绕着日本专线跑一趟，不仅速度慢了一半，还白白烧掉人家大半个月的套餐额度。

说句实在话，玩了这么多年网络工具，我越来越觉得：**一套调校顺手的分流规则，比你花双倍价钱去追什么“顶级神仙节点”重要得多。**

咱们先算一笔最实在的账。目前我在[梯子知识](/rankings/best-tizi-2026)完成长周期实测并收录的这几家主力服务商里，最受轻中度用户欢迎的两款入门神包，一个是排第一的[光年梯](/reviews/guangnian)推出的限时年付小包——打折前 89 元/年，每月 50G 流量（折合每个月才七块四，下单填优惠码 `GNT80` 还能再省一截）；另一个是排第二的[极连云](/reviews/jilian)的限时年付套餐——96 元/年，每月 60G 流量（月均八块钱，叠加优惠码 `JLY888` 同样划算）。

很多新手看到“每月 50G/60G”心里打鼓，觉得肯定不够用，咬牙去买三四十块一个月的 200G 套餐。但你仔细拆解一下自己每天的真实网络消耗就会明白：普通人纯海外有效流量（文字网页、GitHub 代码拉取、ChatGPT/Claude 对话、Telegram 聊天、每天一两个小时的 1080P YouTube）一个月满打满算也就 25G 到 40G。之所以很多人 100G 都不够用，十有八九是 40% 到 60% 的国内流量被糊里糊涂地送进了代理隧道。

更要命的还不是浪费流量，而是**乱分流带来的连锁灾难**：

- 招行、工行、支付宝、淘宝一检测到你挂着海外出口 IP，动不动弹窗要人脸验证，甚至直接报错闪退；
- 微信 PC 端发个稍微大点的文件就转圈圈，语音通话断断续续；
- ChatGPT 和 Claude 对出口 IP 的纯净度和稳定性极其敏感，节点一乱跳、DNS 一泄漏，上午刚聊得火热，下午账号就给你来个封禁邮件；
- 晚高峰主用线路偶尔波动一下，手忙脚乱切节点切半天，会议都掉线了。

这篇长文我不打算照搬官方文档念经，也不搞那些花里胡哨但根本跑不起来的配置片段。老林我会结合自己过去两年在 Windows 11、macOS 以及 Linux 桌面端日用 **Clash Verge Rev（Mihomo 内核）** 的真实踩坑记录，从底层流量走向、Fake-IP 与 DNS 防泄漏、四大策略组的真实脾气、六层规则优先级，一直讲到可直接复制粘贴的 **JavaScript 覆写脚本**、**双梯子 `proxy-providers` 主备容灾合并方案**，以及最后用 `curl` 和 `mtr` 验收排错的全套手法。耐心花二十分钟跟着配完这一套，接下来一整年你基本不用再为客户端操心。

---

## 一、先摸清底牌：Clash Verge Rev 和 Mihomo 内核到底怎么跑流量的？

在动手改配置之前，咱们得先把客户端里的数据包是怎么走通的理顺。懂了这条链路，以后遇到“某个网站打不开”或者“怎么又走代理了”，你扫一眼日志就能定位问题，不用再去网上到处求人发规则。

### 1. 为什么桌面端现在首推 Clash Verge Rev？

老玩家都知道，原版 Clash 内核早在前几年就删库归档了，市面上流传的各种魔改客户端良莠不齐。如今社区最活跃、更新最勤快、桌面端体验最稳的接班人，就是 **Clash Verge Rev**。它底层默认驱动的是 **Mihomo 内核**（也就是大家以前熟悉的 Clash.Meta）。

比起老旧内核，Mihomo 带来的几个核心升级对咱们普通用户是实打实的利好：

1. **协议全覆盖**：除了传统的 Shadowsocks、VMess、Trojan，它原生支持 VLESS + Reality、Hysteria2、TUIC v5 等新一代抗封锁与弱网加速协议。像现在很多新锐梯子开始大规模部署的 Hysteria2 节点，老内核压根连不上，Mihomo 装上就能跑。
2. **域名嗅探（Sniffer）**：哪怕某些流氓软件或者移动端 App 绕过系统 DNS、直接拿 IP 地址去发起连接，Mihomo 也能从 TLS 握手的 SNI 字段或 HTTP Host 头里把真实域名“抠”出来，再拿去匹配分流规则。
3. **二进制规则集（MRS 格式）**：以前加载几万条域名规则的 YAML 文件，Clash 刚启动就能吃掉你两三百兆内存，切个配置卡半天。Mihomo 支持 `.mrs` 二进制编译格式，同样几万条规则，内存占用直接砍掉三分之二，匹配速度还快了一大截。

### 2. 一个网络请求的完整生命周期

当你在浏览器地址栏敲下 `https://claude.ai` 或者打开桌面的微信时，数据包在 Clash Verge Rev 里其实是按下面这 5 步走的：

```text
[应用程序发起请求]
        │
        ▼
(1) 流量入口接管：系统代理 (HTTP/SOCKS5 端口 7897) 或 TUN 虚拟网卡
        │
        ▼
(2) DNS 解析与嗅探：Fake-IP 分配虚拟地址 / Sniffer 提取 TLS SNI 真实域名
        │
        ▼
(3) 规则引擎自上而下匹配：按 rules 列表从第 1 条逐行比对，首次命中即停止
        │
        ├── 命中 DIRECT ──► 走本地真实 DNS 与宽带直连发出（不消耗梯子流量）
        ├── 命中 REJECT ──► 直接丢弃（用于屏蔽广告或追踪器）
        └── 命中策略组 ───► 进入 select / url-test / fallback / load-balance 选出具体节点
                                  │
                                  ▼
(4) 代理隧道加密封装 ──► 发往梯子中转入口 ──► 专线/跨境传输 ──► 落地服务器解包访问目标网站
```

把这张图印在脑子里，你就能立刻想通两个新手最容易犯迷糊的问题：
第一，**为什么明明写了规则，却没生效？** 十有八九是你的规则排在了某条更宽泛的规则（比如 `GEOIP,CN` 或 `MATCH`）后面，或者你的软件压根没进第 (1) 步的流量入口。
第二，**为什么连上梯子后国内网站也变慢了？** 往往不是国内网站走了代理，而是第 (2) 步的 DNS 解析配岔了，导致本该返回国内 CDN 节点 IP 的域名，被海外 DNS 解析到了新加坡或美国的机房，虽然走的是 `DIRECT` 直连，但你的宽带却得跨洋去连海外服务器，延迟直接从 15ms 飙到 200ms。

### 3. 系统代理 vs TUN 模式：别再盲目二选一

Clash Verge Rev 主界面上有两个最显眼的开关：**系统代理（System Proxy）**和 **虚拟网卡模式（TUN Mode）**。不少朋友装好软件习惯把两个都打开，或者死活只开系统代理，结果遇到一堆怪毛病。

老林给你一句最干脆的选型原则：

- **只用浏览器上网、轻度查资料**：开“系统代理”就足够了。它只修改操作系统的 HTTP/SOCKS 代理环境变量（Clash Verge Rev 默认混合端口是 `7897`），不接管底层网卡，对国内网游、局域网共享、企业 VPN 的干扰最小，笔记本续航也稍微省一点电。
- **写代码、用终端、玩 AI 桌面客户端、或者多软件全场景**：**必须开 TUN 模式**（Windows 记得点击界面上的小盾牌安装并启用服务模式 Service Mode，否则 TUN 开关点不动）。因为 Windows 下的 PowerShell、CMD、Git Bash、Docker、WSL2，以及很多基于 Electron 或原生框架写的桌面软件（比如 Cursor、Claude Desktop、Notion、Telegram 语音、Steam 客户端），默认压根不理会系统代理设置。开了 TUN 模式后，Mihomo 会在系统里虚拟出一张网卡接管全机三层/四层流量，不管什么软件都逃不出你的分流规则。

顺手提醒一个小细节：在 Clash Verge Rev 的 TUN 设置里，网络栈（`stack`）推荐选 **`mixed`**（TCP 走 system 栈保速度，UDP 走 gvisor 栈保兼容），同时勾上 **`strict-route`**（严格路由，防部分网卡流量泄漏）和 **`auto-detect-interface`**（自动识别物理出口网卡）。如果你平时只开 TUN 模式，完全可以把“系统代理”关掉，免得某些软件既读系统代理又进 TUN 网卡，白白多绕一层回环。

---

## 二、Fake-IP 还是 Redir-Host？DNS 防泄漏的底层逻辑与实战配置

如果说分流规则是交通指示牌，那 DNS 就是导航地图。地图要是画歪了，指示牌立得再漂亮，车照样开进沟里。很多朋友买了主打纯净 IP 的专线梯子，打开 ChatGPT 依然被拒之门外，去网上一测，好家伙，出口 IP 明明是日本东京，DNS 解析记录里却赫然挂着“中国电信 广东省广州市”。这就是典型的 **DNS 泄漏（DNS Leak）**。

### 1. 彻底搞懂 Fake-IP 与 Redir-Host 的区别

在 Mihomo 的 `dns` 配置项里，最核心的参数叫 `enhanced-mode`，它有两个选项：`fake-ip` 和 `redir-host`。

先说 **`redir-host`**（旧时代很多教程喜欢用它）。它的工作方式很老实：你访问 `youtube.com`，本地 Mihomo 先发一个真实的 DNS 查询出去，拿到 YouTube 的真实 IP 地址，再拿域名和 IP 去匹配分流规则，最后发给梯子节点。
听起来很直观对吧？但它有两个硬伤：第一，每次访问新网站都要在本地等一轮真实的 DNS 往返，网页首包响应慢一拍；第二，如果本地分流 DNS 没配严实，把海外域名的查询发给了国内运营商 DNS，不仅会吃到运营商的 DNS 污染（给你返回一个假 IP 甚至反诈页面），还会把你的访问意图明明白白暴露给本地 DNS，造成 DNS 泄漏。

再说 **`fake-ip`**（Mihomo 官方和老林目前的主力推荐）。它的思路非常聪明：
当你访问 `youtube.com` 时，Mihomo 压根不在本地去查真实 IP，而是**在 1 毫秒内瞬间吐给你一个保留网段的假 IP**（默认是 `198.18.0.1/16` 里的某个地址，比如 `198.18.0.42`），同时在内存里记一张小纸条：`198.18.0.42 = youtube.com`。紧接着浏览器拿着这个假 IP 发起连接，Mihomo 拦下来一查小纸条，哦，原来你要去 `youtube.com`！于是直接把域名塞进代理隧道，交给远端的日本或美国节点去在当地完成 DNS 解析。

你看，Fake-IP 一下子干掉了三个老大难问题：
1. **秒级响应**：本地零等待，打开陌生海外网站的体感速度明显轻快；
2. **天然防污染、防泄漏**：海外域名的真实解析动作发生在海外落地机上，国内宽带全程摸不到；
3. **精准匹配 GeoIP**：因为不需要在本地提前解析 IP，减少了大量无意义的 DNS 请求。

那 Fake-IP 就完美无缺吗？当然不是，老林我也踩过它的坑。有些“认死理”的程序不吃假 IP 这一套：
- **局域网设备**：比如你家的群晖 NAS（`nas.local`）、路由器后台（`miwifi.com`）、公司内网域名，它们需要本地路由器返回真实的 `192.168.x.x`，给了假 IP 直接失联；
- **NTP 网络对时服务**：系统同步时间如果拿到假 IP 会报错；
- **部分国内 App 与游戏联机**：像微信/QQ 的实时语音服务器、腾讯系游戏、任天堂 Switch、PSN 联机测试、部分国内网银安全控件，一旦检测到 DNS 返回的是 `198.18.x.x`，会直接判定网络异常拒绝连接。

所以，**用 Fake-IP 的精髓不在于开关本身，而在于配好一份扎实干净的 `fake-ip-filter` 白名单**——把上面这些“认死理”的域名统统放行，让它们拿真实 IP，其余绝大多数日常网页和应用享受 Fake-IP 的丝滑。

### 2. DNS 分治与防泄漏的四大防线

为了做到“国内域名全走国内 DoH 秒拿就近 CDN、海外域名绝不经手国内 DNS、梯子自身节点域名绝不陷入死循环”，我们在 Mihomo 里必须把 DNS 拆成四块来配：

1. **`default-nameserver`（引导 DNS）**：必须填**纯 IP 地址**（比如 `223.5.5.5`、`119.29.29.29`）。它的唯一使命，是用来解析下面 `nameserver` 里那些加密 DNS 域名（比如 `dns.alidns.com`、`cloudflare-dns.com`）的。很多人手滑在这里也填了域名，结果内核启动直接卡死。
2. **`proxy-server-nameserver`（节点域名专用 DNS）**：专门用来解析你梯子订阅里那些中转服务器域名的（比如 `hk01.xxx.com`）。必须用国内快速稳定的加密 DNS（如阿里 DoH、腾讯 DoH），确保你连梯子入口时拿到的是离你所在省份最近的 BGP 入口 IP，不绕远路。
3. **`nameserver` + `nameserver-policy`（核心分治）**：开启 `respect-rules: true` 之后，我们用 `nameserver-policy` 做精准切分：
   - 凡是 `geosite:cn,private`（国内域名和内网），强制走阿里 DoH（`https://223.5.5.5/dns-query`）和腾讯 DoH（`https://doh.pub/dns-query`），保证淘宝、B 站、网易云、百度网盘永远解析到本省运营商 CDN，满速直连；
   - 凡是 `geosite:geolocation-!cn`（非中国大陆域名），强制走 Cloudflare DoH 或 Google DoH，并且**显式指定通过代理组转发查询**（Mihomo 支持在 DNS URL 后面加 `#代理组名`），彻底掐断国内 DNS 泄漏的可能。
4. **`sniffer`（流量嗅探兜底）**：开启 `force-dns-mapping: true` 和 `parse-pure-ip: true`，专门对付那些不走 DNS 直接连 IP 的软件（比如 Telegram、部分手机模拟器、特定下载器），强制从流量包里还原出真实域名重新送进规则引擎。

下面这段 YAML 是老林目前在自己主力机上跑了大半年、反复打磨过的 **Mihomo DNS + Sniffer 黄金配置**，你可以直接抄进后文的覆写脚本里：

```yaml
dns:
  enable: true
  cache-algorithm: arc
  prefer-h3: false
  use-hosts: true
  use-system-hosts: true
  respect-rules: true
  listen: 0.0.0.0:1053
  ipv6: false # 校园网或确认有稳定 IPv6 环境的再改 true，普通宽带建议 false 防超时
  enhanced-mode: fake-ip
  fake-ip-range: 198.18.0.1/16
  fake-ip-filter-mode: blacklist
  fake-ip-filter:
    - "rule-set:private_domain,cn_domain"
    - "+.lan"
    - "+.local"
    - "+.arpa"
    - "time.*.com"
    - "ntp.*.com"
    - "+.market.xiaomi.com"
    - "localhost.ptlogin2.qq.com"
    - "localhost.sec.qq.com"
    - "+.qq.com"
    - "+.tencent.com"
    - "+.msftconnecttest.com"
    - "+.msftncsi.com"
    - "xbox.*.*.microsoft.com"
    - "+.xboxlive.com"
    - "+.battlenet.com.cn"
    - "+.wotgame.cn"
    - "+.wggames.cn"
    - "+.wowsgame.cn"
    - "+.wargaming.net"
    - "proxy.golang.org"
    - "stun.*.*"
    - "stun.*.*.*"
    - "+.stun.*.*"
    - "+.stun.*.*.*"
    - "lens.l.google.com"
    - "+.nintendo.net"
    - "+.playstation.net"
  default-nameserver:
    - 223.5.5.5
    - 119.29.29.29
  proxy-server-nameserver:
    - https://223.5.5.5/dns-query
    - https://doh.pub/dns-query
  direct-nameserver:
    - https://223.5.5.5/dns-query
    - https://doh.pub/dns-query
  nameserver:
    - https://cloudflare-dns.com/dns-query#🚀 节点选择
    - https://dns.google/dns-query#🚀 节点选择
  nameserver-policy:
    "geosite:cn,private":
      - https://223.5.5.5/dns-query
      - https://doh.pub/dns-query

sniffer:
  enable: true
  force-dns-mapping: true
  parse-pure-ip: true
  override-destination: true
  sniff:
    HTTP:
      ports: [80, 8080-8880]
      override-destination: true
    TLS:
      ports: [443, 8443]
    QUIC:
      ports: [443, 8443]
  skip-domain:
    - "Mijia Cloud"
    - "+.push.apple.com"
    - "+.wechat.com"
    - "+.qpic.cn"
    - "+.qq.com"
```

留意上面 `fake-ip-filter` 第一行的 `"rule-set:private_domain,cn_domain"`：这是 Mihomo 非常爽的一个进阶特性——**直接让所有国内域名和私有域名跳过 Fake-IP，拿真实国内 IP 直连！** 这样一来，哪怕你以后装了什么冷门国内网银、税务客户端或者地方政务软件，根本不用一条条手动去加白名单，天然就兼容得妥妥帖帖；而所有海外域名依然走 Fake-IP，既快又防泄漏，两头的好处全占了。

---

## 三、四大策略组实战拆解：什么时候用 select、url-test、fallback、load-balance？

打开很多梯子服务商自带的默认配置，你会发现里面往往就粗暴地塞了两个组：一个“节点选择”，一个“自动选择”。看起来清爽，用起来其实处处别扭：看油管需要高速低延迟，聊 ChatGPT 需要死守固定 IP，晚高峰怕单条线路抽风需要自动替补，拉大文件又希望跑满带宽——这四种需求完全是互相打架的，怎么可能靠一个策略组全包圆？

Mihomo 内置了四种最核心的策略组类型，老林把它们的脾气和适用场景给你掰扯清楚，以后搭架构心里就有谱了。

| 策略组类型 | 核心切换逻辑 | 出口 IP 稳定性 | 适用场景 | 绝对避坑提醒 |
| :--- | :--- | :--- | :--- | :--- |
| **`select`**（手动选择） | 完全听你的，点哪个节点就死磕哪个节点 | ★★★★★（极高） | ChatGPT/Claude/Gemini、海外网银、PayPal、跨境电商店铺后台、流媒体指定地区看片 | 节点万一挂了不会自动切，需要自己点一下 |
| **`url-test`**（自动测速择优） | 定时向 `url` 发探针，自动切到延迟最低的节点 | ★★☆☆☆（一般，会漂移） | 日常刷网页、Google 搜索、看 YouTube、查文档 | 必须设 `tolerance`（建议 50-80ms）和合理 `interval`（300s），否则晚高峰抖动会疯狂断流 |
| **`fallback`**（故障转移容灾） | 严格按列表顺序排班，第 1 个活着绝不切第 2 个，挂了才顶上 | ★★★★☆（很高） | **主备梯子无感容灾**、需要兼顾“IP 稳定”和“断网自动恢复”的办公与 AI 场景 | 节点排序极其关键，一定要把你最稳、最常用的主力节点放最上面 |
| **`load-balance`**（负载均衡） | 把并发连接分摊给组内多个节点同时跑 | 视策略而定（轮询为 ★，哈希为 ★★★） | 多线程拉取 GitHub 大仓库、下载 HuggingFace 模型、全家多设备软路由并发 | **严禁把 `round-robin` 用在 AI、网银、社交账号！** 必须优先用 `consistent-hashing` |

下面针对最容易踩坑的三个细节，多唠叨几句真心话：

### 1. `url-test` 的 `tolerance`（容差）千万别偷懒留空

很多教程写 `url-test` 只写个 `interval: 300`，把 `tolerance` 忘了。默认容差极小，晚高峰八点半到十点半，香港 01 节点延迟 48ms、香港 02 节点延迟 45ms，差了区区 3 毫秒，Mihomo 就屁颠屁颠给你切过去了；过五分钟 01 变成 44ms、02 变成 49ms，它又切回来。结果就是你网页刷着刷着突然白屏、SSH 终端动不动 `Broken pipe` 断连。

老林的实测经验是：**`interval` 设 300 秒（5 分钟测一次够了），`tolerance` 设 50 到 80 毫秒**。也就是说，只有当新节点比当前节点快了足足 50ms 以上时才值得切换，小幅抖动稳如泰山，体感顺滑度立刻上一个台阶。

### 2. `fallback` 是被严重低估的“黄金策略”

我认识不少每天靠梯子吃饭的远程办公和跨境从业者，他们用得最顺手的其实不是 `url-test`，而是 **`fallback`**。

举个真实例子：你平时主力用[光年梯](/reviews/guangnian)的日本 01 节点聊 Claude 和开 Zoom 会议，延迟 65ms 很稳，但你心里总担心万一哪天半夜这条线维护断了怎么办？这时候建一个 `fallback` 组，把光年梯的日本 01、日本 02、新加坡 01 按顺序排在前面，再把备用梯子（比如[快狸](/reviews/kuaili)或[极连云](/reviews/jilian)的日本节点）排在后面。

平时 99% 的时间里，你的所有请求都死死锁在第一顺位的日本 01 上，出口 IP 纹丝不动，Claude 根本不会触发风控；万一哪天第一条线突然抽风超时，Mihomo 探测失败后立刻无缝切到第二顺位，你视频会议甚至只是卡顿了两秒就自动续上了，等第一条线恢复，再稳稳切回来。这种“平时像 `select` 一样稳，断网时像自动档一样省心”的体验，谁用谁香。

### 3. `load-balance` 负载均衡的血泪警告：`consistent-hashing` vs `round-robin`

经常有朋友问：“老林，我买了带 30 个节点的梯子，开个负载均衡把带宽叠起来岂不是起飞？”

这里有个大坑必须提前泼一盆冷水。Mihomo 的 `load-balance` 有两种分配算法：
- **`round-robin`（轮询）**：第 1 个连接走节点 A，第 2 个连接走节点 B，第 3 个走节点 C。
- **`consistent-hashing`（一致性哈希）**：根据目标网站的顶级域名（eTLD+1）算出一个哈希值，比如 `github.com` 算出来永远走节点 A，`huggingface.co` 算出来永远走节点 B，只要节点不挂，同一个网站的多次请求都固定从同一个出口出去。

**血泪教训：绝对不要把 `round-robin` 用在任何需要登录账号的网站上！** 我前两年帮一个做跨境独立站的朋友排错，他 Shopfiy 后台每隔十分钟就强制退出登录，Cloudflare 五秒盾无限转圈，查了半天才发现他听信某短视频教程，把全局主组改成了 `round-robin`。人家网站后台看你一秒钟内先后从香港、新加坡、东京、洛杉矶发来四个带同一个 Cookie 的请求，不把你当黑客劫持会话封了才怪！

即便是用 **`consistent-hashing`**，老林也只建议你单独建一个 `💻 开发下载` 策略组，专门给 GitHub、Docker、HuggingFace、Google Drive 这类重下载、多并发的域名用（或者像[速界](/reviews/sujie)这种主打中大流量突发带宽的梯子，用一致性哈希把下载和普通浏览分摊到不同高带宽节点上）；至于 AI 工具（ChatGPT/Claude）、银行支付、社媒账号，**坚决与负载均衡物理隔离**。

---

## 四、规则优先级排序的铁律：从上到下，谁该排第一，谁该垫底？

写分流规则最怕的不是漏写某一条，而是**顺序写反**。Mihomo 执行 `rules` 列表时是铁打的 **First Match Wins（首次命中即生效，后面全忽略）**。哪怕你把规则写得天花乱坠，只要不小心把 `GEOIP,CN,DIRECT` 放在了自定义代理规则前面，或者把 `DOMAIN-SUFFIX,google.com` 放错了位置，整套分流就会瞬间乱套。

我自己折腾了三年、在公司开发机和家里主力机上验证过无数遍，总结出一套**六层金字塔规则排序铁律**。以后不管你怎么加减自己的自定义域名，只要严守这六个梯队的先后顺序，绝对不会出乱子：

### 第一层：局域网、私有地址与本地高流量进程（强制 `DIRECT`）

最顶端永远留给“绝对不能碰代理”的流量。除了 `rule-set:private_domain` 和 `private_ip`，强烈建议把电脑上常见的国内下载器、网盘和 BT 客户端按**进程名（`PROCESS-NAME`）**直接焊死在第一层：

- 迅雷（`Thunder.exe`）、百度网盘（`baidunetdisk.exe`）、阿里云盘（`aDrive.exe`）、夸克网盘、qBittorrent、BitComet；
- 微信/企微文件传输、Steam 下载服务（虽然也可以用域名规则，但加上常见国内下载进程双保险更踏实）。

为什么放第一层？因为一旦你的 qBittorrent 连上了几个海外节点的 Peer，如果没有进程级直连兜底，它会命中底部的 `MATCH` 全部走梯子！我见过最惨的读者，睡觉前挂了个 4K 蓝光电影种子忘了关代理，一觉醒来，刚买的 100G 套餐直接归零，还触发了梯子商家的 P2P 审计警告。把下载软件钉死在第一层，直接永绝后患。

### 第二层：AI 工具与风控极度敏感的刚需业务（独立锁定组 `🤖 AI 专属`）

紧接着放 OpenAI（ChatGPT / Sora）、Anthropic（Claude）、Google Gemini、GitHub Copilot、Cursor、Perplexity。

为什么要把它们单独拎出来排在第二层，而不是扔进普通海外代理？
核心原因就一个：**香港节点全军覆没！** 目前 OpenAI、Claude、Gemini 对香港 IP 基本处于全面封锁状态。很多人平时日常上网喜欢用低延迟的香港节点（30~45ms），如果不把 AI 业务单拆出来，你一打开 ChatGPT 就吃一个大大的 `Access Denied`，每天来回切节点能把人逼疯。单独建一个 `🤖 AI 专属` 组，只筛选**日本、新加坡、台湾、美国**的纯净节点（默认走 `select` 或 `fallback`），日常网页照样享受香港 35ms 秒开，切到浏览器另一个标签页问 Claude 自动走日本/美国原生节点，互不打扰，爽到飞起。

### 第三层：海外流媒体与国际社交（`📺 流媒体` / `✈️ 电报消息`）

把 YouTube、Netflix、Disney+、Spotify、TikTok、Telegram、X（Twitter）放在第三层。
这里有个省钱小窍门：流媒体是实打实的流量大户，如果你手里有两家梯子，或者主力梯子里有低倍率节点（比如 0.5x 甚至 0.2x 倍率的流媒体专线），可以把 `📺 流媒体` 单独指过去；日常查资料和写代码依然走 1x 倍率的优质 IEPL 专线，把流量精打细算到每一兆。
另外提醒一句：Telegram 桌面端很多图片和语音连接是直接走 IP 段的，规则里必须带上 `rule-set:telegram_ip` 并且加上 **`no-resolve`** 参数，不然聊天窗口刷图会慢得像上个世纪的拨号上网。

### 第四层：开发者生态与学术工具（`💻 开发下载`）

GitHub、Docker Hub、NPM、PyPI、Homebrew、Google Scholar、Cloudflare、Vercel、HuggingFace。
程序员和科研党每天跟这些域名打交道最多。把它们单独归到第四层的好处在于：你可以给这一组绑上 `consistent-hashing` 负载均衡，或者专门指向突发下载带宽最猛的节点（比如像[速界](/reviews/sujie)或者[极连云](/reviews/jilian)的日/新大带宽节点），拉一个几个 G 的 Docker 镜像或大模型权重时，既能跑满宽带，又不会把你的 AI 节点或日常网页节点拖卡。

### 第五层：国内域名、国内大厂 CDN 与苹果/微软中国区直连（省流 40%~60% 的核心功臣！）

这一层直接决定你一个月能不能把 50G/60G 年付小包用得游刃有余。必须完整纳入：
- `RULE-SET,cn_domain,DIRECT`（涵盖国内绝大部分主流网站、银行、政务、电商、视频站）；
- `RULE-SET,apple_cn_domain,DIRECT`（苹果中国区 App Store、iCloud 云上贵州同步，不开直连的话你手机拍完照一同步，十几个 G 流量瞬间蒸发）；
- `RULE-SET,steam_cn_domain,DIRECT`（Steam 商店和社区走代理，但实际下载游戏数据的国内 CDN 服务器走直连，既能顺畅逛商店、看评测，下几十 G 游戏又不花一分钱梯子流量！）；
- `RULE-SET,microsoft_cn_domain,DIRECT`（Windows 系统更新、OneDrive 世纪互联等）。

### 第六层：海外通用域名 + 国内 GeoIP 兜底 + 最终 `MATCH`

最后三步收尾：
1. `RULE-SET,geolocation_not_cn,🚀 节点选择`：明确的海外非中国域名，直接送进主代理组，不再多余查 IP；
2. `RULE-SET,cn_ip,DIRECT,no-resolve`（或 `GEOIP,CN,DIRECT`）：防止有些国内冷门小站没被域名库收录，查完 IP 确认在中国大陆境内，依然稳稳放行直连；
3. `MATCH,🐟 漏网之鱼`：前面五层半全都没命中的冷门流量，统一归入漏网之鱼组（默认指向 `🚀 节点选择`，遇到特殊情况也能一键切换成 `DIRECT` 排查）。

> **为什么推荐用 MetaCubeX 的 `.mrs` 规则集，而不是老式 YAML/List？**
> 以前大家习惯用 ACL4SSR 的 `.list` 文本规则，几万行文本每次启动都要逐行解析正则，不仅启动慢，内存动辄吃掉 200MB 以上。现在 Mihomo 原生支持 `format: mrs`（Meta Rule-Set 二进制格式），直接从 GitHub（或配合国内镜像站加速）拉取 MetaCubeX 官方每日自动构建的 `.mrs` 文件，几万条域名加载只要几十毫秒，内存占用不到 30MB，而且支持按 `interval: 86400` 每天后台静默热更新，省心程度拉满。

---

## 五、开箱即用：Clash Verge Rev 覆写脚本与双梯子主备合并完整实战

光讲原理不给能直接跑的代码，都是耍流氓。下面老林直接甩出两套压箱底的实战方案，一套针对**单梯子精细化覆写**（90% 读者的主力配置），另一套针对**双梯子主备容灾合并**（适合对稳定性有强迫症、想把“主力年付包 + 备用月付/不限时包”玩出花来的进阶玩家）。

### 方案 A：单梯子全局扩展脚本（JavaScript Override，永不被订阅更新覆盖）

还记得开头咱们说的吗？**千万别直接改原始订阅文件！** 正确操作步骤只有四步：

1. 打开 Clash Verge Rev，先正常导入你的主力梯子订阅（比如[光年梯](/reviews/guangnian)或[极连云](/reviews/jilian)的 Clash 订阅链接）；
2. 点击左侧菜单栏的 **“订阅（Profiles）”**，在右侧顶部找到 **“全局扩展脚本（Global Extend Script）”**（旧一点的版本在左侧“覆写”菜单里新建一个 `Script` 类型的覆写文件并右键启用）；
3. 右键编辑该脚本，把下面这段完整的 JavaScript 代码全选替换进去并保存；
4. 回到“订阅”页面点击一下你的订阅使其重新加载，再去“代理（Proxies）”页面看一眼——所有按地区分好的自动测速组、AI 专属组、流媒体组、开发下载一致性哈希组，以及防泄漏 DNS 和六层规则全都会自动生成完毕！以后不管你什么时候点“更新订阅”，这套神装都会自动无损套上去。

```javascript
// Clash Verge Rev 全局扩展脚本 (Mihomo 内核专用)
// 作者：林叙白（老林）| 梯子知识 (tizizhishi.blog)
// 功能：防 DNS 泄漏 + Fake-IP 国内直连优化 + 六层精准分流 + AI/流媒体/开发组自动分类

function main(config) {
  if (!config.proxies || config.proxies.length === 0) {
    return config;
  }

  // 1. 按地区正则自动筛选节点名称（兼容主流梯子常见命名）
  const allNames = config.proxies.map((p) => p.name);
  const filterBy = (regex) => {
    const matched = allNames.filter((name) => regex.test(name));
    return matched.length > 0 ? matched : ["DIRECT"];
  };

  const hkNodes = filterBy(/港|HK|Hong\s?Kong|🇭🇰/i);
  const twNodes = filterBy(/台|TW|Taiwan|🇹🇼/i);
  const jpNodes = filterBy(/日|JP|Japan|东京|大阪|🇯🇵/i);
  const sgNodes = filterBy(/新|坡|SG|Singapore|狮城|🇸🇬/i);
  const usNodes = filterBy(/美|US|United\s?States|洛杉矶|硅谷|圣何塞|🇺🇸/i);
  // AI 专属节点：严格剔除香港、俄罗斯、伊朗等受限地区，优先保留日/新/美/台
  const aiNodes = allNames.filter(
    (name) =>
      /日|JP|新|SG|美|US|台|TW|韩|KR|英|UK|德|DE/i.test(name) &&
      !/港|HK|Hong|俄|RU|剩余|到期|官网|流量|倍率/i.test(name)
  );
  const safeAiNodes = aiNodes.length > 0 ? aiNodes : allNames;

  // 2. 注入防泄漏 DNS 配置
  config.dns = {
    enable: true,
    "cache-algorithm": "arc",
    "prefer-h3": false,
    "use-hosts": true,
    "use-system-hosts": true,
    "respect-rules": true,
    listen: "0.0.0.0:1053",
    ipv6: false,
    "enhanced-mode": "fake-ip",
    "fake-ip-range": "198.18.0.1/16",
    "fake-ip-filter-mode": "blacklist",
    "fake-ip-filter": [
      "rule-set:private_domain,cn_domain",
      "+.lan",
      "+.local",
      "+.arpa",
      "time.*.com",
      "ntp.*.com",
      "+.qq.com",
      "+.tencent.com",
      "+.msftconnecttest.com",
      "+.msftncsi.com",
      "+.xboxlive.com",
      "+.nintendo.net",
      "+.playstation.net",
      "stun.*.*",
      "+.stun.*.*"
    ],
    "default-nameserver": ["223.5.5.5", "119.29.29.29"],
    "proxy-server-nameserver": [
      "https://223.5.5.5/dns-query",
      "https://doh.pub/dns-query"
    ],
    "direct-nameserver": [
      "https://223.5.5.5/dns-query",
      "https://doh.pub/dns-query"
    ],
    nameserver: [
      "https://cloudflare-dns.com/dns-query#🚀 节点选择",
      "https://dns.google/dns-query#🚀 节点选择"
    ],
    "nameserver-policy": {
      "geosite:cn,private": [
        "https://223.5.5.5/dns-query",
        "https://doh.pub/dns-query"
      ]
    }
  };

  // 3. 开启域名嗅探，防止纯 IP 连接逃逸规则
  config.sniffer = {
    enable: true,
    "force-dns-mapping": true,
    "parse-pure-ip": true,
    "override-destination": true,
    sniff: {
      HTTP: { ports: [80, "8080-8880"], "override-destination": true },
      TLS: { ports: [443, 8443] },
      QUIC: { ports: [443, 8443] }
    },
    "skip-domain": ["Mijia Cloud", "+.push.apple.com", "+.wechat.com", "+.qq.com"]
  };

  // 4. 构建精细化策略组（select / url-test / fallback / consistent-hashing 各司其职）
  const testUrl = "https://www.gstatic.com/generate_204";
  config["proxy-groups"] = [
    {
      name: "🚀 节点选择",
      type: "select",
      proxies: [
        "🛡️ 容灾主力",
        "🇭🇰 香港自动",
        "🇯🇵 日本自动",
        "🇸🇬 狮城自动",
        "🇹🇼 台湾自动",
        "🇺🇸 美国自动",
        "DIRECT"
      ]
    },
    {
      name: "🛡️ 容灾主力",
      type: "fallback",
      url: testUrl,
      interval: 180,
      proxies: ["🇭🇰 香港自动", "🇯🇵 日本自动", "🇸🇬 狮城自动", "🇺🇸 美国自动"]
    },
    {
      name: "🤖 AI 专属",
      type: "select",
      // AI 严禁轮询！默认优先手动锁定或走容灾组，确保出口 IP 长期稳定
      proxies: ["🤖 AI 容灾", "🇯🇵 日本自动", "🇸🇬 狮城自动", "🇺🇸 美国自动", ...safeAiNodes]
    },
    {
      name: "🤖 AI 容灾",
      type: "fallback",
      url: "https://api.openai.com",
      interval: 300,
      proxies: safeAiNodes
    },
    {
      name: "📺 流媒体",
      type: "select",
      proxies: ["🇭🇰 香港自动", "🇹🇼 台湾自动", "🇯🇵 日本自动", "🇸🇬 狮城自动", "🇺🇸 美国自动", "🚀 节点选择"]
    },
    {
      name: "✈️ 电报消息",
      type: "select",
      proxies: ["🇸🇬 狮城自动", "🇭🇰 香港自动", "🇯🇵 日本自动", "🚀 节点选择"]
    },
    {
      name: "💻 开发下载",
      type: "load-balance",
      // 仅对开发下载启用一致性哈希负载均衡，同一域名绑定固定出口，防止克隆中断
      strategy: "consistent-hashing",
      url: testUrl,
      interval: 300,
      proxies: [...jpNodes, ...sgNodes, ...usNodes].filter((n) => n !== "DIRECT")
    },
    {
      name: "🇭🇰 香港自动",
      type: "url-test",
      url: testUrl,
      interval: 300,
      tolerance: 60,
      proxies: hkNodes
    },
    {
      name: "🇯🇵 日本自动",
      type: "url-test",
      url: testUrl,
      interval: 300,
      tolerance: 60,
      proxies: jpNodes
    },
    {
      name: "🇸🇬 狮城自动",
      type: "url-test",
      url: testUrl,
      interval: 300,
      tolerance: 60,
      proxies: sgNodes
    },
    {
      name: "🇹🇼 台湾自动",
      type: "url-test",
      url: testUrl,
      interval: 300,
      tolerance: 60,
      proxies: twNodes
    },
    {
      name: "🇺🇸 美国自动",
      type: "url-test",
      url: testUrl,
      interval: 300,
      tolerance: 80,
      proxies: usNodes
    },
    {
      name: "🐟 漏网之鱼",
      type: "select",
      proxies: ["🚀 节点选择", "DIRECT"]
    }
  ];

  // 兜底：防止某些梯子不含日/新/美节点导致开发下载组为空
  const devGroup = config["proxy-groups"].find((g) => g.name === "💻 开发下载");
  if (devGroup && devGroup.proxies.length === 0) {
    devGroup.proxies = allNames;
  }

  // 5. 引入 MetaCubeX 官方高性能 MRS 二进制规则集
  const mrsDomain = (url) => ({
    type: "http",
    behavior: "domain",
    format: "mrs",
    interval: 86400,
    url
  });
  const mrsIp = (url) => ({
    type: "http",
    behavior: "ipcidr",
    format: "mrs",
    interval: 86400,
    url
  });

  const base = "https://testingcf.jsdelivr.net/gh/MetaCubeX/meta-rules-dat@meta/geo";
  config["rule-providers"] = {
    private_domain: mrsDomain(`${base}/geosite/private.mrs`),
    private_ip: mrsIp(`${base}/geoip/private.mrs`),
    openai_domain: mrsDomain(`${base}/geosite/openai.mrs`),
    anthropic_domain: mrsDomain(`${base}/geosite/anthropic.mrs`),
    gemini_domain: mrsDomain(`${base}/geosite/google-gemini.mrs`),
    youtube_domain: mrsDomain(`${base}/geosite/youtube.mrs`),
    netflix_domain: mrsDomain(`${base}/geosite/netflix.mrs`),
    disney_domain: mrsDomain(`${base}/geosite/disney.mrs`),
    telegram_domain: mrsDomain(`${base}/geosite/telegram.mrs`),
    telegram_ip: mrsIp(`${base}/geoip/telegram.mrs`),
    github_domain: mrsDomain(`${base}/geosite/github.mrs`),
    docker_domain: mrsDomain(`${base}/geosite/docker.mrs`),
    apple_cn_domain: mrsDomain(`${base}/geosite/apple-cn.mrs`),
    steam_cn_domain: mrsDomain(`${base}/geosite/steam@cn.mrs`),
    microsoft_cn_domain: mrsDomain(`${base}/geosite/microsoft@cn.mrs`),
    cn_domain: mrsDomain(`${base}/geosite/cn.mrs`),
    cn_ip: mrsIp(`${base}/geoip/cn.mrs`),
    geolocation_not_cn: mrsDomain(`${base}/geosite/geolocation-!cn.mrs`)
  };

  // 6. 六层金字塔分流规则（严格按优先级从上到下排列）
  config.rules = [
    // 第一层：本地私有地址 & 国内大流量下载进程强制直连
    "PROCESS-NAME,Thunder.exe,DIRECT",
    "PROCESS-NAME,baidunetdisk.exe,DIRECT",
    "PROCESS-NAME,aDrive.exe,DIRECT",
    "PROCESS-NAME,qbittorrent.exe,DIRECT",
    "PROCESS-NAME,BitComet.exe,DIRECT",
    "RULE-SET,private_domain,DIRECT",
    "RULE-SET,private_ip,DIRECT,no-resolve",

    // 第二层：AI 工具专属锁定组（彻底隔离香港节点，防封号）
    "DOMAIN-SUFFIX,cursor.sh,🤖 AI 专属",
    "DOMAIN-SUFFIX,cursor.com,🤖 AI 专属",
    "DOMAIN-SUFFIX,perplexity.ai,🤖 AI 专属",
    "RULE-SET,openai_domain,🤖 AI 专属",
    "RULE-SET,anthropic_domain,🤖 AI 专属",
    "RULE-SET,gemini_domain,🤖 AI 专属",

    // 第三层：流媒体与国际即时通讯
    "RULE-SET,youtube_domain,📺 流媒体",
    "RULE-SET,netflix_domain,📺 流媒体",
    "RULE-SET,disney_domain,📺 流媒体",
    "RULE-SET,telegram_domain,✈️ 电报消息",
    "RULE-SET,telegram_ip,✈️ 电报消息,no-resolve",

    // 第四层：开发者生态与跨境拉取（走一致性哈希负载均衡）
    "DOMAIN-SUFFIX,huggingface.co,💻 开发下载",
    "RULE-SET,github_domain,💻 开发下载",
    "RULE-SET,docker_domain,💻 开发下载",

    // 第五层：国内域名、苹果/Steam/微软国内 CDN 精准直连（省下 40%-60% 流量核心！）
    "RULE-SET,apple_cn_domain,DIRECT",
    "RULE-SET,steam_cn_domain,DIRECT",
    "RULE-SET,microsoft_cn_domain,DIRECT",
    "RULE-SET,cn_domain,DIRECT",

    // 第六层：海外通用域名、国内 GeoIP 兜底与最终 MATCH
    "RULE-SET,geolocation_not_cn,🚀 节点选择",
    "RULE-SET,cn_ip,DIRECT,no-resolve",
    "MATCH,🐟 漏网之鱼"
  ];

  return config;
}
```

这套脚本里有几个特别贴心的小细节，我挑两个说一下：
一是规则集下载链接我用了 `testingcf.jsdelivr.net` 加速节点，哪怕你刚装好客户端还没连上梯子，也能顺利把 `.mrs` 文件拉下来，不会陷入“没规则上不去网、上不去网下不了规则”的死循环；
二是在筛选 `🤖 AI 专属` 节点时，我顺手把包含“剩余流量”“到期时间”“官网”这类商家信息假节点也过滤掉了，免得 `fallback` 组测速时报错。

### 方案 B：双梯子主备容灾合并（`proxy-providers` 实战配置）

如果你是重度依赖网络工作的程序员、外贸人或者内容创作者，老林一直建议采用 **“一主一备”** 的组合策略，把鸡蛋放进两个篮子里——这在敏感时期或者某家服务商临时割接线路时，能救你于水火。

怎么搭配最划算？我自己在用的两套高性价比组合供你参考：
- **省钱实用型**：主力选[光年梯](/reviews/guangnian)的限时年付小包（89元/年、50G/月，优惠码 `GNT80`）或[极连云](/reviews/jilian)的限时年付套餐（96元/年、60G/月，优惠码 `JLY888`）；备用选[极连云](/reviews/jilian)的 399元 600G 不限时流量包（放着两三年不过期，平时不耗流量），或者遇到敏感期临时花 15 块钱开一个月[快狸](/reviews/kuaili)（15元/50G，优惠码 `kl888`）或[可信云](/reviews/kexin)（15元/60G，优惠码 `kxy80`，双栈校园网兼容极佳）顶上。
- **开发重载型**：主力日常稳扎稳打跑[光年梯](/reviews/guangnian)或[极连云](/reviews/jilian)，专门拉一条[速界](/reviews/sujie)（15元/50G 起，极速版 25元/130G，优惠码 `sujie888`）负责 GitHub 大仓库和 HuggingFace 突发下载。

很多朋友买了两家梯子之后，每天还要在 Clash Verge Rev 的“订阅”列表里手动来回切换，麻烦得要死。其实用 Mihomo 原生的 **`proxy-providers`（代理集合）**，可以把两家甚至三家梯子无缝融合成一份本地配置，并且用 `fallback` 实现**主力挂了 3 秒内自动切备用，主力好了自动切回来**！

操作方法也很简单：在 Clash Verge Rev 的“订阅”界面点右上角“新建” -> 类型选 **`Local`（本地配置）**，保存后右键编辑文件，把下面这份完整的模板贴进去，只把两处 `url:` 换成你自己的真实订阅链接即可：

```yaml
mixed-port: 7897
allow-lan: false
mode: rule
log-level: info
unified-delay: true
tcp-concurrent: true
find-process-mode: strict

# 1. 双梯子代理集合：自动打前缀、定时静默更新、内置健康检查
proxy-providers:
  primary_tizi:
    type: http
    url: "这里替换为你的主力梯子订阅链接（例如光年梯或极连云）"
    path: ./providers/primary_tizi.yaml
    interval: 43200 # 每 12 小时自动更新一次节点列表
    override:
      additional-prefix: "[主力] "
    health-check:
      enable: true
      url: https://www.gstatic.com/generate_204
      interval: 300

  backup_tizi:
    type: http
    url: "这里替换为你的备用梯子订阅链接（例如快狸、速界或可信云）"
    path: ./providers/backup_tizi.yaml
    interval: 43200
    override:
      additional-prefix: "[备用] "
    health-check:
      enable: true
      url: https://www.gstatic.com/generate_204
      interval: 300

# 2. 策略组编排：主力优先 + 备用自动兜底 + 业务分流
proxy-groups:
  - name: "🚀 节点选择"
    type: select
    proxies:
      - "🛡️ 双梯子主备容灾"
      - "⚡ 主力自动择优"
      - "🆘 备用自动择优"
      - "DIRECT"

  # 核心亮点：只要主力节点组存活，绝不消耗备用梯子流量；主力一旦断联自动切备用
  - name: "🛡️ 双梯子主备容灾"
    type: fallback
    url: https://www.gstatic.com/generate_204
    interval: 120
    proxies:
      - "⚡ 主力自动择优"
      - "🆘 备用自动择优"

  - name: "⚡ 主力自动择优"
    type: url-test
    use:
      - primary_tizi
    filter: "(?i)港|HK|日|JP|新|SG|台|TW"
    exclude-filter: "(?i)剩余|到期|官网|流量|重置"
    url: https://www.gstatic.com/generate_204
    interval: 300
    tolerance: 60

  - name: "🆘 备用自动择优"
    type: url-test
    use:
      - backup_tizi
    filter: "(?i)港|HK|日|JP|新|SG|台|TW"
    exclude-filter: "(?i)剩余|到期|官网|流量|重置"
    url: https://www.gstatic.com/generate_204
    interval: 300
    tolerance: 60

  # AI 专属：从主备两家筛选非香港纯净节点，走 fallback 锁定
  - name: "🤖 AI 专属"
    type: fallback
    use:
      - primary_tizi
      - backup_tizi
    filter: "(?i)日|JP|新|SG|美|US"
    exclude-filter: "(?i)港|HK|俄|RU|剩余|到期|官网"
    url: https://api.openai.com
    interval: 300

  # 如果备用梯子是速界这类高突发线路，可以把大文件拉取单独分流过去
  - name: "💻 开发下载"
    type: load-balance
    strategy: consistent-hashing
    use:
      - primary_tizi
      - backup_tizi
    filter: "(?i)日|JP|新|SG|美|US"
    exclude-filter: "(?i)剩余|到期|官网|流量"
    url: https://www.gstatic.com/generate_204
    interval: 300

  - name: "🐟 漏网之鱼"
    type: select
    proxies:
      - "🚀 节点选择"
      - "DIRECT"

# DNS、Sniffer、rule-providers 与 rules 部分可直接复用方案 A 的同款结构
```

注意看 `override.additional-prefix: "[主力] "` 和 `exclude-filter` 这两个字段，它们是 Mihomo 给双梯子玩家准备的神技：哪怕两家梯子的节点都叫“香港 01”“日本 02”，加上前缀后就变成了 `[主力] 香港 01` 和 `[备用] 香港 01`，彻底杜绝节点重名冲突；而 `exclude-filter` 则干净利落地把商家塞在订阅最顶部的“剩余流量：48G”“官网地址”这类说明性假节点踢出测速列表。

如果你平时买的是[边缘节点（EdgeNova）](/reviews/bianyuan)这类本身就带多线路自动分配、节点名比较简洁的服务商，同样可以把它作为 `backup_tizi` 放进 `proxy-providers` 里，只去掉 `filter` 正则限制即可，一样丝滑兼容。

---

## 六、别光凭感觉：用连接面板、`curl` 和 `mtr` 验收你的分流与 DNS

配置写完、客户端显示“已连接”，千万别以为就万事大吉了。老林见过太多朋友，以为自己配好了防泄漏和国内直连，跑了半个月才发现某个规则集拉取失败，所有流量全走了兜底代理。

花五分钟跑完下面这四个实测验收动作，你的配置才算真正过关：

### 第一步：盯住 Clash Verge Rev 的“连接（Connections）”面板做活体抓包

把左侧菜单切到“连接”，然后依次在浏览器里打开四个网站：**B 站（bilibili.com）**、**中国银行或招行官网**、**YouTube**、**ChatGPT（chatgpt.com）**。

观察右侧列表里的“规则（Rule）”和“链路（Chains）”两列：
- B 站和银行官网的每一条请求，链路必须明明白白写着 **`DIRECT`**，如果看到任何一条走了你的香港或日本节点，立刻点开看是哪个域名漏网了，补进规则；
- ChatGPT 的请求，链路必须显示 **`🤖 AI 专属 -> 你的日/新/美节点`**，绝不能出现香港节点；
- 顺手点开你的下载软件（比如百度网盘或 Steam 下个小游戏），确认进程命中 `PROCESS-NAME` 或 `steam_cn_domain` 走了 `DIRECT`。

### 第二步：用 `curl` 命令验证真实出口 IP 与 AI 连通性

比起打开花里胡哨的测速网页，一行终端命令更能看到真相。打开 Windows PowerShell（或者 macOS / Linux 终端），分别跑下面这三条命令（Clash Verge Rev 默认端口是 `7897`，如果你改过端口请对应替换）：

```powershell
# 1. 验证国内 IP 查询接口是否直连（应返回你本地宽带的真实省市和运营商）
curl.exe -s https://myip.ipip.net

# 2. 验证走 Clash 代理访问海外接口的真实出口 IP（应返回你选定的梯子落地机信息）
curl.exe -s -x http://127.0.0.1:7897 https://ipinfo.io

# 3. 测试 OpenAI / Claude 接口首包延迟与 HTTP 状态码（能通且不是 403 即说明解锁正常）
curl.exe -o NUL -s -w "HTTP状态码: %{http_code} | TLS握手: %{time_appconnect}s | 首包耗时: %{time_starttransfer}s\n" -x http://127.0.0.1:7897 https://api.openai.com/v1/models
```

如果你在 macOS 或 Linux 下，把 `curl.exe` 换成 `curl`、`NUL` 换成 `/dev/null` 即可。
正常情况下，第 1 条命令会瞬间显示你所在城市的电信/联通/移动 IP；第 2 条命令会返回你当前节点的海外机房（比如东京、新加坡或洛杉矶）；第 3 条命令只要不是 `403`（地区封锁）且首包耗时在 `0.3s ~ 0.8s` 以内，说明你的 AI 专属分流和落地节点都非常健康。

### 第三步：专门做一次 DNS 泄漏体检

打开浏览器访问 `https://browserleaks.com/dns` 或者 `https://ipleak.net`，等页面自动跑完检测。

怎么看检测结果算“合格”？
盯着页面里列出来的 **DNS Servers** 地区和运营商：
- **完全合格**：只出现 Cloudflare、Google Public DNS，或者你当前海外落地机所在国家/地区的本地 ISP DNS（比如日本节点出现日本当地 DNS）；
- **已经泄漏（需要返工）**：列表里赫然出现了 `China Telecom`、`China Unicom`、`China Mobile` 或国内某省市的 IP！

如果真测出泄漏了，90% 是因为下面两个原因之一：要么是你的 `nameserver` 没给海外 DoH 加上 `#🚀 节点选择` 强制走代理；要么就是你忘了关浏览器自带的“使用安全 DNS”功能（下一节会专门讲这个大坑）。

### 第四步：晚高峰卡顿时，用 `mtr` 判断是“规则背锅”还是“线路炸了”

到了晚上八点半到十点半，如果你感觉刷网页突然变慢，先别急着骂规则写错了，也别急着换梯子。

先在 Clash Verge Rev 里看一眼对应节点的延迟，再用 `mtr`（Windows 可以装 WinMTR 或者直接在 WSL2 / macOS 终端里跑 `mtr`）测一下你本地宽带到梯子入口（或者直连国内大站）的丢包情况：

```bash
# 对目标主机发送 30 个探测包，查看每一跳的平均延迟和丢包率
mtr -rwzc 30 你的梯子中转入口域名或IP
```

看输出结果的重点只有两处：
1. **看最后几跳的 `Loss%`（丢包率）**：中间某几跳路由器偶尔丢包 20% 但最后一跳是 `0.0%`，那是中间路由限速 ICMP 响应，属于正常现象，别被吓到；但如果**从某一跳开始一直延续到最后一跳都在持续丢包（比如 > 5%）**，那就是物理线路在晚高峰堵死了。
2. **看延迟突变点**：如果第 1~3 跳（你家光猫到当地城域网）延迟就飙到 150ms，那是你自家 Wi-Fi 干扰或家里有人在满速上传占满了上行宽带，换什么神仙梯子都没用；如果国内段只有 15ms，跨出境那一跳直接飙到 260ms 且抖动剧烈，那就说明这条线路晚高峰炸了，直接切到你的备用梯子。

想更系统地给手里的梯子做晚高峰压测和单线程/多线程测速，可以顺手看老林写的另一篇实操文：[科学上网测速与延迟基准测试指南](/trial/speedtest-benchmarking)，以及买套餐前怎么低成本验货的[试用实测流程](/trial/how-to-test)。

---

## 七、老林踩过的 6 个高频坑与避坑清单

最后这几条，都是我自己以及读者群里反复踩过、每次排查都要耽误半小时的“经典冤枉坑”。提前扫一眼，能帮你省下大把头发。

### 坑 1：开了 Clash 的 DNS 分流，却忘了关浏览器自带的“安全 DNS”

这是导致“明明照抄了防泄漏配置，结果分流还是乱套”的头号元凶！Chrome、Edge、Firefox 现在默认都会悄悄开启自带的 DoH（安全 DNS）。一旦浏览器自己发起了加密 DNS 查询，它会直接绕过 Mihomo 的 Fake-IP 机制，用真实 IP 去建连，不仅容易触发国内域名走代理，还可能导致规则里的域名匹配直接失效。
**解法**：打开 Chrome/Edge 设置 -> 隐私和安全 -> 安全 -> **把“使用安全 DNS”彻底关掉**，把 DNS 解析权 100% 交还给 Clash Verge Rev。

### 坑 2：给 AI 和网银开了 `round-robin` 负载均衡，或者误用香港节点

再强调一遍，ChatGPT、Claude、Gemini、PayPal、海外券商对 IP 跳变零容忍。平时刷网页用 `url-test` 没毛病，但只要涉及账号资产和 AI 订阅，务必老老实实用 `select` 手动锁定或者 `fallback` 顺序容灾，并且把香港节点从 AI 组里彻底剔除。

### 坑 3：把 `fake-ip-filter` 删得太干净，导致内网和微信语音抽风

有些极简主义玩家觉得 `fake-ip-filter` 写二十行太啰嗦，顺手给删了，结果第二天上班发现公司 OA 系统打不开、家里的 NAS 搜不到、微信语音接通三秒就断。老老实实保留 `"rule-set:private_domain,cn_domain"` 以及 `+.lan`、`+.local`、`stun.*.*` 这些白名单，多这几行字不占内存，却能保你平安无事。

### 坑 4：桌面同时装了好几个代理工具或浏览器插件，端口互相打架

不少朋友以前用过 v2rayN、小猫咪老版本，或者在 Chrome 里装了 SwitchyOmega 插件。换到 Clash Verge Rev 后，老插件忘了切回“系统代理”或禁用，还在傻傻地往旧端口 `7890` 或 `10809` 发请求，结果网页全打不开，还以为新买的梯子跑路了。记住：**Clash Verge Rev 默认端口是 `7897`**，用上它的智能分流后，浏览器里的代理切换插件建议直接禁用或卸载，一套系统接管最干净。

### 坑 5：把 `url-test` 测速间隔设得太短（比如 15 秒）

有强迫症的朋友喜欢把测速间隔改到 10 秒、20 秒，觉得这样永远能用上最快的节点。实际上这样做坏处极大：首先，你的电脑每隔十几秒就对几十个节点群发一遍探针，后台非常费电、日志刷屏；其次，某些风控严格的落地机看到高频规律探针，会把你识别为扫描行为；最后，频繁切节点会导致长连接（SSH、远程桌面、在线文档、直播流）动不动重连。**`interval: 300` + `tolerance: 60`** 是兼顾灵敏与稳定的甜点参数。

### 坑 6：忽视了“买套餐的钱”和“省流量的钱”是一体两面

很多人花钱买梯子时斤斤计较 15 块还是 18 块，却放任电脑里的网盘、系统更新、BT 客户端在后台走代理，一个月白烧几十 G 流量。反过来想，只要你把今天这套六层分流配好，把 40%~60% 的无效国内流量挡在隧道外面，你每个月实际消耗的海外流量会断崖式下降——原本得买三四十块一个月的 200G 套餐，现在换成[光年梯](/reviews/guangnian) 89 元/年（50G/月）或者[极连云](/reviews/jilian) 96 元/年（60G/月）就能稳稳扛一整年，一年省下来的钱够吃好几顿火锅了。

---

## 写在最后

折腾网络工具这件事，本质上是为了让它“隐形”——平时感受不到它的存在，打开国内网站跟没开一样快，打开海外工作和学习工具丝滑秒开，AI 账号稳稳当当不封号，月底看一眼流量账单还有富余。

如果你手里还没有选好顺手的主力或备用梯子，或者还在纠结该买月付试水还是直接上年付小包，可以顺着下面几篇实测长文继续逛逛：

- 想看现阶段已完成长周期实测的六大主力梯子横评与真实优缺点，直接翻[2026 年好用梯子综合排行榜](/rankings/best-tizi-2026)；
- 预算紧、想找月均十块钱以内的高性价比方案，看[百元内与月均 10 元以下梯子精挑指南](/cheap/under-10)；
- 拿不准该按月买还是冲年付优惠包，老林给你算过明细账：[梯子月付还是年付划算？真实成本与防跑路决策指南](/guide/monthly-vs-yearly)；
- 刚入门怕踩到虚标流量、恶意套路的新手，出发前建议先读一遍[新手挑梯子防踩坑指南](/guide/how-to-choose)。

配置脚本跑起来如果遇到任何报错，记得先打开 Clash Verge Rev 的“日志（Logs）”切到 `warning` 或 `error` 级别看第一行红字——99% 的 YAML 缩进错误或规则集下载超时，日志都会把行号指得明明白白。祝你一次调通，接下来一年舒舒服服上网！
