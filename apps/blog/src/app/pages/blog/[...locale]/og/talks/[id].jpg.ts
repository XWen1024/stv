import type { APIContext } from 'astro';
import { renderOgImage, talkCard } from '@app/og';
import { talkEditions } from '@app/integrations/talk-head';
import { getTalks, type Talk } from '@entities/talk';
import { localeParams, type Locale } from '@shared/i18n';

/** One card per edition, in its language; the deck's link-preview tags point here. */
export async function getStaticPaths() {
  const talks = await getTalks();
  return talks.flatMap((talk) =>
    localeParams()
      .filter(({ props }) => talkEditions(talk.data).includes(props.locale))
      .map(({ params, props }) => ({ params: { ...params, id: talk.id }, props: { ...props, talk } })),
  );
}

export async function GET({ props }: APIContext) {
  const { locale, talk } = props as { locale: Locale; talk: Talk };
  const image = await renderOgImage(talkCard(talk, locale));
  return new Response(new Uint8Array(image), { headers: { 'Content-Type': 'image/jpeg' } });
}
