export type PlaceholderViewProps = {
  title: string
  message: string
}

export function PlaceholderView({ title, message }: PlaceholderViewProps) {
  return (
    <section className="app-view" aria-label={title}>
      <h1>{title}</h1>
      <p className="placeholder-copy">{message}</p>
    </section>
  )
}