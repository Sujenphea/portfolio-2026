export type CursorVariant = "default" | "arrow" | "view" | "fill"

export type CursorVariantConfig = {
  width: number // px
  height: number // px
  paddingInline: number // px
  borderRadius: number // px (use a large value for pill)
  background: string // CSS var()
  color: string // CSS var()
  labelHtml: string // innerHTML for [data-cursor-label]
}

const ARROW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-up-right-icon lucide-arrow-up-right"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>`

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
  fill: {
    width: 0,
    height: 0,
    paddingInline: 0,
    borderRadius: 0,
    background: "var(--color-contentColor)",
    color: "var(--color-bgColor)",
    labelHtml: "",
  },
}
