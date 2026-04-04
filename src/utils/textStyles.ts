import { cn } from "./utils"

export const textHeadingLg = cn("font-heading text-[28px] leading-[normal] font-normal xl:text-[36px]")
export const headingSectionMd = cn(
  "font-heading text-[24px] leading-[100%] font-medium lg:text-[32px] xl:text-[40px]",
  "text-left"
)
export const headingSectionSm = cn(
  "font-heading text-grey-700 text-[20px] leading-[120%] font-medium lg:text-[24px] xl:text-[28px]"
)
export const textSubtitle =
  "font-mono text-[14px] xl:text-base leading-[normal] font-normal tracking-[0] whitespace-nowrap text-neutral-700"
export const textDescSm = cn("max-w-[25em]", "text-base leading-[normal] font-normal tracking-[0] text-neutral-800")
export const textDesc = cn("text-[18px] leading-[normal] font-normal tracking-[0] text-neutral-800 xl:text-[20px]")

export const sectionCSS = cn("relative", "px-5 lg:px-10 xl:px-16")
export const sectionInnerCSS = cn("relative", "mx-auto w-full max-w-[1536px]")
