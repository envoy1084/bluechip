import { LogoMark } from "@bluechip/ui/bluechip/logo"
import { Button } from "@bluechip/ui/components/button"
import { Icon } from "@bluechip/ui/icons/icon"
import { cn } from "@bluechip/ui/lib/cn"
import { type ReactNode, useState } from "react"
import { track } from "../../../../lib/analytics.ts"
import { BRAND_BLUE, BRAND_INK, lockupPng, markPng, markSvg, saveFile } from "../../model/brandFiles.ts"

interface LogoFile {
  readonly format: "SVG" | "PNG"
  readonly name: string
  readonly make: () => Promise<Blob>
}

interface LogoAsset {
  readonly title: string
  readonly note: string
  readonly surface: "light" | "blue"
  readonly preview: ReactNode
  readonly files: ReadonlyArray<LogoFile>
}

const svgBlob = (svg: string) => Promise.resolve(new Blob([svg], { type: "image/svg+xml" }))

// The lockup as `Logo` draws it, in the given colors, sized for a tile.
const lockup = (mark: string, word: string) => (
  <span className="inline-flex items-center gap-3" style={{ color: mark }}>
    <LogoMark size={44} className="text-current" />
    <span className="text-[36px] leading-none font-[650] tracking-[-0.045em]" style={{ color: word }}>bluechip</span>
  </span>
)

const ASSETS: ReadonlyArray<LogoAsset> = [
  {
    title: "Lockup",
    note: "The mark and the wordmark, on white or light backgrounds.",
    surface: "light",
    preview: lockup(BRAND_BLUE, BRAND_INK),
    files: [{
      format: "PNG",
      name: "bluechip-lockup.png",
      make: () => lockupPng({ mark: BRAND_BLUE, word: BRAND_INK, background: null })
    }]
  },
  {
    title: "Lockup on blue",
    note: "All white, on bluechip blue.",
    surface: "blue",
    preview: lockup("#fff", "#fff"),
    files: [{
      format: "PNG",
      name: "bluechip-lockup-blue.png",
      make: () => lockupPng({ mark: "#fff", word: "#fff", background: BRAND_BLUE })
    }]
  },
  {
    title: "Mark",
    note: "The rising chip on its own, where the name is already said.",
    surface: "light",
    preview: <LogoMark size={88} />,
    files: [
      { format: "SVG", name: "bluechip-mark.svg", make: () => svgBlob(markSvg(BRAND_BLUE)) },
      { format: "PNG", name: "bluechip-mark.png", make: () => markPng({ color: BRAND_BLUE, background: null }) }
    ]
  },
  {
    title: "Mark on blue",
    note: "The app icon: white on blue, for avatars and tiles.",
    surface: "blue",
    preview: <LogoMark size={88} className="text-white" />,
    files: [
      { format: "SVG", name: "bluechip-mark-white.svg", make: () => svgBlob(markSvg("#fff")) },
      {
        format: "PNG",
        name: "bluechip-icon.png",
        make: () => markPng({ color: "#fff", background: BRAND_BLUE })
      }
    ]
  }
]

/** Every logo file, previewed as it downloads; each format a button that makes the file and saves it. */
export function BrandLogos() {
  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {ASSETS.map((asset) => (
        <li key={asset.title} className="grid overflow-hidden rounded-xl bg-white shadow-e2">
          <div
            className={cn(
              "grid h-[200px] place-items-center",
              asset.surface === "blue" ?
                "bg-[linear-gradient(160deg,var(--color-blue-hi),var(--color-blue)_55%,var(--color-blue-lo))]" :
                "bg-[radial-gradient(ellipse_at_50%_0%,var(--color-blue-50),#fff_70%)] shadow-[inset_0_-1px_0_var(--color-g-100)]"
            )}
          >
            {asset.preview}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
            <span className="grid min-w-0 gap-0.5">
              <b className="text-body font-semibold">{asset.title}</b>
              <span className="text-label text-g-500">{asset.note}</span>
            </span>
            <span className="flex gap-1.5">
              {asset.files.map((file) => <DownloadButton key={file.name} file={file} />)}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}

function DownloadButton({ file }: Readonly<{ file: LogoFile }>) {
  const [making, setMaking] = useState(false)

  return (
    <Button
      variant="secondary"
      size="sm"
      aria-label={`Download ${file.name}`}
      aria-busy={making || undefined}
      onClick={async () => {
        setMaking(true)
        try {
          saveFile(await file.make(), file.name)
          track({ _tag: "brand_file_downloaded", file: file.name })
        } finally {
          setMaking(false)
        }
      }}
    >
      <Icon name="download" size={14} />
      {file.format}
    </Button>
  )
}
