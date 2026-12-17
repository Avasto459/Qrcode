import { useCallback, useEffect, useState } from 'react'

const API_BASE = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')

export const getToken = () => {
  try { return localStorage.getItem('dk_token') } catch { return null }
}

export const setToken = t => {
  try {
    t ? localStorage.setItem('dk_token', t) : localStorage.removeItem('dk_token')
  } catch { /* private mode */ }
}

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = {}
  const tok = getToken()
  if (tok) headers.Authorization = 'Bearer ' + tok
  if (body) headers['Content-Type'] = 'application/json'

  const r = await fetch(API_BASE + path, {
    method,
    headers,
    body: form || (body ? JSON.stringify(body) : undefined)
  })

  if (!r.ok) {
    let msg = r.statusText
    try {
      const j = await r.json()
      msg = typeof j.detail === 'string' ? j.detail : JSON.stringify(j.detail)
    } catch { /* not json */ }
    if (r.status === 401 && tok) window.dispatchEvent(new Event('dk-logout'))
    throw new Error(msg)
  }
  return r.json()
}

export function useApi(path, { enabled = true, poll = 20000 } = {}) {
  const [data, setData] = useState(null)
  const [err, setErr] = useState(null)
  const load = useCallback(
    () => api(path).then(d => { setData(d); setErr(null) }).catch(setErr),
    [path]
  )

  useEffect(() => {
    if (!enabled) return
    setData(null)
    load()
    window.addEventListener('dk-live', load)
    const i = setInterval(load, poll)
    return () => {
      window.removeEventListener('dk-live', load)
      clearInterval(i)
    }
  }, [load, enabled, poll])

  return [data, load, err]
}

export function connectLive() {
  let ws, stop = false
  const open = () => {
    const wsBase = API_BASE
      ? API_BASE.replace(/^http/, 'ws')
      : (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host

    ws = new WebSocket(wsBase + '/ws')
    ws.onmessage = () => window.dispatchEvent(new Event('dk-live'))
    ws.onclose = () => { if (!stop) setTimeout(open, 2000) }
  }
  open()
  return () => {
    stop = true
    ws && ws.close()
  }
}

export function useNow(ms = 1000) {
  const [n, setN] = useState(Date.now())
  useEffect(() => {
    const i = setInterval(() => setN(Date.now()), ms)
    return () => clearInterval(i)
  }, [ms])
  return n
}
