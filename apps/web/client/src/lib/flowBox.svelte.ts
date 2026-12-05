import type { FlowStepId } from './flowBox.js';

/**
 * The flows of the Flow Box (DEC-UX-299): describing and publishing a Resource (FR-MR-20). The guide of the first EDA
 * (DEC-UX-327, FR-ED-14) went with its screens (DEC-ED-114).
 */
export type FlowKind = 'publish';

/**
 * The Flow Box open in the app, if one is (DEC-UX-299): which flow, of which object, and whether it is minimized. There
 * is one at a time (DEC-UX-308), and nothing of it is stored: it lives in the open app only and goes with a reload
 * (DEC-UX-306, TR-ED-09).
 */
interface Open {
  readonly flow: FlowKind;
  /** The Resource it guides through its flow. */
  readonly resource: string;
  /** Minimized, as the User left it. */
  readonly minimized: boolean;
}

/** A step the Flow Box led to: the page opens its place for editing, its field in focus and marked (DEC-UX-303). */
interface Aim {
  readonly resource: string;
  readonly step: FlowStepId;
}

let open: Open | null = $state(null);
let aim: Aim | null = $state(null);

export const flowBox = {
  get open(): Open | null {
    return open;
  },
  get aim(): Aim | null {
    return aim;
  },
  /** Opens a flow on a Resource, in place of the one open (DEC-UX-308): publishing by default. */
  show(resource: string, flow: FlowKind = 'publish'): void {
    open = { flow, resource, minimized: false };
  },
  /** Minimizes or maximizes it. */
  minimize(minimized: boolean): void {
    if (open) open = { ...open, minimized };
  },
  /** Whether it shows as its strip, as the User left it. */
  folded(): boolean {
    return open !== null && open.minimized;
  },
  close(): void {
    open = null;
    aim = null;
  },
  /** Leads the page of a Resource to the place of a step. */
  aimAt(resource: string, step: FlowStepId): void {
    aim = { resource, step };
  },
  /** The step the page of this Resource is led to, among those it holds, taken once. */
  take<S extends FlowStepId>(resource: string, steps: readonly S[]): S | null {
    const now = aim;
    if (!now || now.resource !== resource || !(steps as readonly FlowStepId[]).includes(now.step)) return null;
    aim = null;
    return now.step as S;
  },
};

/** Marks a place the Flow Box led to for a moment, as its field takes the focus (DEC-UX-303). */
export function markPlace(element: Element | null | undefined): void {
  if (!element) return;
  element.classList.remove('flow-marked');
  void (element as HTMLElement).offsetWidth;
  element.classList.add('flow-marked');
  element.addEventListener('animationend', () => element.classList.remove('flow-marked'), { once: true });
}
