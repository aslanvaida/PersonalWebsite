import * as THREE from 'three'
import { drawFoliageAtlas, type AnyCanvas } from './atlasDraw'

export type FoliageTextures = { atlas: THREE.Texture; normal: THREE.Texture }

function texture(image: AnyCanvas | ImageBitmap, flipY: boolean, anisotropy: number) {
  const tex = image instanceof ImageBitmap ? new THREE.Texture(image) : new THREE.CanvasTexture(image)
  tex.flipY = flipY
  tex.colorSpace = THREE.NoColorSpace
  tex.generateMipmaps = true
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.anisotropy = anisotropy
  tex.needsUpdate = true
  return tex
}

/** Draws the atlas on the main thread (fallback when workers or OffscreenCanvas are unavailable). */
function drawHere(size: number, anisotropy: number): FoliageTextures {
  const { atlas, normal } = drawFoliageAtlas(size, (s) => {
    const c = document.createElement('canvas')
    c.width = c.height = s
    return c
  })
  return { atlas: texture(atlas, true, anisotropy), normal: texture(normal, true, anisotropy) }
}

/**
 * Leaf atlas and its normal map. Drawn in a Web Worker on OffscreenCanvas
 * (the 2048² drawing and the Sobel pass otherwise block the main thread),
 * returned as ImageBitmaps; falls back to drawing here.
 */
export function loadFoliageAtlas(size = 2048, anisotropy = 4): Promise<FoliageTextures> {
  const canWork =
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof createImageBitmap !== 'undefined' &&
    'getContext' in OffscreenCanvas.prototype
  if (!canWork) return Promise.resolve(drawHere(size, anisotropy))
  return new Promise((resolve) => {
    let worker: Worker
    try {
      worker = new Worker(new URL('./atlas.worker.ts', import.meta.url), { type: 'module' })
    } catch {
      resolve(drawHere(size, anisotropy))
      return
    }
    const fallback = () => {
      worker.terminate()
      resolve(drawHere(size, anisotropy))
    }
    worker.onerror = fallback
    worker.onmessage = (e: MessageEvent<{ atlas?: ImageBitmap; normal?: ImageBitmap; error?: string }>) => {
      const { atlas, normal } = e.data
      if (!atlas || !normal) return fallback()
      worker.terminate()
      // ImageBitmaps were flipped in the worker; WebGL ignores flipY for them.
      resolve({ atlas: texture(atlas, false, anisotropy), normal: texture(normal, false, anisotropy) })
    }
    worker.postMessage({ size })
  })
}
