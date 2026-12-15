import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const blog = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/blog' }),
  schema: z.object({
    title: z.string(),
    titleVi: z.string().optional(),
    description: z.string(),
    descriptionVi: z.string().optional(),
    pubDate: z.coerce.date(),
    lang: z.enum(['vi', 'en', 'bilingual']).default('vi'),
    category: z.string().default('LAB_NOTE'),
    tags: z.array(z.string()).default([]),
    draft: z.boolean().default(false),
  }),
});

export const collections = { blog };
