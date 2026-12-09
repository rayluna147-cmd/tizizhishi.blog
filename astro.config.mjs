import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  site: 'https://tizizhishi.blog',
  trailingSlash: 'ignore',
  integrations: [
    sitemap({
      changefreq: 'weekly',
      priority: 0.7,
      lastmod: new Date('2026-12-09T12:00:00Z'),
      serialize(item) {
        if (item.url === 'https://tizizhishi.blog/') {
          item.priority = 1.0;
          item.changefreq = 'daily';
        } else if (
          item.url.includes('/rankings/') ||
          item.url.includes('/cheap/') ||
          item.url.includes('/guide/') ||
          item.url.includes('/trial/') ||
          item.url === 'https://tizizhishi.blog/reviews/'
        ) {
          item.priority = 0.9;
          item.changefreq = 'weekly';
        } else if (item.url.includes('/reviews/')) {
          item.priority = 0.85;
          item.changefreq = 'weekly';
        } else if (item.url.includes('/about/')) {
          item.priority = 0.4;
          item.changefreq = 'monthly';
        }
        return item;
      },
    }),
  ],
  markdown: {
    shikiConfig: {
      theme: 'github-dark-dimmed',
      wrap: true,
    },
  },
});
