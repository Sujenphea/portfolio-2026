export type CursorVariant = "default" | "arrow" | "view"

export type CursorVariantConfig = {
  width: number          // px
  height: number         // px
  paddingInline: number  // px
  borderRadius: number   // px (use a large value for pill)
  background: string     // CSS var()
  color: string          // CSS var()
  labelHtml: string      // innerHTML for [data-cursor-label]
}

const ARROW_SVG = `<svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h8M7 3l4 4-4 4"/></svg>`

export const VARIANTS: Record<CursorVariant, CursorVariantConfig> = {
  default: {
    width: 8,
    height: 8,
    paddingInline: 0,
    borderRadius: 9999,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: "",
  },
  arrow: {
    width: 56,
    height: 40,
    paddingInline: 16,
    borderRadius: 9999,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: ARROW_SVG,
  },
  view: {
    width: 72,
    height: 40,
    paddingInline: 18,
    borderRadius: 9999,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: "View",
  },
}
