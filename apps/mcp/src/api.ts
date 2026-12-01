/** The Notecyclopedia API, read with a personal access token. */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message)
  }
}

export interface Api {
  /** GET `/api{path}` with the query (undefined values left out); throws an ApiError the user can act on. */
  get<T>(path: string, query?: Record<string, string | number | undefined>): Promise<T>
}

export function createApi(opts: { baseUrl: string; token: string; fetch?: typeof fetch }): Api {
  const doFetch = opts.fetch ?? fetch
  const base = opts.baseUrl.replace(/\/+$/, '')
  return {
    async get<T>(path: string, query: Record<string, string | number | undefined> = {}) {
      const params = new URLSearchParams()
      for (const [key, value] of Object.entries(query))
        if (value !== undefined) params.set(key, String(value))
      const url = `${base}/api${path}${params.size ? `?${params}` : ''}`
      let response: Response
      try {
        response = await doFetch(url, { headers: { authorization: `Bearer ${opts.token}` } })
      } catch {
        throw new ApiError(0, `Could not reach Notecyclopedia at ${base}. Is the app running?`)
      }
      if (response.ok) return (await response.json()) as T
      const body = (await response.json().catch(() => null)) as { error?: string } | null
      if (response.status === 401)
        throw new ApiError(
          401,
          'Notecyclopedia refused the token (revoked or mistyped). Make a new one under Profile → Access tokens.',
        )
      throw new ApiError(response.status, body?.error ?? `Notecyclopedia answered ${response.status}.`)
    },
  }
}
