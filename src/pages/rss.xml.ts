import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import { SITE } from '@/config/site';

export async function GET(context: { site: URL }) {
  const reviews = await getCollection('reviews');
  const articles = await getCollection('articles');

  const items = [
    ...reviews.map((r) => ({
      title: r.data.title,
      pubDate: r.data.updatedDate,
      description: r.data.description,
      link: `/reviews/${r.slug}`,
    })),
    ...articles.map((a) => ({
      title: a.data.title,
      pubDate: a.data.updatedDate,
      description: a.data.description,
      link: a.data.isIndex ? `/${a.data.section}/` : `/${a.data.section}/${a.slug.replace(`${a.data.section}/`, '')}`,
    })),
  ].sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf());

  return rss({
    title: `${SITE.name} - ${SITE.tagline}`,
    description: SITE.description,
    site: context.site,
    items,
  });
}
