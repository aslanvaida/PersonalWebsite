/// <reference lib="webworker" />
/**
 * Draws the foliage atlas off the main thread on OffscreenCanvas and sends
 * both images back as transferable ImageBitmaps (flipped to match three.js
 * CanvasTexture's default flipY, alpha left unpremultiplied).
 */
import { drawFoliageAtlas } from './atlasDraw'

self.onmessage = async (e: MessageEvent<{ size: number }>) => {
  try {
    const { atlas, normal } = drawFoliageAtlas(e.data.size, (s) => new OffscreenCanvas(s, s))
    const opts: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'none' }
    const [a, n] = await Promise.all([createImageBitmap(atlas, opts), createImageBitmap(normal, opts)])
    ;(self as unknown as Worker).postMessage({ atlas: a, normal: n }, [a, n])
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ error: String(err) })
  }
}
