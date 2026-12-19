// fallow-ignore-file unused-export, duplicate-export-alias -- vitest alias; TabBar imports default and named Svg helpers
import React from 'react'

type Child = React.ReactNode

function simple(tag: string) {
  return function SimpleSvgComponent({
    children,
    testID,
    ...props
  }: {
    children?: Child
    testID?: string
    [key: string]: unknown
  }) {
    return React.createElement(
      tag,
      { ...props, 'data-testid': testID },
      children,
    )
  }
}

const Svg = simple('svg')
const Path = simple('path')
const Circle = simple('circle')
const Rect = simple('rect')

export default Svg
export { Svg, Path, Circle, Rect }