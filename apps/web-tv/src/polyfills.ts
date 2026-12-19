import 'core-js/stable'

/** Chrome 53 lacks these APIs; provide minimal stubs for scaffold code paths. */
export function installRuntimePolyfills(): void {
  if (typeof globalThis.AbortController === 'undefined') {
    class AbortSignalPoly {
      aborted = false
      onabort: ((this: AbortSignal, ev: Event) => void) | null = null
    }
    class AbortControllerPoly {
      signal = new AbortSignalPoly()
      abort(): void {
        this.signal.aborted = true
      }
    }
    // @ts-expect-error Chrome 53 polyfill
    globalThis.AbortController = AbortControllerPoly
    // @ts-expect-error Chrome 53 polyfill
    globalThis.AbortSignal = AbortSignalPoly
  }

  if (typeof globalThis.ResizeObserver === 'undefined') {
    class ResizeObserverPoly {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    globalThis.ResizeObserver = ResizeObserverPoly
  }
}