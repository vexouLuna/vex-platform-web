/** What a `fetch` option takes. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/** The browser's fetch, looked up on each call (so a test or a polyfill that replaces it is honoured) and unbound-safe. */
export const defaultFetch: Fetch = (input, init) => globalThis.fetch(input, init)

/** A public JSON read: null when it fails in any way but an abort, which is rethrown. */
export async function getJson<T>(fetcher: Fetch, url: string, init: RequestInit): Promise<T | null> {
  try {
    const res = await fetcher(url, init)
    return res.ok ? ((await res.json()) as T) : null
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    return null
  }
}
