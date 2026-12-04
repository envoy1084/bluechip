/* Painting an agent's butterfly on a canvas; its pixels come from the domain's art, shared with the server's images. */
import { BUTTERFLY_HEIGHT, BUTTERFLY_WIDTH, butterflyPixels } from "@bluechip/domain/art/Butterfly"

/** Paint the butterfly at one canvas pixel per grid cell; scale it up in CSS with `image-rendering: pixelated`. */
export const paintButterfly = (canvas: HTMLCanvasElement, id: string): void => {
  canvas.width = BUTTERFLY_WIDTH
  canvas.height = BUTTERFLY_HEIGHT
  const ctx = canvas.getContext("2d")
  if (!ctx) return
  ctx.clearRect(0, 0, BUTTERFLY_WIDTH, BUTTERFLY_HEIGHT)
  for (const pixel of butterflyPixels(id)) {
    ctx.fillStyle = pixel.color
    ctx.fillRect(pixel.x, pixel.y, 1, 1)
  }
}
