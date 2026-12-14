import { useEffect, useState } from 'react';
import { Button, Segmented, Separator, Switch } from '@astrafoundry/design/ui';
import type { DeckActionKey, DeckHost, DeckOptionKey, DeckSnapshot } from '@entities/talk-remote';
import { localeFromTag, saveLocalePreference } from '@shared/i18n';

export type DeckSettingsCopy = Record<DeckOptionKey | DeckActionKey | 'fullscreen' | 'edition', string>;

interface Props {
  host: DeckHost;
  deck: DeckSnapshot;
  locale: string;
  copy: DeckSettingsCopy;
}

const ACTIONS: DeckActionKey[] = ['presenter', 'replay'];

function useFullscreen(doc: Document) {
  const [on, setOn] = useState(() => Boolean(doc.fullscreenElement));
  useEffect(() => {
    const sync = () => setOn(Boolean(doc.fullscreenElement));
    doc.addEventListener('fullscreenchange', sync);
    return () => doc.removeEventListener('fullscreenchange', sync);
  }, [doc]);
  const set = (next: boolean) => {
    const done = next ? doc.documentElement.requestFullscreen() : doc.exitFullscreen();
    done.catch((error: unknown) => console.warn('deck settings: full screen refused', error));
  };
  return [on, set] as const;
}

/**
 * The deck's settings, as switches: the options the deck offers, full
 * screen, its other language editions, and its actions. Options are kept
 * per browser by the deck's console module.
 */
export function DeckSettings({ host, deck, locale, copy }: Props) {
  const doc = host.stage.ownerDocument;
  const [options, setOptions] = useState(() =>
    Object.fromEntries(host.optionKeys().map((key) => [key, host.getOption(key)])) as Partial<Record<DeckOptionKey, boolean>>,
  );
  const [fullscreen, setFullscreen] = useFullscreen(doc);
  const names = new Intl.DisplayNames([locale], { type: 'language' });
  const editions = deck.editions.length > 1 ? deck.editions : [];
  const current = editions.find((edition) => edition.lang.split('-')[0] === deck.lang.split('-')[0]);
  const actions = ACTIONS.filter((action) => host.actionKeys().includes(action));

  const toggle = (key: DeckOptionKey, value: boolean) => {
    host.setOption(key, value);
    setOptions((previous) => ({ ...previous, [key]: host.getOption(key) }));
  };

  const row = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label key={label} className="flex min-h-12 items-center justify-between gap-4 py-2 text-sm text-foreground">
      {label}
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );

  return (
    <div className="mt-4 flex flex-col">
      {host.optionKeys().map((key) => row(copy[key], Boolean(options[key]), (value) => toggle(key, value)))}
      {row(copy.fullscreen, fullscreen, setFullscreen)}
      {current ? (
        <>
          <Separator className="my-3" />
          <div className="flex min-h-12 items-center justify-between gap-4 text-sm text-foreground">
            {copy.edition}
            <Segmented
              label={copy.edition}
              value={current.href}
              options={editions.map((edition) => ({ value: edition.href, label: names.of(edition.lang) ?? edition.lang }))}
              onValueChange={(href) => {
                const selected = editions.find((edition) => edition.href === href);
                const nextLocale = localeFromTag(selected?.lang);
                if (nextLocale) saveLocalePreference(nextLocale);
                if (href !== current.href) doc.defaultView?.location.assign(`${href}${doc.defaultView.location.hash}`);
              }}
            />
          </div>
        </>
      ) : null}
      {actions.length ? (
        <>
          <Separator className="my-3" />
          <div className="flex flex-wrap gap-2">
            {actions.map((action) => (
              <Button key={action} variant="secondary" onClick={() => host.run(action)}>
                {copy[action]}
              </Button>
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
