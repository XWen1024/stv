import {
  Accordion,
  AccordionItem,
  AccordionPanel,
  AccordionTrigger,
  Alert,
  AlertDescription,
  AlertTitle,
  Field,
  FieldDescription,
  FieldLabel,
  Input,
  ScrollArea,
  Segmented,
  Select,
  SelectItem,
  SelectPopup,
  SelectTrigger,
  SelectValue,
  Separator,
  Slider,
  Switch,
} from '@astrafoundry/design/ui';
import {
  PLATFORM_LIMITS,
  type ExportOptions,
  type ImageStrategy,
  type PublishDiagnostic,
  type WechatThemeId,
} from '@entities/publish-export';
import { formatBytes, studioCopy as c } from '@features/dev-studio';

interface Props {
  options: ExportOptions;
  onChange: (patch: Partial<ExportOptions>) => void;
  diagnostics: PublishDiagnostic[];
  payloadBytes: number;
}

const THEME_LABELS: Record<WechatThemeId, string> = {
  'navy-ink': c.settings.themeNavyInk,
  sunbeam: c.settings.themeSunbeam,
  editorial: c.settings.themeEditorial,
};

const STRATEGY_LABELS: Record<ImageStrategy, string> = {
  'inline-compressed': c.settings.strategyInline,
  placeholder: c.settings.strategyPlaceholder,
  'cdn-prefix': c.settings.strategyCdn,
};

export function SettingsPanel({ options, onChange, diagnostics, payloadBytes }: Props) {
  const isWechat = options.platform === 'wechat';
  const actionableWarnings = diagnostics.filter((d) => d.level !== 'info');
  const payloadWarn =
    isWechat &&
    options.imageStrategy === 'inline-compressed' &&
    payloadBytes >= PLATFORM_LIMITS.wechatPayloadWarnBytes;

  const switchRow = (label: string, checked: boolean, onCheckedChange: (next: boolean) => void) => (
    <label className="flex min-h-9 cursor-pointer items-center justify-between gap-3 py-1 text-sm text-foreground">
      <span>{label}</span>
      <Switch size="sm" checked={checked} onCheckedChange={onCheckedChange} />
    </label>
  );

  return (
    <ScrollArea className="h-full min-h-0">
      <div className="flex flex-col gap-4 p-4">
        {/* Actionable warnings appear inline only when triggered */}
        {payloadWarn ? (
          <Alert tone={payloadBytes >= PLATFORM_LIMITS.wechatPayloadDangerBytes ? 'danger' : 'info'}>
            <AlertTitle>
              {c.warnings.payloadWarnTitle.replace('{size}', formatBytes(payloadBytes))}
            </AlertTitle>
            <AlertDescription>{c.warnings.payloadWarnDesc}</AlertDescription>
          </Alert>
        ) : null}

        {actionableWarnings.map((item) => (
          <Alert
            key={`${item.code}-${item.title}`}
            tone={item.level === 'danger' ? 'danger' : 'info'}
          >
            <AlertTitle>{item.title}</AlertTitle>
            <AlertDescription>{item.detail}</AlertDescription>
          </Alert>
        ))}

        {isWechat ? (
          <div className="flex flex-col gap-3.5">
            <Field>
              <FieldLabel>{c.settings.themeLabel}</FieldLabel>
              <Select
                value={options.wechatTheme}
                onValueChange={(value) => {
                  if (value) onChange({ wechatTheme: value as WechatThemeId });
                }}
              >
                <SelectTrigger size="sm">
                  <SelectValue>{THEME_LABELS[options.wechatTheme]}</SelectValue>
                </SelectTrigger>
                <SelectPopup>
                  <SelectItem value="navy-ink">{c.settings.themeNavyInk}</SelectItem>
                  <SelectItem value="sunbeam">{c.settings.themeSunbeam}</SelectItem>
                  <SelectItem value="editorial">{c.settings.themeEditorial}</SelectItem>
                </SelectPopup>
              </Select>
            </Field>

            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{c.settings.fontSizeLabel}</span>
              <Segmented
                label={c.settings.fontSizeLabel}
                value={String(options.fontSize)}
                onValueChange={(v) => onChange({ fontSize: Number(v) as 15 | 16 | 17 })}
                className="w-full"
                options={[
                  { value: '15', label: '15px' },
                  { value: '16', label: '16px' },
                  { value: '17', label: '17px' },
                ]}
              />
            </div>
          </div>
        ) : null}

        <Field>
          <FieldLabel>{c.settings.imageStrategyLabel}</FieldLabel>
          <Select
            value={options.imageStrategy}
            onValueChange={(value) => {
              if (value) onChange({ imageStrategy: value as ImageStrategy });
            }}
          >
            <SelectTrigger size="sm">
              <SelectValue>{STRATEGY_LABELS[options.imageStrategy]}</SelectValue>
            </SelectTrigger>
            <SelectPopup>
              <SelectItem value="inline-compressed">{c.settings.strategyInline}</SelectItem>
              <SelectItem value="placeholder">{c.settings.strategyPlaceholder}</SelectItem>
              <SelectItem value="cdn-prefix">{c.settings.strategyCdn}</SelectItem>
            </SelectPopup>
          </Select>
        </Field>

        {options.imageStrategy === 'cdn-prefix' ? (
          <Field>
            <FieldLabel>{c.settings.strategyCdn}</FieldLabel>
            <Input
              size="sm"
              value={options.cdnBaseUrl}
              onChange={(e) => onChange({ cdnBaseUrl: e.target.value })}
              placeholder={c.settings.cdnPlaceholder}
            />
            <FieldDescription>{c.settings.cdnDescription}</FieldDescription>
          </Field>
        ) : null}

        <Separator />

        <div className="flex flex-col gap-0.5">
          {isWechat
            ? switchRow(c.settings.footnoteExternalLinks, options.footnoteExternalLinks, (v) =>
                onChange({ footnoteExternalLinks: v }),
              )
            : switchRow(c.settings.zhihuRefs, options.zhihuExternalLinksAsReferences, (v) =>
                onChange({ zhihuExternalLinksAsReferences: v }),
              )}
          {switchRow(c.settings.includeCover, options.includeCover, (v) =>
            onChange({ includeCover: v }),
          )}
          {switchRow(
            c.settings.includeAttribution,
            options.includeNotice && options.includeCanonicalLink,
            (v) => onChange({ includeNotice: v, includeCanonicalLink: v }),
          )}
        </div>

        <Accordion className="border-t border-border">
          <AccordionItem value="advanced" className="border-b-0">
            <AccordionTrigger className="py-3 text-sm text-muted-foreground">
              {c.settings.advancedTitle}
            </AccordionTrigger>
            <AccordionPanel className="pb-2">
              <div className="flex flex-col gap-3">
                {options.imageStrategy === 'inline-compressed' ? (
                  <>
                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                        <span className="text-sm text-foreground">{c.settings.maxWidthLabel}</span>
                        <span>{options.imageMaxWidth}px</span>
                      </div>
                      <Slider
                        aria-label={c.settings.maxWidthLabel}
                        min={640}
                        max={1600}
                        step={80}
                        value={[options.imageMaxWidth]}
                        onValueChange={(val) => {
                          const num = Array.isArray(val) ? val[0] : val;
                          if (typeof num === 'number') onChange({ imageMaxWidth: num });
                        }}
                      />
                    </div>

                    <div className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-xs text-muted-foreground tabular-nums">
                        <span className="text-sm text-foreground">{c.settings.qualityLabel}</span>
                        <span>{options.imageQuality}%</span>
                      </div>
                      <Slider
                        aria-label={c.settings.qualityLabel}
                        min={60}
                        max={95}
                        step={5}
                        value={[options.imageQuality]}
                        onValueChange={(val) => {
                          const num = Array.isArray(val) ? val[0] : val;
                          if (typeof num === 'number') onChange({ imageQuality: num });
                        }}
                      />
                    </div>
                  </>
                ) : null}

                <div className="flex flex-col gap-0.5">
                  {switchRow(c.settings.expandGlossaryTerms, options.expandGlossaryTerms, (v) =>
                    onChange({ expandGlossaryTerms: v }),
                  )}
                  {isWechat ? (
                    <>
                      {switchRow(
                        c.settings.galleryScroll,
                        options.wechatGalleryLayout === 'scroll',
                        (v) => onChange({ wechatGalleryLayout: v ? 'scroll' : 'stack' }),
                      )}
                      {switchRow(c.settings.codeWrap, options.codeWrap, (v) =>
                        onChange({ codeWrap: v }),
                      )}
                      {switchRow(
                        c.settings.mathTextFallback,
                        options.wechatMathMode === 'text',
                        (v) => onChange({ wechatMathMode: v ? 'text' : 'image' }),
                      )}
                    </>
                  ) : null}
                </div>
              </div>
            </AccordionPanel>
          </AccordionItem>
        </Accordion>
      </div>
    </ScrollArea>
  );
}
