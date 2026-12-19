import type { PlatformStorage, SecureFetchInit } from '../../platform/types'
import { SettingsScreen } from './SettingsScreen'
import { useSettingsScreen } from './useSettingsScreen'

export type SettingsRouteProps = {
  serverUrl: string
  token: string
  secureFetch: (init: SecureFetchInit) => Promise<Response>
  storage: PlatformStorage
  appVersion: string
  onBack: () => void
  onUnpaired: () => void
}

export function SettingsRoute(props: SettingsRouteProps) {
  const state = useSettingsScreen({
    serverUrl: props.serverUrl,
    token: props.token,
    secureFetch: props.secureFetch,
    storage: props.storage,
    appVersion: props.appVersion,
    onUnpaired: props.onUnpaired,
  })

  return (
    <SettingsScreen
      content={state.content}
      playbackSummary={state.playbackSummary}
      category={state.category}
      onCategoryChange={state.setCategory}
      unpairBusy={state.unpairBusy}
      unpairServerError={state.unpairServerError}
      unpairMessage={state.unpairMessage}
      onBack={props.onBack}
      onUnpair={() => {
        void state.onUnpair()
      }}
      onForgetOnThisTv={state.onForgetOnThisTv}
    />
  )
}