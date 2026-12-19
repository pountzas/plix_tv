import 'core-js/stable'

/** Chrome 53 lacks these APIs; provide minimal stubs for scaffold code paths. */
export function installRuntimePolyfills(): void {
  if (typeof globalThis.AbortController === 'undefined') {
    class AbortSignalPoly {
      aborted = false
      onabort: ((this: AbortSignal, ev: Event) => void) | null = null
      private abortListeners: Array<(ev: Event) => void> = []

      addEventListener(
        type: string,
        listener: (ev: Event) => void,
        _options?: unknown,
      ): void {
        if (type === 'abort') {
          this.abortListeners.push(listener)
        }
      }

      removeEventListener(type: string, listener: (ev: Event) => void): void {
        if (type === 'abort') {
          this.abortListeners = this.abortListeners.filter((l) => l !== listener)
        }
      }

      dispatchAbort(): void {
        if (this.aborted) {
          return
        }
        this.aborted = true
        const event = new Event('abort')
        this.onabort?.call(this as unknown as AbortSignal, event)
        for (const listener of this.abortListeners) {
          listener(event)
        }
      }
    }
    class AbortControllerPoly {
      signal = new AbortSignalPoly()
      abort(): void {
        this.signal.dispatchAbort()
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