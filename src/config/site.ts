export const SITE = {
  name: '梯子知识',
  enName: 'TiziZhishi',
  domain: 'tizizhishi.blog',
  url: 'https://tizizhishi.blog',
  tagline: '真实自费实测 · 科学选梯子不花冤枉钱',
  description:
    '梯子知识（tizizhishi.blog）专注2026年高性价比梯子实测与避坑指南。坚持真实自费下单、三网晚高峰连续压测与长期可用性追踪，用大白话拆解IEPL专线、便宜梯子、月付年付博弈与客户端分流配置，帮您选到真正稳、快、省心的梯子。',
  defaultKeywords: [
    '2026梯子推荐',
    '便宜梯子',
    '稳定梯子',
    '免费试用梯子',
    '梯子测评',
    '梯子排行榜',
    'IEPL专线梯子',
    '梯子测速',
    '科学选梯子',
    '高性价比梯子',
    '光年梯',
    '极连云',
    '快狸',
    '速界',
    '边缘节点',
    '可信云',
    'tizizhishi.blog',
  ],
  author: '林叙白（老林）',
  email: 'hello@tizizhishi.blog',
  updatedLabel: '2026年12月',
};

export const NAV_LINKS = [
  { label: '首页总榜', href: '/' },
  { label: '梯子测评', href: '/reviews/' },
  { label: '排行榜', href: '/rankings/' },
  { label: '便宜梯子', href: '/cheap/' },
  { label: '选购与配置', href: '/guide/' },
  { label: '试用与测速', href: '/trial/' },
  { label: '关于本站', href: '/about/' },
];

export const SECTION_META = {
  rankings: {
    name: '梯子排行榜',
    href: '/rankings/',
    description: '按综合实力、性价比、流媒体与办公场景动态更新的梯子实测榜单与变动存档。',
  },
  cheap: {
    name: '便宜梯子专题',
    href: '/cheap/',
    description: '拆解5元到10元低价梯子的真实成本、防跑路底线与高性价比百元内年付方案。',
  },
  guide: {
    name: '选购与配置指南',
    href: '/guide/',
    description: '从网络协议、专线拓扑、月付年付博弈到 Clash Verge Rev 精细分流全套实操教程。',
  },
  trial: {
    name: '试用与测速专题',
    href: '/trial/',
    description: '免费梯子真相拆解、5步验货方法、命令行批量压测脚本与常见钓鱼陷阱预警。',
  },
  about: {
    name: '关于与合规披露',
    href: '/about/',
    description: '了解梯子知识的测试原则、评测方法论、推广链接透明披露与隐私免责声明。',
  },
} as const;
