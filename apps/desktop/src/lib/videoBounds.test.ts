import { describe, expect, it } from 'vitest'
import { layoutRectToPhysicalBounds } from './videoBounds'

describe('layoutRectToPhysicalBounds', () => {
  it('converts css pixels to physical pixels using the window scale factor', () => {
    expect(
      layoutRectToPhysicalBounds(
        { left: 10, top: 20, width: 400, height: 225 },
        1.5,
      ),
    ).toEqual({ x: 15, y: 30, width: 600, height: 338 })
  })
})