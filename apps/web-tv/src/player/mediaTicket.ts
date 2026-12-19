export function appendAccessTicket(url: string, ticket: string): string {
  const parsed = new URL(url)
  parsed.searchParams.set('accessTicket', ticket)
  return parsed.toString()
}

export function withAccessTicketQuery(url: string, ticket: string | null): string {
  if (!ticket) {
    return url
  }
  const parsed = new URL(url)
  if (!parsed.searchParams.has('accessTicket')) {
    parsed.searchParams.set('accessTicket', ticket)
  }
  return parsed.toString()
}