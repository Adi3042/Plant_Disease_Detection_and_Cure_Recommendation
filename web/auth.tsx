import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'

export type Account = { id: string; email: string; profile: Record<string, unknown> }
type AccountState = { account: Account | null; available: boolean; google: boolean }
type AccountContext = AccountState & { loading: boolean; refresh: () => Promise<void> }

const initial: AccountState = { account: null, available: false, google: false }
const context = createContext<AccountContext>({ ...initial, loading: true, async refresh() {} })
const endpoint = '/api/v1/account/'
const broadcastName = 'leaf-lab-account'

export class AccountRequestError extends Error {
  constructor(public readonly status: number) {
    super('Account request failed')
  }
}

export async function accountRequest<T = unknown>(action: string, body?: object, method = 'POST'): Promise<T> {
  const response = await fetch(endpoint + action, {
    method, credentials: 'same-origin',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  })
  if (!response.ok) throw new AccountRequestError(response.status)
  return response.json() as Promise<T>
}

export function accountChanged() {
  if (typeof BroadcastChannel === 'undefined') return
  const channel = new BroadcastChannel(broadcastName)
  channel.postMessage('changed')
  channel.close()
}

export function AccountProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AccountState>(initial)
  const [loading, setLoading] = useState(true)
  const refresh = useCallback(async () => {
    try {
      setState(await accountRequest<AccountState>('session', undefined, 'GET'))
    } catch {
      // Keep an existing session view during an intermittent network failure.
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
    const channel = typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(broadcastName)
    const update = () => void refresh()
    channel?.addEventListener('message', update)
    window.addEventListener('focus', update)
    return () => {
      channel?.close()
      window.removeEventListener('focus', update)
    }
  }, [refresh])

  return <context.Provider value={{ ...state, loading, refresh }}>{children}</context.Provider>
}

export function useAccount() {
  return useContext(context)
}
