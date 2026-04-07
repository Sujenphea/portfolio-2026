import { cn } from "./utils"

export const textDisplayLg = cn("text-[40px] leading-[1] font-medium tracking-[0] lg:text-[60px] xl:text-[100px]")
export const textDisplayMd = cn("text-[32px] leading-[normal] font-medium tracking-[0] lg:text-[36px] xl:text-[40px]")
export const textHeadingLg = cn("font-heading text-[28px] leading-[normal] font-normal lg:text-[32px] xl:text-[36px]")
export const textSubtitle =
  "font-mono text-[14px] xl:text-base leading-[normal] font-normal tracking-[0] whitespace-nowrap text-neutral-700"
export const textSubheadingLg = cn("text-[20px] leading-[normal] font-normal tracking-[0] text-neutral-800 xl:text-[24px]")
export const textDesc = cn("text-[18px] leading-[normal] font-normal tracking-[0] text-neutral-800 xl:text-[20px]")
export const textDescSm = cn("text-base leading-[normal] font-normal tracking-[0] text-neutral-800")

export const sectionCSS = cn("relative", "px-5 lg:px-10 xl:px-16")
export const sectionInnerCSS = cn("relative", "mx-auto w-full max-w-[1536px]")
