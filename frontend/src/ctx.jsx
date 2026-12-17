import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { T } from './i18n'
import { IC } from './icons'
import { artSvg } from './art'

const LI = { tg: 0, ru: 1, en: 2 }
const Ctx = createContext(null)
export const useI = () => useContext(Ctx)

const load = (k, d) => { try { return localStorage.getItem(k) || d } catch { return d } }
const save = (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } }

export function Provider({ children }) {
  const [lang, setLang] = useState(load('dk_lang', 'ru'))
  const [theme, setTheme] = useState(load('dk_theme', 'light'))
  const [toastMsg, setToast] = useState(null)
  const timer = useRef()
  useEffect(() => { document.documentElement.dataset.theme = theme; save('dk_theme', theme) }, [theme])
  useEffect(() => { document.documentElement.lang = lang; save('dk_lang', lang) }, [lang])
  const toast = useCallback((msg, bad) => { setToast({ msg, bad }); clearTimeout(timer.current); timer.current = setTimeout(() => setToast(null), 2600) }, [])
  const v = useMemo(() => {
    const li = LI[lang]
    const num = n => { n = Math.round(n * 100) / 100; const [a, b] = String(n).split('.'); return a.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + (b ? '.' + (b + '0').slice(0, 2) : '') }
    return { lang, setLang, theme, setTheme, toast, li, t: k => (T[k] ? T[k][li] : k), num, money: n => num(n) + ' ' + (lang === 'en' ? 'TJS' : 'сом.'), nm: o => o.n[li] }
  }, [lang, theme, toast])
  return <Ctx.Provider value={v}>{children}
    <div className={'toast ' + (toastMsg ? 'show ' : '') + (toastMsg?.bad ? 'bad' : '')} role="status" aria-live="polite">{toastMsg && <><Ic n={toastMsg.bad ? 'alert' : 'check'} s={16} /><span>{toastMsg.msg}</span></>}</div>
  </Ctx.Provider>
}

export const Ic = ({ n, s = 18 }) => <svg className="ic" width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: IC[n] || '' }} />

// Curated real-food photography. Admin-uploaded images always take priority.
const FOOD_PHOTOS = [
  { keys: ['плов','оши палав','pilaf','пилав','ош'], url: 'https://images.unsplash.com/photo-1512058564366-18510be2db19?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['кабоб','шашлык','гриль','kebab','шашлык','шаш'], url: 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['манты','манту','manti','dumpling','пельм'], url: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['самса','samosa','пирож','пирог'], url: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['лагман','угро','лапша','noodle','ramen'], url: 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['шурбо','шӯрбо','суп','soup','борщ'], url: 'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['салат','salad','куртоб','қурутоб'], url: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['десерт','торт','пирожное','чак-чак','cake'], url: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1000&q=85' },
  { keys: ['напит','чай','кофе','сок','drink','tea'], url: 'https://images.unsplash.com/photo-1544787219-7f47ebab4e9b?auto=format&fit=crop&w=1000&q=85' }
]
function realFoodPhoto(dish) {
  const names = [dish.n, dish.name, dish.name_tg, dish.name_ru, dish.name_en]
    .flat().filter(Boolean).join(' ').toLowerCase()
  return FOOD_PHOTOS.find(item => item.keys.some(key => names.includes(key)))?.url || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1000&q=85'
}

/** Show an uploaded or curated real food photograph instead of synthetic plate art. */
export function Art({ dish, cls = '' }) {
  const [k, a, b, c] = dish.art || ['plate', '#E9A93B', '#C2410C', '#FDE68A']
  const imagePath = dish.image || ''
  const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '')
  const photo = imagePath.startsWith('/uploads/')
    ? apiBase + imagePath
    : imagePath || realFoodPhoto(dish)
  if (photo) return <div className={'art photo-art ' + cls} style={{ '--c': a }}>
    <img src={photo} alt={dish.n?.[0] || dish.name_tg || 'Таоми ресторан'} loading="lazy"
      onError={e => { const img = e.currentTarget; if (!img.dataset.fallback) { img.dataset.fallback = '1'; img.src = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=1000&q=85' } else { img.style.opacity = '.0' } }} />
  </div>
  return <div className={'art ' + cls} style={{ '--c': a }} dangerouslySetInnerHTML={{ __html: artSvg(k, a, b, c, dish.id) }} />
}

export function LangSeg() {
  const { lang, setLang, t } = useI()
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return
    const outside = e => {
      if (root.current && !root.current.contains(e.target)) setOpen(false)
    }
    const escape = e => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  const options = [
    { id: 'tg', flag: '🇹🇯', label: 'Тоҷикӣ' },
    { id: 'ru', flag: '🇷🇺', label: 'Русский' },
    { id: 'en', flag: '🇬🇧', label: 'English' }
  ]

  return (
    <div className="lang-picker" ref={root}>
      <button
        type="button"
        className={'lang-globe' + (open ? ' active' : '')}
        onClick={() => setOpen(v => !v)}
        aria-label={t('lang')}
        aria-expanded={open}
        title={t('lang')}
      >
        <span aria-hidden="true">🌐</span>
      </button>
      {open && (
        <div className="lang-menu" role="menu" aria-label={t('lang')}>
          {options.map(option => (
            <button
              type="button"
              role="menuitemradio"
              aria-checked={lang === option.id}
              key={option.id}
              className={'lang-option' + (lang === option.id ? ' selected' : '')}
              onClick={() => {
                setLang(option.id)
                setOpen(false)
              }}
            >
              <span className="lang-flag">{option.flag}</span>
              <span>{option.label}</span>
              {lang === option.id && <span className="lang-check">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
export const ThemeBtn = () => {
  const { theme, setTheme, t } = useI()
  return <button
    type="button"
    className="ibtn theme-single"
    onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
    aria-label={t('theme')}
    title={t('theme')}
  >
    <Ic n={theme === 'dark' ? 'sun' : 'moon'} s={22} />
  </button>
}

export const ST = { free: ['ok', 'st_free'], cook: ['warn', 'st_cook'], ready: ['ready', 'st_ready'], attn: ['bad', 'st_attn'], bill: ['brand', 'st_bill'], dining: ['slate', 'st_dining'] }
export const OST = { new: ['brand', 'o_new'], cooking: ['warn', 'o_cooking'], ready: ['ok', 'o_ready'], served: ['slate', 'o_served'], paid: ['slate', 'o_paid'] }
export function Pill({ st, o }) { const { t } = useI(); const [c, l] = (o ? OST : ST)[st]; return <span className={'pill p-' + c}><i className="dot" />{t(l)}</span> }
export const Empty = ({ i, children }) => <div className="empty"><Ic n={i} s={28} /><p>{children}</p></div>
export const Switch = ({ on, onClick, label }) => <button className={'sw ' + (on ? 'on' : '')} role="switch" aria-checked={!!on} aria-label={label} onClick={onClick}><i /></button>
export const Header = ({ title, sub, children }) => <header className="ph"><div><h1>{title}</h1>{sub && <p>{sub}</p>}</div><div className="ph-r">{children}</div></header>
export function Modal({ title, onClose, foot, cls = '', children }) {
  const { t } = useI()
  useEffect(() => { const h = e => e.key === 'Escape' && onClose(); window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h) }, [onClose])
  return <><div className="modal-back" onClick={onClose} /><div className={'modal anim ' + cls} role="dialog" aria-modal="true" aria-label={title}><div className="modal-h"><h3>{title}</h3><button className="ibtn" onClick={onClose} aria-label={t('close')}><Ic n="x" s={16} /></button></div><div className="modal-b">{children}</div>{foot && <div className="modal-f">{foot}</div>}</div></>
}
export const Stepper = ({ q, onChange, small }) => <div className={'stepper ' + (small ? 'sm' : '')}><button onClick={() => onChange(-1)} aria-label="-"><Ic n="minus" s={14} /></button><b>{q}</b><button onClick={() => onChange(1)} aria-label="+"><Ic n="plus" s={14} /></button></div>

export const fmtMS = ms => { const s = Math.max(0, Math.floor(ms / 1000)); return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0') }
export const sinceCls = ms => ms > 15 * 60000 ? 'bad' : ms > 10 * 60000 ? 'warn' : 'ok'
export const ts = s => new Date(s).getTime()
export function Ago({ at, now }) { const { t } = useI(); const m = Math.floor((now - ts(at)) / 60000); return <>{m < 1 ? t('now') : m + ' ' + t('min')}</> }
export function orderLabel(o, t) {
  if (o.type === 'dine') return `${t('table')} ${o.table} – ${t('dinein')}`
  if (o.table) return `${t('table')} ${o.table} – ${t('takeaway')}`
  return `${o.type === 'delivery' ? t('delivery') : t('takeaway')} · #${o.id}`
}
export const typeIcon = o => o.type === 'dine' ? 'utensils' : o.type === 'delivery' ? 'truck' : 'bag'
export const PAYS = [['cash', 'cash'], ['card', 'card'], ['qr', 'qr'], ['alif', 'phone']]
