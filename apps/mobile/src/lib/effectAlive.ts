/** Tracks whether an async effect should still commit state updates. */
export function createEffectAliveToken() {
  let alive = true
  return {
    isAlive: () => alive,
    dispose: () => {
      alive = false
    },
  }
}