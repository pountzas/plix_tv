import React from 'react'

type Child = React.ReactNode

function simple(tag: string) {
  return function SimpleComponent({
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

export const View = simple('View')
export const Text = simple('Text')
export const TextInput = simple('TextInput')
export const Pressable = simple('Pressable')
export const Image = simple('Image')
export const ActivityIndicator = simple('ActivityIndicator')
export const Modal = simple('Modal')
export const ScrollView = simple('ScrollView')
export const Switch = simple('Switch')

export const Alert = {
  alert: (..._args: unknown[]) => undefined,
}

export const FlatList = <T,>({
  data,
  renderItem,
  keyExtractor,
}: {
  data?: T[]
  renderItem: (info: { item: T; index: number }) => React.ReactNode
  keyExtractor?: (item: T, index: number) => string
}) =>
  React.createElement(
  React.Fragment,
  null,
  (data ?? []).map((item, index) =>
    React.createElement(
      React.Fragment,
      { key: keyExtractor ? keyExtractor(item, index) : index },
      renderItem({ item, index }),
    ),
  ),
)

type SectionListSection<T, S> = S & { data: T[] }

export const SectionList = <T, S,>({
  sections,
  renderItem,
  renderSectionHeader,
  keyExtractor,
  ListHeaderComponent,
}: {
  sections?: SectionListSection<T, S>[]
  renderItem: (info: { item: T; section: S }) => React.ReactNode
  renderSectionHeader?: (info: { section: S }) => React.ReactNode
  keyExtractor?: (item: T, index: number) => string
  ListHeaderComponent?: React.ReactNode
}) =>
  React.createElement(
    React.Fragment,
    null,
    ListHeaderComponent,
    (sections ?? []).map((section, sectionIndex) =>
      React.createElement(
        React.Fragment,
        { key: `section-${sectionIndex}` },
        renderSectionHeader?.({ section }),
        section.data.map((item, index) =>
          React.createElement(
            React.Fragment,
            { key: keyExtractor ? keyExtractor(item, index) : `${sectionIndex}-${index}` },
            renderItem({ item, section }),
          ),
        ),
      ),
    ),
  )

export const StyleSheet = {
  create<T extends Record<string, unknown>>(styles: T): T {
    return styles
  },
  hairlineWidth: 1,
}