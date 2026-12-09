import { defineCollection, z } from 'astro:content';

const planSchema = z.object({
  name: z.string(),
  price: z.string(),
  period: z.string(),
  traffic: z.string(),
  highlight: z.boolean().optional(),
  note: z.string().optional(),
});

const faqSchema = z.object({
  q: z.string(),
  a: z.string(),
});

const reviews = defineCollection({
  type: 'content',
  schema: z.object({
    rank: z.number().int().positive(),
    name: z.string(),
    englishName: z.string().optional(),
    tagline: z.string(),
    summary: z.string(),
    affiliateUrl: z.string().url(),
    couponCode: z.string(),
    couponNote: z.string().default('下单填写优惠码享专属折扣'),
    lineType: z.string(),
    startingMonthlyPrice: z.number(),
    startingMonthlyTraffic: z.string(),
    effectiveLowestMonthly: z.number(),
    featuredPlan: z
      .object({
        name: z.string(),
        price: z.string(),
        period: z.string(),
        traffic: z.string(),
        badge: z.string(),
      })
      .optional(),
    plans: z.array(planSchema),
    scores: z.object({
      overall: z.number(),
      speed: z.number(),
      stability: z.number(),
      value: z.number(),
      unlock: z.number(),
    }),
    rankReason: z.string(),
    pros: z.array(z.string()),
    cons: z.array(z.string()),
    bestFor: z.array(z.string()),
    tags: z.array(z.string()),
    title: z.string(),
    description: z.string(),
    keywords: z.array(z.string()),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date(),
    author: z.string().default('林叙白（老林）'),
    faq: z.array(faqSchema).optional(),
  }),
});

const articles = defineCollection({
  type: 'content',
  schema: z.object({
    title: z.string(),
    shortTitle: z.string(),
    description: z.string(),
    keywords: z.array(z.string()),
    section: z.enum(['rankings', 'cheap', 'guide', 'trial', 'about']),
    order: z.number().default(10),
    isIndex: z.boolean().optional(),
    pubDate: z.coerce.date(),
    updatedDate: z.coerce.date(),
    author: z.string().default('林叙白（老林）'),
    schemaType: z.enum(['Article', 'HowTo', 'CollectionPage', 'WebPage']).default('Article'),
    badge: z.string().optional(),
    faq: z.array(faqSchema).optional(),
  }),
});

export const collections = { reviews, articles };
