import {
  emptyPageItems,
  type PageItems,
  type PageMeta,
  type SignatureStamp,
  type TextBox,
} from "./pdfEditing";

export type PageItemsState = Record<number, PageItems>;

const clamp = (v: number, min: number, max: number) =>
  Math.min(Math.max(v, min), Math.max(min, max));

const TEXT_MAX_W = 280;
const TEXT_MIN_W = 60;
const TEXT_MIN_H = 28;
const TEXT_FONT_MIN = 10;
const TEXT_FONT_MAX = 96;
const STAMP_MAX_W = 320;
const STAMP_MIN_W = 40;
const STAMP_MIN_H = 20;

function withPage(
  items: PageItemsState,
  pageIndex: number,
  mutate: (page: PageItems) => PageItems,
): PageItemsState {
  const page = items[pageIndex] ?? emptyPageItems();
  const next = mutate(page);
  if (next === page) return items;
  return { ...items, [pageIndex]: next };
}

function patchText(
  items: PageItemsState,
  pageIndex: number,
  id: string,
  patch: (t: TextBox) => TextBox,
): PageItemsState {
  return withPage(items, pageIndex, (page) => {
    if (!page.texts.some((t) => t.id === id)) return page;
    return { ...page, texts: page.texts.map((t) => (t.id === id ? patch(t) : t)) };
  });
}

function patchStamp(
  items: PageItemsState,
  pageIndex: number,
  id: string,
  patch: (s: SignatureStamp) => SignatureStamp,
): PageItemsState {
  return withPage(items, pageIndex, (page) => {
    if (!page.sigs.some((s) => s.id === id)) return page;
    return { ...page, sigs: page.sigs.map((s) => (s.id === id ? patch(s) : s)) };
  });
}

export function addText(
  items: PageItemsState,
  pageIndex: number,
  meta: PageMeta,
  spec: { id: string; x: number; y: number; fontSize: number },
): PageItemsState {
  const w = Math.min(TEXT_MAX_W, meta.cssW * 0.55);
  const h = Math.max(44, Math.round(spec.fontSize * 1.9));
  const box: TextBox = {
    id: spec.id,
    x: clamp(spec.x - w / 2, 0, meta.cssW - w),
    y: clamp(spec.y - h / 2, 0, meta.cssH - h),
    w,
    h,
    text: "",
    fontSize: spec.fontSize,
  };
  return withPage(items, pageIndex, (page) => ({
    ...page,
    texts: [...page.texts, box],
  }));
}

export function addStamp(
  items: PageItemsState,
  pageIndex: number,
  meta: PageMeta,
  spec: { id: string; x: number; y: number; dataUrl: string; aspect: number },
): PageItemsState {
  const w = Math.min(STAMP_MAX_W, meta.cssW * 0.42);
  const h = Math.round(w / spec.aspect);
  const stamp: SignatureStamp = {
    id: spec.id,
    x: clamp(spec.x - w / 2, 0, meta.cssW - w),
    y: clamp(spec.y - h / 2, 0, meta.cssH - h),
    w,
    h,
    dataUrl: spec.dataUrl,
  };
  return withPage(items, pageIndex, (page) => ({
    ...page,
    sigs: [...page.sigs, stamp],
  }));
}

export function moveItem(
  items: PageItemsState,
  pageIndex: number,
  meta: PageMeta,
  id: string,
  dx: number,
  dy: number,
): PageItemsState {
  let next = patchText(items, pageIndex, id, (t) => ({
    ...t,
    x: clamp(t.x + dx, 0, meta.cssW - t.w),
    y: clamp(t.y + dy, 0, meta.cssH - t.h),
  }));
  if (next === items) {
    next = patchStamp(items, pageIndex, id, (s) => ({
      ...s,
      x: clamp(s.x + dx, 0, meta.cssW - s.w),
      y: clamp(s.y + dy, 0, meta.cssH - s.h),
    }));
  }
  return next;
}

export function resizeText(
  items: PageItemsState,
  pageIndex: number,
  meta: PageMeta,
  id: string,
  dw: number,
  dh: number,
): PageItemsState {
  return patchText(items, pageIndex, id, (t) => ({
    ...t,
    w: clamp(t.w + dw, TEXT_MIN_W, meta.cssW - t.x),
    h: clamp(t.h + dh, TEXT_MIN_H, meta.cssH - t.y),
  }));
}

export function resizeStamp(
  items: PageItemsState,
  pageIndex: number,
  meta: PageMeta,
  id: string,
  dw: number,
  dh: number,
  keepAspect: boolean,
): PageItemsState {
  return patchStamp(items, pageIndex, id, (s) => {
    if (keepAspect) {
      const aspect = s.w / s.h;
      const w = clamp(s.w + dw, STAMP_MIN_W, meta.cssW - s.x);
      const h = clamp(w / aspect, STAMP_MIN_H, meta.cssH - s.y);
      return {
        ...s,
        w: clamp(h * aspect, STAMP_MIN_W, meta.cssW - s.x),
        h,
      };
    }
    return {
      ...s,
      w: clamp(s.w + dw, STAMP_MIN_W, meta.cssW - s.x),
      h: clamp(s.h + dh, STAMP_MIN_H, meta.cssH - s.y),
    };
  });
}

export function changeFontSize(
  items: PageItemsState,
  pageIndex: number,
  id: string,
  delta: number,
): PageItemsState {
  return patchText(items, pageIndex, id, (t) => ({
    ...t,
    fontSize: clamp(t.fontSize + delta, TEXT_FONT_MIN, TEXT_FONT_MAX),
  }));
}

export function commitText(
  items: PageItemsState,
  pageIndex: number,
  id: string,
  text: string,
): PageItemsState {
  return patchText(items, pageIndex, id, (t) => ({
    ...t,
    text: text.replace(/\n/g, " "),
  }));
}

export function removeItem(
  items: PageItemsState,
  pageIndex: number,
  id: string,
): PageItemsState {
  return withPage(items, pageIndex, (page) => {
    const texts = page.texts.filter((t) => t.id !== id);
    const sigs = page.sigs.filter((s) => s.id !== id);
    if (texts.length === page.texts.length && sigs.length === page.sigs.length) {
      return page;
    }
    return { texts, sigs };
  });
}

export function rescaleItems(items: PageItemsState, factor: number): PageItemsState {
  const next: PageItemsState = {};
  for (const [idx, page] of Object.entries(items)) {
    next[Number(idx)] = {
      texts: page.texts.map((t) => ({
        ...t,
        x: t.x * factor,
        y: t.y * factor,
        w: t.w * factor,
        h: t.h * factor,
        fontSize: t.fontSize * factor,
      })),
      sigs: page.sigs.map((s) => ({
        ...s,
        x: s.x * factor,
        y: s.y * factor,
        w: s.w * factor,
        h: s.h * factor,
      })),
    };
  }
  return next;
}
