// Motion is recorded from its canvas with the browser's own MediaRecorder: MP4 (H.264) where the browser writes it
// (Chrome, Safari), else WebM (Firefox).

const TYPES = [
  ["video/mp4;codecs=avc1.42E01E", "mp4"],
  ["video/mp4", "mp4"],
  ["video/webm;codecs=vp9", "webm"],
  ["video/webm", "webm"]
] as const

/** The video format this browser records, if any. */
export const videoFormat = () =>
  typeof MediaRecorder === "undefined" ?
    undefined :
    TYPES.map(([type, extension]) => ({ type, extension })).find(({ type }) => MediaRecorder.isTypeSupported(type))

const even = (pixels: number) => Math.max(2, Math.floor(pixels / 2) * 2)

// Small canvases (the seal is 136 px) are scaled by a whole number until the video's longer side reaches this.
const VIDEO_SIDE = 1080

/**
 * Records `seconds` of `source` at 60 frames a second. Each frame is copied onto an opaque canvas first: the art is
 * drawn on transparent canvases, which a video would show on black, and H.264 needs even sides.
 */
export const recordCanvas = (
  source: HTMLCanvasElement,
  { seconds, background }: { readonly seconds: number; readonly background: string }
) => {
  const format = videoFormat()
  if (format === undefined) return Promise.reject(new Error("This browser can't record video"))

  const scale = Math.min(4, Math.max(1, Math.floor(VIDEO_SIDE / Math.max(source.width, source.height))))
  const frame = document.createElement("canvas")
  frame.width = even(source.width * scale)
  frame.height = even(source.height * scale)
  const context = frame.getContext("2d")
  if (context === null) return Promise.reject(new Error("No canvas"))
  context.imageSmoothingEnabled = false

  let drawing = 0
  const draw = () => {
    context.fillStyle = background
    context.fillRect(0, 0, frame.width, frame.height)
    context.drawImage(source, 0, 0, frame.width, frame.height)
    drawing = requestAnimationFrame(draw)
  }
  draw()

  const stream = frame.captureStream(60)
  const recorder = new MediaRecorder(stream, { mimeType: format.type, videoBitsPerSecond: 12_000_000 })
  const chunks: Array<Blob> = []
  recorder.ondataavailable = (event) => chunks.push(event.data)

  return new Promise<{ readonly blob: Blob; readonly extension: string }>((resolve, reject) => {
    recorder.onstop = () => {
      cancelAnimationFrame(drawing)
      stream.getTracks().forEach((track) => track.stop())
      resolve({ blob: new Blob(chunks, { type: format.type.split(";")[0] }), extension: format.extension })
    }
    recorder.onerror = () => {
      cancelAnimationFrame(drawing)
      reject(new Error("The recording failed"))
    }
    recorder.start()
    setTimeout(() => recorder.stop(), seconds * 1000)
  })
}
