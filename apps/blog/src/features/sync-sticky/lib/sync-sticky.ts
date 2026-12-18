export const STICKY_STEP_MESSAGE = 'stv:sticky-step';
export const STICKY_READY_MESSAGE = 'stv:sticky-ready';
export const STICKY_STEP_EVENT = 'stv:sticky-step';

export type StickyTriggerSource = 'init' | 'scroll' | 'click';

export interface StickyStepPayload {
  type: typeof STICKY_STEP_MESSAGE;
  version: 1;
  step: string;
  index: number;
  total: number;
  direction: -1 | 0 | 1;
  source: StickyTriggerSource;
}

/**
 * Picks the active step index given each step's top position relative to the
 * viewport and an activation line (`anchorY`). The last step whose top has
 * crossed above `anchorY` wins.
 */
export function resolveActiveStepIndex(tops: readonly number[], anchorY: number): number {
  if (!tops.length) return 0;
  let active = 0;
  for (let i = 0; i < tops.length; i++) {
    if (tops[i] <= anchorY) active = i;
  }
  return active;
}

/**
 * Computes the viewport Y coordinate that triggers a step change. When the
 * sticky stage stacks above the steps (narrow screens), the trigger sits below
 * the pinned stage so text clears it before activating.
 */
export function resolveTriggerY(
  storyWidth: number,
  stageRect: { width: number; bottom: number },
  viewportHeight: number,
  triggerFraction: number,
): number {
  const stacked = stageRect.width >= storyWidth * 0.85;
  if (!stacked) return viewportHeight * triggerFraction;
  return Math.min(viewportHeight * 0.78, Math.max(stageRect.bottom + 48, viewportHeight * triggerFraction));
}

function sendToFrame(frame: HTMLIFrameElement | null, payload: StickyStepPayload) {
  frame?.contentWindow?.postMessage(payload, '*');
}

/** Synchronizes scrolling `.sticky-step` blocks with `.sticky-stage` embeds and listeners. */
export function syncStickyStories(root: ParentNode): () => void {
  const stories = [...root.querySelectorAll<HTMLElement>('[data-sticky-story]')];
  if (!stories.length) return () => {};

  const cleanups: Array<() => void> = [];

  for (const story of stories) {
    const steps = [...story.querySelectorAll<HTMLElement>('[data-sticky-step]')];
    const stage = story.querySelector<HTMLElement>('.sticky-stage');
    if (!steps.length || !stage) continue;

    const frame = stage.querySelector<HTMLIFrameElement>('iframe[data-sticky-frame], iframe');
    const rawTrigger = Number(story.dataset.stickyTrigger ?? 0.42);
    const triggerFraction = Number.isFinite(rawTrigger) && rawTrigger > 0 && rawTrigger < 1 ? rawTrigger : 0.42;

    let activeIndex = 0;
    let lastScrollIndex = -1;
    let rafId = 0;

    const buildPayload = (index: number, direction: -1 | 0 | 1, source: StickyTriggerSource): StickyStepPayload => {
      const stepEl = steps[index];
      const step = stepEl?.dataset.stickyStep ?? String(index + 1);
      return {
        type: STICKY_STEP_MESSAGE,
        version: 1,
        step,
        index,
        total: steps.length,
        direction,
        source,
      };
    };

    const activate = (nextIndex: number, source: StickyTriggerSource) => {
      const clamped = Math.max(0, Math.min(steps.length - 1, nextIndex));
      const direction: -1 | 0 | 1 =
        source === 'init' ? 0 : clamped > activeIndex ? 1 : clamped < activeIndex ? -1 : 0;
      activeIndex = clamped;

      steps.forEach((stepEl, idx) => {
        if (idx === clamped) stepEl.setAttribute('data-active', 'true');
        else stepEl.removeAttribute('data-active');
        if (idx < clamped) stepEl.setAttribute('data-past', 'true');
        else stepEl.removeAttribute('data-past');
      });

      const payload = buildPayload(clamped, direction, source);
      story.dataset.stickyActiveStep = payload.step;
      story.dataset.stickyActiveIndex = String(clamped);
      story.dispatchEvent(new CustomEvent<StickyStepPayload>(STICKY_STEP_EVENT, { bubbles: true, detail: payload }));
      sendToFrame(frame, payload);
    };

    const measureAndSync = (source: StickyTriggerSource) => {
      const anchorY = resolveTriggerY(
        story.getBoundingClientRect().width,
        stage.getBoundingClientRect(),
        window.innerHeight,
        triggerFraction,
      );
      const next = resolveActiveStepIndex(
        steps.map((el) => el.getBoundingClientRect().top),
        anchorY,
      );
      if (source === 'init') {
        lastScrollIndex = next;
        activate(next, 'init');
        return;
      }
      if (next !== lastScrollIndex) {
        lastScrollIndex = next;
        if (next !== activeIndex) activate(next, 'scroll');
      }
    };

    const onScrollOrResize = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        measureAndSync('scroll');
      });
    };

    const onMessage = (event: MessageEvent) => {
      if (!frame || event.source !== frame.contentWindow) return;
      if (event.data && typeof event.data === 'object' && event.data.type === STICKY_READY_MESSAGE) {
        sendToFrame(frame, buildPayload(activeIndex, 0, 'init'));
      }
    };

    const onFrameLoad = () => {
      sendToFrame(frame, buildPayload(activeIndex, 0, 'init'));
    };

    const stepClickHandlers = steps.map((stepEl, idx) => {
      const handler = (event: MouseEvent) => {
        const target = event.target as HTMLElement | null;
        if (target?.closest('a, button, summary, input')) return;
        const selection = window.getSelection();
        if (selection && !selection.isCollapsed) return;
        if (idx !== activeIndex) activate(idx, 'click');
      };
      stepEl.addEventListener('click', handler);
      return () => stepEl.removeEventListener('click', handler);
    });

    measureAndSync('init');
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
    window.addEventListener('message', onMessage);
    frame?.addEventListener('load', onFrameLoad);

    cleanups.push(() => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScrollOrResize);
      window.removeEventListener('resize', onScrollOrResize);
      window.removeEventListener('message', onMessage);
      frame?.removeEventListener('load', onFrameLoad);
      stepClickHandlers.forEach((off) => off());
    });
  }

  return () => cleanups.forEach((cleanup) => cleanup());
}
