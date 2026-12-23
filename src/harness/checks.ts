/** Layout checks of a card in a real browser: horizontal scroll, text over text, text outside the card's surface,
 * text cut off by its own box, and controls too small to hit. It walks what is rendered (shadow roots and slotted
 * content included). `<svg>` text and closed dialogs are ignored; while a native dialog is open only its content
 * counts. */

export interface Checks {
  viewport: number;
  scrollWidth: number;
  horizontalScroll: boolean;
  /** Pieces of text looked at. */
  boxes: number;
  overlaps: string[];
  outside: string[];
  /** Text cut off by its own box (mark an intended cut with `data-may-clip`). */
  clipped: string[];
  /** Controls with a hit box under 40 x 40 px. */
  small: string[];
  /** All of the above as one list of sentences; empty means the layout is clean. */
  failures: string[];
}

const MIN_HIT = 40;
const CONTROLS = 'button, a[href], input:not([type="hidden"]), select, textarea, summary, [role="button"], [role="link"], [role="tab"], [role="radio"], [role="switch"], [role="checkbox"], [role="menuitem"], [role="option"], [role="slider"], [role="spinbutton"], [tabindex]:not([tabindex="-1"])';

interface Rect { left: number; top: number; right: number; bottom: number }
interface Box extends Rect { element: Element; chain: readonly Element[]; text: string }
/** What the walk passes down: the composed ancestors, the box that scrolling or `overflow` cuts to, and flags. */
interface Context { chain: readonly Element[]; clip: Rect | null; mayClip: boolean }

/** The rendered children: a shadow root replaces the light DOM, a slot shows what was assigned to it. */
function rendered(element: Element): ArrayLike<Node> {
  if (element.shadowRoot) return element.shadowRoot.childNodes;
  if (element instanceof HTMLSlotElement) {
    const assigned = element.assignedNodes({ flatten: true });
    if (assigned.length) return assigned;
  }
  return element.childNodes;
}

function openDialogs(element: Element, out: HTMLDialogElement[] = []): HTMLDialogElement[] {
  if (element instanceof HTMLDialogElement && element.open) out.push(element);
  for (const node of Array.from(rendered(element))) if (node instanceof Element) openDialogs(node, out);
  return out;
}

/** The first `ha-card` in the card, however deep. */
function findSurface(element: Element): Element | undefined {
  if (element.localName === "ha-card") return element;
  for (const node of Array.from(rendered(element))) {
    const found = node instanceof Element ? findSurface(node) : undefined;
    if (found) return found;
  }
  return undefined;
}

function describe(element: Element): string {
  const name = element.getAttribute("aria-label") ?? element.getAttribute("label") ?? element.textContent?.trim().replace(/\s+/g, " ") ?? "";
  const host = (element.getRootNode() as Partial<ShadowRoot>).host;
  const where = host ? `${host.localName} ` : "";
  return `${where}${element.localName}${element.classList.length ? `.${element.classList[0]}` : ""}${name ? ` "${name.slice(0, 30)}"` : ""}`;
}

/** Off-screen text for screen readers only. */
function visuallyHidden(style: CSSStyleDeclaration, element: Element): boolean {
  if (style.opacity === "0") return true;
  if (style.position !== "absolute" && style.position !== "fixed") return false;
  if (style.clip !== "auto" && style.clip !== "") return true;
  const box = element.getBoundingClientRect();
  return box.width <= 1 && box.height <= 1;
}

/** The size a finger can hit: the element's box, or a larger `::before` / `::after` laid over it. */
function hitSize(element: Element): { width: number; height: number } {
  const label = element instanceof HTMLInputElement ? (element.closest("label") ?? element) : element;
  const box = label.getBoundingClientRect();
  let { width, height } = box;
  for (const pseudo of ["::before", "::after"]) {
    const style = getComputedStyle(element, pseudo);
    if (style.content === "none" || style.content === "normal" || style.position !== "absolute" || style.pointerEvents === "none") continue;
    width = Math.max(width, parseFloat(style.width) || 0);
    height = Math.max(height, parseFloat(style.height) || 0);
  }
  return { width, height };
}

export function layoutChecks(card: Element): Checks {
  const boxes: Box[] = [];
  const clipped: string[] = [];
  const small: string[] = [];

  const text = (node: Text, parent: Element, context: Context): void => {
    const value = node.nodeValue?.trim();
    if (!value || ["STYLE", "SCRIPT", "OPTION", "TEXTAREA"].includes(parent.tagName)) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const r of Array.from(range.getClientRects())) {
      const clip = context.clip;
      const box = { left: Math.max(r.left, clip?.left ?? r.left), top: Math.max(r.top, clip?.top ?? r.top), right: Math.min(r.right, clip?.right ?? r.right), bottom: Math.min(r.bottom, clip?.bottom ?? r.bottom) };
      if (box.right - box.left < 1 || box.bottom - box.top < 1) continue;
      boxes.push({ ...box, element: parent, chain: context.chain, text: value.slice(0, 40) });
    }
  };

  const walk = (element: Element, context: Context, surface: Element): void => {
    if (element.localName === "svg" || (element instanceof HTMLDialogElement && !element.open)) return;
    const style = getComputedStyle(element);
    if (style.display === "none" || visuallyHidden(style, element)) return;
    const visible = style.visibility !== "hidden";
    const mayClip = context.mayClip || element.hasAttribute("data-may-clip");
    const children = Array.from(rendered(element));
    if (visible && element.matches(CONTROLS) && !(element.localName === "a" && style.display === "inline")) {
      const { width, height } = hitSize(element);
      if ((width > 0 || height > 0) && (width < MIN_HIT - 0.5 || height < MIN_HIT - 0.5)) small.push(`${describe(element)} ${Math.round(width)}x${Math.round(height)}`);
    }
    const hides = style.overflowX === "hidden" || style.overflowX === "clip";
    const holdsText = children.some((node) => (node.nodeType === Node.TEXT_NODE && !!node.nodeValue?.trim()) || node instanceof HTMLSlotElement);
    if (visible && hides && holdsText && !mayClip && element.clientWidth > 1 && element.scrollWidth > element.clientWidth + 1) clipped.push(describe(element));

    let clip = context.clip;
    if (element !== surface && style.overflow !== "visible" && style.display !== "inline" && style.display !== "contents") {
      const r = element.getBoundingClientRect();
      clip = { left: Math.max(r.left, clip?.left ?? r.left), top: Math.max(r.top, clip?.top ?? r.top), right: Math.min(r.right, clip?.right ?? r.right), bottom: Math.min(r.bottom, clip?.bottom ?? r.bottom) };
    }
    // A modal dialog is in the top layer: no ancestor cuts it.
    if (element instanceof HTMLDialogElement) clip = null;
    const next: Context = { chain: [...context.chain, element], clip, mayClip };
    for (const node of children) {
      if (node instanceof Element) walk(node, next, surface);
      else if (visible && node.nodeType === Node.TEXT_NODE) text(node as Text, element, next);
    }
  };

  const dialog = openDialogs(card).at(-1);
  const surface = dialog ?? findSurface(card) ?? card;
  walk(dialog ?? card, { chain: [], clip: null, mayClip: false }, surface);

  const overlaps: string[] = [];
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      const nested = a.element === b.element || a.chain.includes(b.element) || b.chain.includes(a.element);
      // Overlapping boxes, or boxes of separate pieces of text that touch on one line.
      if ((w > 1.5 && h > 3) || (!nested && w > -2 && h > 3)) overlaps.push(`"${a.text}" x "${b.text}"`);
    }
  }
  const frame = surface.getBoundingClientRect();
  const outside = boxes.filter((b) => b.left < frame.left - 0.5 || b.right > frame.right + 0.5 || b.top < frame.top - 0.5 || b.bottom > frame.bottom + 0.5).map((b) => b.text);
  const doc = document.documentElement;
  const horizontalScroll = doc.scrollWidth > doc.clientWidth + 1;
  const failures = [
    ...(horizontalScroll ? [`horizontal scroll: ${doc.scrollWidth} > ${doc.clientWidth}`] : []),
    ...overlaps.map((value) => `text over text: ${value}`),
    ...outside.map((value) => `text outside the card: "${value}"`),
    ...clipped.map((value) => `text cut off: ${value}`),
    ...small.map((value) => `hit box under ${MIN_HIT}px: ${value}`),
  ];
  return { viewport: doc.clientWidth, scrollWidth: doc.scrollWidth, horizontalScroll, boxes: boxes.length, overlaps, outside, clipped, small, failures };
}
