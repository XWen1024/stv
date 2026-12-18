import type { Photo } from '@/entities/photo'
import type { Post } from '@/entities/post'
import type { Talk } from '@/entities/talk'
import { HomeMusicPlayer } from '@/features/play-music'
import type { Locale } from '@/shared/i18n'
import { Reveal } from '@/shared/ui/motion'
import { CoffeeChat } from '@/widgets/coffee-chat'
import { Elsewhere } from '@/widgets/elsewhere'
import { Intro } from '@/widgets/intro'
import { PhotoWall } from '@/widgets/photo-wall'
import { Talks } from '@/widgets/talks'
import { Work } from '@/widgets/work'
import { Writing } from '@/widgets/writing'

export interface HomePageProps {
  locale: Locale
  posts: Post[]
  /** Every talk, newest first. */
  talks: Talk[]
  photos: Photo[]
}

/**
 * One narrow reading column; the photo wall alone widens to give the
 * pictures room. Sections settle in one after another on first paint. The
 * header (language and theme menu) and the footer are the blog's, rendered
 * around the island by the Astro route.
 */
export function HomePage({ locale, posts, talks, photos }: HomePageProps) {
  return (
    <div className="flex flex-col">
      <main id="main" className="flex-1">
        <div className="mx-auto w-full max-w-2xl space-y-16 px-5 pt-4 sm:px-6 sm:pt-12">
          <div>
            <Intro locale={locale} />
            <HomeMusicPlayer locale={locale} />
          </div>
          <Reveal delay={0.3}>
            <Work locale={locale} />
          </Reveal>
          <Reveal delay={0.4}>
            <Writing posts={posts} locale={locale} />
          </Reveal>
          {talks.length > 0 && (
            <Reveal delay={0.5}>
              <Talks talks={talks} locale={locale} />
            </Reveal>
          )}
        </div>
        <div className="mx-auto mt-16 w-full max-w-4xl px-5 sm:px-6">
          <PhotoWall photos={photos} locale={locale} />
        </div>
        <div className="mx-auto mt-16 w-full max-w-2xl px-5 sm:px-6">
          <Reveal>
            <CoffeeChat locale={locale} />
          </Reveal>
          <Reveal className="mt-16">
            <Elsewhere locale={locale} />
          </Reveal>
        </div>
      </main>
    </div>
  )
}
