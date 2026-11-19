export type PhysicalBounds = {
  x: number
  y: number
  width: number
  height: number
}

export type LayoutRect = {
  left: number
  top: number
  width: number
  height: number
}

export function layoutRectToPhysicalBounds(
  rect: LayoutRect,
  scaleFactor: number,
): PhysicalBounds {
  return {
    x: Math.round(rect.left * scaleFactor),
    y: Math.round(rect.top * scaleFactor),
    width: Math.max(1, Math.round(rect.width * scaleFactor)),
    height: Math.max(1, Math.round(rect.height * scaleFactor)),
  }
}