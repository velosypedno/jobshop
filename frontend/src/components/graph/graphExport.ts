import type { Node, Rect } from '@xyflow/react'
import { toPng, toSvg } from 'html-to-image'

export type GraphExportFormat = 'png' | 'svg'

const FALLBACK_NODE_WIDTH = 240
const FALLBACK_NODE_HEIGHT = 140

interface ExportGraphOptions {
  viewportElement: HTMLElement
  nodes: Node[]
  rfBounds?: Rect
  format: GraphExportFormat
  fileNameBase?: string
  hasCycles?: boolean
}

function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return cleaned || 'dag-topology-graph'
}

function computeSafeBounds(nodes: Node[], rfBounds?: Rect): Rect {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity

  for (const node of nodes) {
    const w = node.measured?.width ?? node.width ?? FALLBACK_NODE_WIDTH
    const h = node.measured?.height ?? node.height ?? FALLBACK_NODE_HEIGHT
    minX = Math.min(minX, node.position.x)
    minY = Math.min(minY, node.position.y)
    maxX = Math.max(maxX, node.position.x + w)
    maxY = Math.max(maxY, node.position.y + h)
  }

  if (rfBounds && rfBounds.width > 0 && rfBounds.height > 0) {
    minX = Math.min(minX, rfBounds.x)
    minY = Math.min(minY, rfBounds.y)
    maxX = Math.max(maxX, rfBounds.x + rfBounds.width)
    maxY = Math.max(maxY, rfBounds.y + rfBounds.height)
  }

  return {
    x: minX,
    y: minY,
    width: Math.max(0, maxX - minX),
    height: Math.max(0, maxY - minY),
  }
}

export async function exportGraphImage({
  viewportElement,
  nodes,
  rfBounds,
  format,
  fileNameBase = 'dag-topology-graph',
  hasCycles = false,
}: ExportGraphOptions): Promise<void> {
  if (nodes.length === 0) return

  const bounds = computeSafeBounds(nodes, rfBounds)
  const padX = 80
  const padTop = hasCycles ? 130 : 80
  const padBottom = hasCycles ? 200 : 80

  const minX = bounds.x - padX
  const minY = bounds.y - padTop
  const imageWidth = Math.ceil(bounds.width + padX * 2)
  const imageHeight = Math.ceil(bounds.height + padTop + padBottom)

  const commonStyle: Partial<CSSStyleDeclaration> = {
    width: `${imageWidth}px`,
    height: `${imageHeight}px`,
    transformOrigin: '0 0',
    transform: `translate(${-minX}px, ${-minY}px) scale(1)`,
    backgroundColor: 'transparent',
  }

  let dataUrl: string
  if (format === 'svg') {
    const rawSvgDataUrl = await toSvg(viewportElement, {
      width: imageWidth,
      height: imageHeight,
      cacheBust: true,
      style: commonStyle,
    })
    // Inject a full-bleed background rect so the SVG has uniform background everywhere.
    const prefix = 'data:image/svg+xml;charset=utf-8,'
    if (rawSvgDataUrl.startsWith(prefix)) {
      const decoded = decodeURIComponent(rawSvgDataUrl.slice(prefix.length))
      const withBg = decoded.replace(
        /<foreignObject/,
        `<rect width="100%" height="100%" fill="#f8f9fa"/><foreignObject`,
      )
      dataUrl = prefix + encodeURIComponent(withBg)
    } else {
      dataUrl = rawSvgDataUrl
    }
  } else {
    dataUrl = await toPng(viewportElement, {
      backgroundColor: '#f8f9fa',
      width: imageWidth,
      height: imageHeight,
      pixelRatio: 3,
      cacheBust: true,
      style: commonStyle,
    })
  }

  const link = document.createElement('a')
  link.download = `${sanitizeFileName(fileNameBase)}.${format}`
  link.href = dataUrl
  link.click()
}
