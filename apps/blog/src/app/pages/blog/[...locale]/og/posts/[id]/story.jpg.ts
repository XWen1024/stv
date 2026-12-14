import type { APIContext } from 'astro';
import { renderPostStory } from '@app/og';
import { getPosts, type Post } from '@entities/post';
import { localeParams, type Locale } from '@shared/i18n';

/** A post's portrait share card in each locale (`postStoryPath` in `shared/config`). */
export async function getStaticPaths() {
  const posts = await getPosts();
  return localeParams().flatMap(({ params, props }) =>
    posts.map((post) => ({ params: { ...params, id: post.id }, props: { ...props, post } })),
  );
}

export async function GET({ props }: APIContext) {
  const { locale, post } = props as { locale: Locale; post: Post };
  const image = await renderPostStory(post, locale);
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg' } });
}
