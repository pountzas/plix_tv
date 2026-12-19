const DEFAULT_SUGGESTION = 'Living room TV'
const GENERATED_PREFIX = 'Plix TV'

export function suggestedDeviceName(systemDeviceName: string | null | undefined): string {
  const trimmed = systemDeviceName?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : DEFAULT_SUGGESTION
}

export function resolveOnConfirm(
  userEntered: string | null | undefined,
  fallbackSuggestion: string,
): string {
  const entered = userEntered?.trim() ?? ''
  return entered.length > 0 ? entered : fallbackSuggestion
}

export function resolveOnCancel(
  systemDeviceName: string | null | undefined,
  randomSuffix: string,
): string {
  const trimmed = systemDeviceName?.trim() ?? ''
  return trimmed.length > 0 ? trimmed : `${GENERATED_PREFIX} ${randomSuffix}`
}