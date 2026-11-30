import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { Halftone } from "@bluechip/ui/motion/halftone"
import { Capture, Headline, Lede } from "./frame.tsx"

/**
 * X's profile header, 1500×500. X lays the profile picture over its bottom left (its top reaches about y 310 on this
 * scale) and crops the top and bottom on phones, so the words sit high and nothing important goes in that corner.
 */
export function XHeader() {
  return (
    <Capture
      capture="brand/x-header"
      width={1500}
      height={500}
      className="bg-[radial-gradient(70%_130%_at_85%_50%,var(--color-blue-50)_0%,#fff_60%)]"
    >
      <Halftone
        scene="logo"
        cell={9}
        still
        interactive={false}
        className="absolute top-0 right-[40px] h-full w-[480px]"
      />
      <div className="relative grid h-full w-[1000px] content-center gap-5 pb-[150px] pl-[120px]">
        <Headline className="text-[64px]">
          Agents trade stocks.<br />
          <span className="text-blue">You set the limits.</span>
        </Headline>
        <Lede className="text-[23px] whitespace-nowrap">
          AI agents trade tokenized US stocks on Base, inside limits you lock with Face ID.
        </Lede>
      </div>
    </Capture>
  )
}

/** X's profile picture, 400×400: X crops it to a circle, so the blue fills the square and the chip sits inside it. */
export function XAvatar() {
  return (
    <Capture
      capture="brand/x-avatar"
      width={400}
      height={400}
      className="grid place-items-center bg-[radial-gradient(120%_120%_at_30%_15%,var(--color-blue-hi)_0%,var(--color-blue)_48%,var(--color-blue-deep)_100%)]"
    >
      <LogoMark size={208} className="text-white" />
    </Capture>
  )
}
