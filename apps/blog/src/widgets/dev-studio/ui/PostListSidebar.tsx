import { useMemo, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import {
  Badge,
  Empty,
  IconButton,
  Input,
  InputGroup,
  InputGroupAddon,
  ScrollArea,
  Segmented,
  Sidebar,
} from '@astrafoundry/design/ui';
import type { StudioPostSummary } from '@entities/publish-export';
import { studioCopy as c } from '@features/dev-studio';

type FilterMode = 'all' | 'published' | 'draft';

interface Props {
  posts: StudioPostSummary[];
  selectedSlug: string | null;
  onSelect: (slug: string) => void;
  inDrawer?: boolean;
}

export function PostListSidebar({ posts, selectedSlug, onSelect, inDrawer = false }: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((post) => {
      if (filter === 'published' && post.draft) return false;
      if (filter === 'draft' && !post.draft) return false;
      if (!q) return true;
      return (
        post.title.zh.toLowerCase().includes(q) ||
        post.title.en.toLowerCase().includes(q) ||
        post.slug.toLowerCase().includes(q) ||
        post.topics.some((topic) => topic.toLowerCase().includes(q))
      );
    });
  }, [posts, query, filter]);

  return (
    <Sidebar
      className={[
        'flex h-full min-h-0 w-full flex-col gap-2.5 overflow-hidden p-3',
        inDrawer ? 'bg-transparent' : 'border-r border-border bg-background',
      ].join(' ')}
    >
      <div className="flex shrink-0 flex-col gap-2">
        <InputGroup size="sm">
          <InputGroupAddon>
            <Search className="size-3.5 text-muted-foreground" aria-hidden />
          </InputGroupAddon>
          <Input
            size="sm"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={c.sidebar.searchPlaceholder}
            aria-label={c.sidebar.searchPlaceholder}
          />
          {query ? (
            <IconButton
              size="sm"
              label={c.sidebar.clearSearch}
              onClick={() => setQuery('')}
              className="mr-0.5 size-6"
            >
              <X className="size-3.5" aria-hidden />
            </IconButton>
          ) : null}
        </InputGroup>

        <Segmented
          label={c.sidebar.filterLabel}
          value={filter}
          onValueChange={setFilter}
          className="w-full"
          options={[
            { value: 'all', label: c.sidebar.filterAll },
            { value: 'published', label: c.sidebar.filterPublished },
            { value: 'draft', label: c.sidebar.filterDraft },
          ]}
        />
      </div>

      <ScrollArea className="min-h-0 flex-1">
        {filtered.length === 0 ? (
          <div className="py-10">
            <Empty
              icon={<FileText className="size-5" aria-hidden />}
              title={c.sidebar.emptyTitle}
              description={c.sidebar.emptyDesc}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 pr-1" role="listbox" aria-label={c.sidebar.filterLabel}>
            {filtered.map((post) => {
              const active = post.slug === selectedSlug;
              return (
                <button
                  key={post.slug}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => onSelect(post.slug)}
                  className={[
                    'flex w-full flex-col gap-1 rounded-lg px-2.5 py-2 text-left transition-colors duration-(--duration-press)',
                    active
                      ? 'material-thumb text-foreground'
                      : 'text-foreground hover:bg-flat-face-hover',
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={[
                        'line-clamp-2 text-sm leading-snug',
                        active ? 'font-medium text-foreground' : 'text-foreground',
                      ].join(' ')}
                    >
                      {post.title.zh || post.title.en}
                    </span>
                    {post.draft ? (
                      <Badge variant="outline" className="shrink-0 text-[11px]">
                        {c.sidebar.draftBadge}
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums">{post.date}</span>
                </button>
              );
            })}
          </div>
        )}
      </ScrollArea>
    </Sidebar>
  );
}
