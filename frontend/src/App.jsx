import { useEffect, useRef, useState } from 'react'
import { api, connectLive, getToken, setToken } from './api'
import { Ic, LangSeg, ThemeBtn, useI } from './ctx'
import Admin from './portals/Admin'
import Cashier from './portals/Cashier'
import Chef from './portals/Chef'
import Waiter from './portals/Waiter'
import Customer from './portals/Customer'

const PORTALS = { admin: [Admin, 'chart'], cashier: [Cashier, 'cash'], chef: [Chef, 'flame'], waiter: [Waiter, 'bell'] }

function Login({ onDone }) {
  const { t } = useI()
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  const go = async e => {
    e.preventDefault(); setBusy(true); setErr('')
    try { const r = await api('/api/auth/login', { method: 'POST', body: { username: u, password: p } }); setToken(r.token); onDone(r.user) }
    catch { setErr(t('bad_login')) } finally { setBusy(false) }
  }
  return <div className="login-wrap"><form className="card login" onSubmit={go}>
    <span className="mark lg"><Ic n="utensils" s={20} /></span>
    <h1>{t('login_title')}</h1>
    <label className="field"><span>{t('username')}</span><input value={u} onChange={e => setU(e.target.value)} autoComplete="username" autoFocus required /></label>
    <label className="field"><span>{t('password')}</span><input type="password" value={p} onChange={e => setP(e.target.value)} autoComplete="current-password" required /></label>
    {err && <div className="tk-note"><Ic n="alert" s={16} /><span>{err}</span></div>}
    <button className="btn btn-primary btn-lg block" disabled={busy}>{t('sign_in')}</button>
    <a className="muted c" href="/">← {t('role_customer')}</a>
  </form></div>
}

function Staff() {
  const { t } = useI()
  const [user, setUser] = useState(null); const [ready, setReady] = useState(!getToken()); const [view, setView] = useState(null)
  const bar = useRef()
  useEffect(() => { if (getToken()) api('/api/auth/me').then(setUser).catch(() => setToken(null)).finally(() => setReady(true)) }, [])
  useEffect(() => { const h = () => { setToken(null); setUser(null) }; window.addEventListener('dk-logout', h); return () => window.removeEventListener('dk-logout', h) }, [])
  useEffect(() => connectLive(), [])
  useEffect(() => {
    const set = () => bar.current && document.documentElement.style.setProperty('--bar-h', bar.current.offsetHeight + 22 + 'px')
    set(); window.addEventListener('resize', set); return () => window.removeEventListener('resize', set)
  })
  if (!ready) return null
  if (!user) return <Login onDone={u => { setUser(u); setView(null) }} />
  const cur = view || user.role, [Portal] = PORTALS[cur]
  return <>
    <div id="bar" ref={bar}>
      <div className="brand"><span className="mark"><Ic n="utensils" s={16} /></span><span className="bname"><b>Дастархон</b><small>{user.name || user.username} · {t('role_' + user.role)}</small></span></div>
      <nav className="roles">{user.role === 'admin' && Object.entries(PORTALS).map(([r, [, i]]) => <button key={r} className={'rbtn ' + (cur === r ? 'on' : '')} onClick={() => setView(r)}><Ic n={i} s={16} /><span>{t('role_' + r)}</span></button>)}</nav>
      <div className="bar-end"><LangSeg /><ThemeBtn /><button className="btn btn-ghost btn-sm" onClick={() => { setToken(null); setUser(null) }}>{t('logout')}</button></div>
    </div>
    <main id="app"><Portal user={user} /></main>
  </>
}

export default function App() {
  const path = location.pathname.replace(/\/+$/, '') || '/'
  const staff = path === '/staff' || path === '/admin'
  useEffect(() => {
    document.documentElement.style.setProperty('--bar-h', staff ? '84px' : '16px')
    // Keep the old /admin address working, but move staff sign-in to /staff.
    if (path === '/admin') history.replaceState(null, '', '/staff')
  }, [staff, path])
  return staff ? <Staff /> : <Customer />
}
