import { getCollection } from 'astro:content';
import { SECTION_META } from '@/config/site';

export async function GET() {
  const reviews = await getCollection('reviews');
  const articles = await getCollection('articles');

  const items = [
    ...reviews
      .sort((a, b) => a.data.rank - b.data.rank)
      .map((r) => ({
        title: `第${r.data.rank}名：${r.data.name}深度测评（优惠码 ${r.data.couponCode}）`,
        description: r.data.description,
        keywords: [...r.data.keywords, r.data.name, r.data.couponCode, ...r.data.tags].join(' '),
        category: '品牌深度测评',
        url: `/reviews/${r.slug}`,
      })),
    ...articles.map((a) => ({
      title: a.data.title,
      description: a.data.description,
      keywords: a.data.keywords.join(' '),
      category: SECTION_META[a.data.section].name,
      url: a.data.isIndex ? `/${a.data.section}/` : `/${a.data.section}/${a.slug.replace(`${a.data.section}/`, '')}`,
    })),
  ];

  return new Response(JSON.stringify(items), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
