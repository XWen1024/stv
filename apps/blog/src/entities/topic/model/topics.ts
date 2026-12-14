import type { MessageKey } from '@shared/i18n';

export const topicSlugs = [
  'product',
  'agent',
  'business',
  'career',
  'essays',
  'industry',
  'tools',
  'coding',
  'web-ops',
  'self-hosting',
  'math-modeling',
  'learning',
  'travel',
  'gadgets',
  'finance',
] as const;

export type Topic = (typeof topicSlugs)[number];

export const topicMessage = (topic: Topic) => `topic.${topic}` as MessageKey;

export const topicPath = (topic: Topic) => `/topics/${topic}/`;
