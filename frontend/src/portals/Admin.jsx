import { useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { api, useApi } from '../api'
import { Art, Empty, Header, Ic, Modal, Pill, Switch, useI } from '../ctx'

const niceMax = m => { const p = 10 ** Math.floor(Math.log10(m || 1)), s = p / 2; return Math.ceil(m / s) * s || 1 }
const kfmt = v => v >= 1000 ? Math.round(v / 100) / 10 + 'k' : String(Math.round(v))

function Chart({ series, label }) {
  const { money } = useI()
  const [hi, setHi] = useState(null); const box = useRef()
  const W = 640, H = 250, L = 44, R = 26, Tp = 16, B = 28, n = series.length, mx = niceMax(Math.max(...series.map(s => s.value), 1) * 1.02)
  const xs = series.map((_, i) => L + (W - L - R) * i / Math.max(1, n - 1)), ys = series.map(s => Tp + (H - Tp - B) * (1 - s.value / mx))
  const line = xs.map((x, i) => (i ? 'L' : 'M') + x.toFixed(1) + ' ' + ys[i].toFixed(1)).join('')
  const step = Math.ceil(n / 7)
  const move = e => { const r = box.current.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W; setHi(Math.max(0, Math.min(n - 1, Math.round((px - xs[0]) / ((xs[n - 1] - xs[0]) / Math.max(1, n - 1)))))) }
  return <div className="chart-scroll"><div className="chart" ref={box} onPointerMove={move} onPointerLeave={() => setHi(null)}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}><defs><linearGradient id="ar" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#821EBE" stopOpacity=".28" /><stop offset="1" stopColor="#AF00BC" stopOpacity="0" /></linearGradient><linearGradient id="ln" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#821EBE" /><stop offset="1" stopColor="#AF00BC" /></linearGradient></defs>
      {[0, 1, 2, 3, 4].map(k => { const y = Tp + (H - Tp - B) * (1 - k / 4); return <g key={k}><line x1={L} x2={W - R} y1={y} y2={y} className="gl" /><text x={L - 8} y={y + 4} textAnchor="end" className="ax">{kfmt(mx * k / 4)}</text></g> })}
      {series.map((s, i) => i % step === 0 && <text key={i} x={xs[i]} y={H - 8} textAnchor="middle" className="ax">{s.label}</text>)}
      <path d={line + `L${xs[n - 1]} ${H - B}L${xs[0]} ${H - B}Z`} fill="url(#ar)" /><path d={line} fill="none" stroke="url(#ln)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={xs[n - 1]} cy={ys[n - 1]} r="5" fill="#AF00BC" stroke="var(--surface)" strokeWidth="2.5" />
      {hi != null && <><line x1={xs[hi]} x2={xs[hi]} y1={Tp} y2={H - B} className="guide" /><circle cx={xs[hi]} cy={ys[hi]} r="5.5" fill="var(--surface)" stroke="#821EBE" strokeWidth="3" /></>}
    </svg>
    {hi != null && <div className="tip" style={{ opacity: 1, left: xs[hi] / W * 100 + '%', top: ys[hi] / H * 100 + '%', marginTop: -10 }}><small>{series[hi].label}</small><b>{money(series[hi].value)}</b></div>}
  </div></div>
}

function Analytics() {
  const { t, money, nm } = useI()
  const [range, setRange] = useState('week'); const [s] = useApi('/api/admin/stats?range=' + range)
  if (!s) return <p className="muted">{t('loading')}</p>
  const chans = [['dine', t('dinein')], ['take', t('takeaway')], ['delivery', t('delivery')]], ctot = Object.values(s.channels).reduce((a, b) => a + b, 0) || 1
  const mtot = Object.values(s.methods).reduce((a, b) => a + b, 0) || 1, cols = ['#821EBE', '#D946EF', '#CBD5E1'], R = 40, C = 2 * Math.PI * R
  let off = 0
  const K = ({ i, l, v, sub }) => <div className="card kpi"><div className="kpi-top"><span className="kchip"><Ic n={i} /></span><span className="kl">{l}</span></div><div className="kv">{v}</div><div className="kbot"><span className="delta flat">{sub}</span></div></div>
  const topMax = s.top[0]?.qty || 1
  return <>
    <Header title={t('nav_analytics')} sub={t('today_sub')}><div className="seg">{['today', 'week', 'month'].map(r => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{t('r_' + r)}</button>)}</div></Header>
    <section className="kpis"><K i="cash" l={t('k_rev')} v={money(s.revenue)} sub={t('r_' + range)} /><K i="receipt" l={t('k_orders')} v={s.active_orders} sub={t('live')} /><K i="users" l={t('k_waiters')} v={s.waiters} sub={t('on_shift')} /><K i="grid" l={t('k_tables')} v={<>{s.active_tables} <small>/ {s.tables}</small></>} sub={Math.round(s.active_tables / s.tables * 100) + '% ' + t('occupied')} /></section>
    <section className="g-main"><div className="card pad"><div className="card-h"><div><h3>{t('revenue')}</h3><p className="sub">{t('r_' + range)}</p></div><div className="big">{money(s.revenue)}</div></div><Chart series={s.series} label={t('revenue')} /></div>
      <div className="card pad"><div className="card-h"><h3>{t('top_dishes')}</h3></div>{s.top.length ? <ol className="top">{s.top.map((d, i) => <li key={d.dish_id}><span className="rk">{i + 1}</span><div className="tt"><b>{nm(d)}</b><div className="bar"><i style={{ width: d.qty / topMax * 100 + '%' }} /></div></div><span className="tc">{d.qty}</span></li>)}</ol> : <Empty i="chart">{t('nothing')}</Empty>}</div></section>
    <section className="g-3">
      <div className="card pad"><div className="card-h"><h3>{t('channels')}</h3></div><div className="dn-wrap"><svg className="donut" viewBox="0 0 100 100"><circle cx="50" cy="50" r={R} fill="none" stroke="var(--line)" strokeWidth="14" />{chans.map(([k], i) => { const len = C * s.channels[k] / ctot, e = <circle key={k} cx="50" cy="50" r={R} fill="none" stroke={cols[i]} strokeWidth="14" strokeDasharray={`${Math.max(0, len - 2)} ${C - len + 2}`} strokeDashoffset={-off} transform="rotate(-90 50 50)" />; off += len; return e })}<text x="50" y="48" textAnchor="middle" className="dn">{ctot}</text><text x="50" y="61" textAnchor="middle" className="dl">{t('orders')}</text></svg>
        <ul className="legend">{chans.map(([k, l], i) => <li key={k}><i style={{ background: cols[i] }} />{l}<b>{Math.round(s.channels[k] / ctot * 100)}%</b></li>)}</ul></div></div>
      <div className="card pad"><div className="card-h"><h3>{t('pay_methods')}</h3></div><ul className="pm">{['cash', 'card', 'qr', 'alif'].map(k => { const v = Math.round((s.methods[k] || 0) / mtot * 100); return <li key={k}><span>{t('pm_' + k)}</span><div className="bar"><i style={{ width: v + '%' }} /></div><b>{v}%</b></li> })}</ul></div>
    </section></>
}

const qrUrl = n => `${location.origin}/?t=${n}`
function QrCard({ n, small }) {
  const { t } = useI()
  return <div className={'qrcard ' + (small ? 'sm' : '')}><div className="qc-top"><span className="mark"><Ic n="utensils" s={small ? 12 : 16} /></span><b>Дастархон</b></div><div className="qc-qr"><QRCodeSVG value={qrUrl(n)} size={256} level="M" fgColor="#6B16A0" bgColor="#ffffff" style={{ width: '100%', height: 'auto', display: 'block' }} /></div><div className="qc-t">{t('scan_order')}</div><div className="qc-n">{t('table')} {n}</div><div className="qc-u">{location.host}/?t={n}</div></div>
}

function Tables() {
  const { t, toast } = useI()
  const [tables, reload] = useApi('/api/admin/tables'); const [sel, setSel] = useState(1); const [modal, setModal] = useState(null)
  if (!tables) return <p className="muted">{t('loading')}</p>
  const tb = tables.find(x => x.number === sel) || tables[0]
  const upd = patch => api(`/api/admin/tables/${tb.number}`, { method: 'PUT', body: { seats: tb.seats, zone: tb.zone, ...patch } }).then(reload)
  return <>
    <Header title={t('nav_tables')} sub={`${tables.length} ${t('tables_lc')}`}><button className="btn btn-primary" onClick={() => setModal('all')}><Ic n="qr" s={16} />{t('gen_all')}</button></Header>
    <section className="g-tq"><div className="card pad"><div className="card-h"><h3>{t('hall_plan')}</h3><div className="legend-row">{['free', 'cook', 'ready', 'attn', 'bill'].map(k => <Pill key={k} st={k} />)}</div></div>
      <div className="tgrid">{tables.map(x => <button key={x.number} className={`tt s-${x.status} ${tb.number === x.number ? 'sel' : ''}`} onClick={() => setSel(x.number)} aria-pressed={tb.number === x.number}><span className="tn">{x.number}</span><span className="ts"><Ic n="users" s={12} /> {x.seats}</span><span className="tz">{t('z_' + x.zone)}</span><i className="sd" /></button>)}
        <button className="tt add" onClick={() => tables.length >= 40 ? toast(t('max_tables'), true) : api('/api/admin/tables', { method: 'POST', body: { seats: 4, zone: 'hall' } }).then(r => { reload(); setSel(r.number) })}><Ic n="plus" s={20} /><span className="tz">{t('add_table')}</span></button></div></div>
      <aside className="card pad qrside"><div className="card-h"><h3>{t('qr_preview')}</h3><Pill st={tb.status} /></div><div className="qr-stage"><QrCard n={tb.number} /></div>
        <div className="form-r"><label>{t('seats')}</label><div className="stepper"><button onClick={() => upd({ seats: Math.max(1, tb.seats - 1) })} aria-label="-"><Ic n="minus" s={14} /></button><b>{tb.seats}</b><button onClick={() => upd({ seats: Math.min(20, tb.seats + 1) })} aria-label="+"><Ic n="plus" s={14} /></button></div></div>
        <div className="form-r"><label>{t('zone')}</label><div className="seg sm">{['hall', 'terrace', 'vip'].map(z => <button key={z} className={tb.zone === z ? 'on' : ''} onClick={() => upd({ zone: z })}>{t('z_' + z)}</button>)}</div></div>
        <button className="btn btn-primary btn-lg block" onClick={() => setModal(tb.number)}><Ic n="printer" s={18} />{t('gen_qr')}</button>
        <div className="row2"><button className="btn btn-ghost" onClick={() => navigator.clipboard?.writeText(qrUrl(tb.number)).then(() => toast(t('copied')), () => toast(qrUrl(tb.number)))}><Ic n="link" s={16} />{t('copy_link')}</button></div></aside></section>
    {modal && <Modal cls={modal === 'all' ? 'wide' : ''} title={modal === 'all' ? t('gen_all') : `${t('print_preview')} · ${t('table')} ${modal}`} onClose={() => setModal(null)} foot={<><button className="btn btn-ghost" onClick={() => setModal(null)}>{t('close')}</button><button className="btn btn-primary" onClick={() => window.print()}><Ic n="printer" s={16} />{t('print')}</button></>}>
      {modal === 'all' ? <div className="qr-sheet">{tables.map(x => <QrCard key={x.number} n={x.number} small />)}</div> : <><div className="qr-stage paper"><QrCard n={modal} /></div><p className="muted c">{t('qr_hint')}</p></>}</Modal>}</>
}

const blank = (cat) => ({
  name_tg: '', name_ru: '', name_en: '',
  description_tg: '', description_ru: '', description_en: '',
  ingredients_tg: '', ingredients_ru: '', ingredients_en: '',
  price: '', category_id: cat, weight: 250, minutes: 15,
  available: true, visible: true
})

function MenuMgr() {
  const { t, nm, money, toast } = useI()
  const [menu, reload] = useApi('/api/menu'); const [tab, setTab] = useState('dishes'); const [cat, setCat] = useState('all'); const [q, setQ] = useState(''); const [m, setM] = useState(null)
  if (!menu) return <p className="muted">{t('loading')}</p>
  const catOf = id => menu.categories.find(c => c.id === id)
  const items = menu.dishes.filter(d => (cat === 'all' || d.category_id === cat) && (!q || d.n.join(' ').toLowerCase().includes(q.toLowerCase())))
  const flag = (d, k) => api(`/api/admin/dishes/${d.id}`, { method: 'PATCH', body: { [k]: !d[k] } }).then(reload)
  const fail = e => toast(e.message, true)
  const quick = async (d, file) => { if (!file) return; const fd = new FormData(); fd.append('file', file); try { await api(`/api/admin/dishes/${d.id}/image`, { method: 'POST', form: fd }); reload(); toast(t('photo_saved')) } catch (e) { fail(e) } }
  const save = async () => {
    const f = m.f
    try {
      if (m.kind === 'dish') {
        if (!f.name_ru.trim() || !f.name_en.trim() || !(+f.price > 0)) return toast(t('fill_req'), true)
        const body = { ...f, price: +f.price, weight: +f.weight, minutes: +f.minutes }
        const r = await (m.id ? api(`/api/admin/dishes/${m.id}`, { method: 'PUT', body }) : api('/api/admin/dishes', { method: 'POST', body }))
        if (m.file) { const fd = new FormData(); fd.append('file', m.file); await api(`/api/admin/dishes/${r.id}/image`, { method: 'POST', form: fd }) }
      } else {
        if (!f.name_ru.trim() || !f.name_en.trim()) return toast(t('fill_req'), true)
        await (m.id ? api(`/api/admin/categories/${m.id}`, { method: 'PUT', body: f }) : api('/api/admin/categories', { method: 'POST', body: f }))
      }
      setM(null); reload(); toast(t('saved'))
    } catch (e) { fail(e) }
  }
  const del = async () => { try { await api(`/api/admin/${m.kind === 'dish' ? 'dishes' : 'categories'}/${m.id}`, { method: 'DELETE' }); setM(null); reload(); toast(t('deleted')) } catch (e) { setM(null); fail(e) } }
  const F = (k, label, type = 'text') => <label>{label}<input type={type} value={m.f[k] ?? ''} onChange={e => setM({ ...m, f: { ...m.f, [k]: e.target.value } })} /></label>
  const TA = (k, label) => <label>{label}<textarea rows={3} value={m.f[k] ?? ''} onChange={e => setM({ ...m, f: { ...m.f, [k]: e.target.value } })} /></label>
  return <>
    <Header title={t('nav_menu')} sub={`${menu.dishes.length} ${t('dishes_lc')} · ${menu.categories.length} ${t('cats_lc')}`}>
      <button className="btn btn-primary" onClick={() => tab === 'dishes' ? setM({ kind: 'dish', f: blank(menu.categories[0]?.id) }) : setM({ kind: 'cat', f: { name_tg: '', name_ru: '', name_en: '', visible: true } })}><Ic n="plus" s={16} />{tab === 'dishes' ? t('add_dish') : t('add_cat')}</button></Header>
    <div className="tabs"><button className={tab === 'dishes' ? 'on' : ''} onClick={() => setTab('dishes')}><Ic n="utensils" s={15} />{t('dishes')}</button><button className={tab === 'cats' ? 'on' : ''} onClick={() => setTab('cats')}><Ic n="layers" s={15} />{t('categories')}</button></div>
    {tab === 'cats' ? <div className="card"><div className="tbl-w"><table className="tbl"><thead><tr><th>{t('cat_name')}</th><th>{t('dishes')}</th><th>{t('visible')}</th><th className="r">{t('actions')}</th></tr></thead><tbody>{menu.categories.map(c => <tr key={c.id}><td><b>{nm(c)}</b><br /><small className="muted">{c.n.join(' · ')}</small></td><td>{menu.dishes.filter(d => d.category_id === c.id).length}</td>
      <td><Switch on={c.visible} label={t('visible')} onClick={() => api(`/api/admin/categories/${c.id}`, { method: 'PUT', body: { name_tg: c.n[0], name_ru: c.n[1], name_en: c.n[2], visible: !c.visible } }).then(reload)} /></td>
      <td className="r"><button className="ibtn" aria-label={t('edit')} onClick={() => setM({ kind: 'cat', id: c.id, f: { name_tg: c.n[0], name_ru: c.n[1], name_en: c.n[2], visible: c.visible } })}><Ic n="edit" s={15} /></button><button className="ibtn danger" aria-label={t('delete')} onClick={() => setM({ kind: 'cat', id: c.id, del: true, name: nm(c) })}><Ic n="trash" s={15} /></button></td></tr>)}</tbody></table></div></div> : <>
      <div className="toolbar"><label className="search"><Ic n="search" s={16} /><input value={q} onChange={e => setQ(e.target.value)} placeholder={t('search')} /></label><div className="chips"><button className={'chip ' + (cat === 'all' ? 'on' : '')} onClick={() => setCat('all')}>{t('all')} <em>{menu.dishes.length}</em></button>{menu.categories.map(c => <button key={c.id} className={'chip ' + (cat === c.id ? 'on' : '')} onClick={() => setCat(c.id)}>{nm(c)} <em>{menu.dishes.filter(d => d.category_id === c.id).length}</em></button>)}</div></div>
      <div className="card"><div className="tbl-w"><table className="tbl"><thead><tr><th>{t('dish')}</th><th>{t('type')}</th><th>{t('price')}</th><th>{t('available')}</th><th>{t('visible')}</th><th className="r">{t('actions')}</th></tr></thead><tbody>
        {items.map(d => <tr key={d.id} className={d.visible ? '' : 'dim'}><td><div className="nm"><label className="thumb upl-thumb" title={t('upload_photo')}><Art dish={d} /><span className="cam"><Ic n="plus" s={14} /></span><input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => quick(d, e.target.files[0])} /></label><div><b>{nm(d)}</b><small>{d.n.join(' · ')}</small></div></div></td><td><span className="pill p-slate">{nm(catOf(d.category_id))}</span></td><td className="tn">{money(d.price)}</td>
          <td><Switch on={d.available} label={t('available')} onClick={() => flag(d, 'available')} /></td><td><button className={'ibtn ' + (d.visible ? '' : 'off')} onClick={() => flag(d, 'visible')} aria-label={t('visible')} aria-pressed={d.visible}><Ic n={d.visible ? 'eye' : 'eyeoff'} s={16} /></button></td>
          <td className="r"><button className="ibtn" aria-label={t('edit')} onClick={() => setM({ kind: 'dish', id: d.id, f: {
    name_tg: d.n[0], name_ru: d.n[1], name_en: d.n[2],
    description_tg: d.description?.[0] || '', description_ru: d.description?.[1] || '', description_en: d.description?.[2] || '',
    ingredients_tg: d.ingredients?.[0] || '', ingredients_ru: d.ingredients?.[1] || '', ingredients_en: d.ingredients?.[2] || '',
    price: d.price, category_id: d.category_id, weight: d.weight,
    minutes: d.minutes, available: d.available, visible: d.visible
  } })}><Ic n="edit" s={15} /></button><button className="ibtn danger" aria-label={t('delete')} onClick={() => setM({ kind: 'dish', id: d.id, del: true, name: nm(d) })}><Ic n="trash" s={15} /></button></td></tr>)}
        {!items.length && <tr><td colSpan="6"><Empty i="search">{t('nothing')}</Empty></td></tr>}</tbody></table></div></div></>}
    {m && (m.del ? <Modal cls="narrow" title={t('delete')} onClose={() => setM(null)} foot={<><button className="btn btn-ghost" onClick={() => setM(null)}>{t('cancel')}</button><button className="btn btn-danger" onClick={del}><Ic n="trash" s={16} />{t('delete')}</button></>}><p className="confirm-t">{t('del_q')}<br /><b>{m.name}</b></p></Modal>
      : <Modal title={m.kind === 'dish' ? (m.id ? t('edit_dish') : t('add_dish')) : (m.id ? t('edit_cat') : t('add_cat'))} onClose={() => setM(null)} foot={<><button className="btn btn-ghost" onClick={() => setM(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={save}>{t('save')}</button></>}>
        <div className="form">{F('name_tg', t('name') + ' · TJ')}{F('name_ru', t('name') + ' · RU')}{F('name_en', t('name') + ' · EN')}
          {m.kind === 'dish' && <><div className="fr2">{F('price', t('price'), 'number')}<label>{t('type')}<select value={m.f.category_id} onChange={e => setM({ ...m, f: { ...m.f, category_id: +e.target.value } })}>{menu.categories.map(c => <option key={c.id} value={c.id}>{nm(c)}</option>)}</select></label></div>
            <div className="fr2">{F('weight', 'g / ml', 'number')}{F('minutes', t('min'), 'number')}</div>
            <h4 className="dish-form-heading">Тавсифи хӯрок / Описание / Description</h4>
            {TA('description_tg', 'Тавсиф · Тоҷикӣ')}
            {TA('description_ru', 'Описание · Русский')}
            {TA('description_en', 'Description · English')}
            <h4 className="dish-form-heading">Таркиби хӯрок / Состав / Ingredients</h4>
            {TA('ingredients_tg', 'Таркиб · Тоҷикӣ')}
            {TA('ingredients_ru', 'Состав · Русский')}
            {TA('ingredients_en', 'Ingredients · English')}
            <label>{t('upload_photo')}<input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setM({ ...m, file: e.target.files[0] })} />{m.file && <small className="muted">{m.file.name}</small>}</label>{m.id && menu.dishes.find(x => x.id === m.id)?.image && <button type="button" className="btn btn-ghost btn-sm" onClick={() => api(`/api/admin/dishes/${m.id}/image`, { method: 'DELETE' }).then(() => { reload(); toast(t('saved')) })}><Ic n="trash" s={14} />{t('delete')} {t('upload_photo').split(' ')[0].toLowerCase()}</button>}</>}</div></Modal>)}
  </>
}

function Users() {
  const { t, toast } = useI()
  const [users, reload] = useApi('/api/admin/users'); const [f, setF] = useState(null); const [pw, setPw] = useState({})
  if (!users) return <p className="muted">{t('loading')}</p>
  return <>
    <Header title={t('nav_users')}><button className="btn btn-primary" onClick={() => setF({ username: '', password: '', role: 'waiter', name: '' })}><Ic n="plus" s={16} />{t('add_user')}</button></Header>
    <div className="card"><div className="tbl-w"><table className="tbl"><thead><tr><th>{t('name')}</th><th>{t('username')}</th><th>{t('role')}</th><th>{t('active')}</th><th>{t('new_pw')}</th></tr></thead><tbody>{users.map(u => <tr key={u.id}><td><b>{u.name}</b></td><td>{u.username}</td><td><span className="pill p-brand">{t('role_' + u.role)}</span></td>
      <td><Switch on={u.active} label={t('active')} onClick={() => api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { active: !u.active } }).then(reload)} /></td>
      <td><div className="row2" style={{ flexWrap: 'nowrap', minWidth: 230 }}><input className="mini-pw" type="password" value={pw[u.id] || ''} onChange={e => setPw({ ...pw, [u.id]: e.target.value })} autoComplete="new-password" /><button className="btn btn-ghost btn-sm" disabled={(pw[u.id] || '').length < 6} onClick={() => api(`/api/admin/users/${u.id}`, { method: 'PATCH', body: { password: pw[u.id] } }).then(() => { setPw({ ...pw, [u.id]: '' }); toast(t('saved')) })}>{t('save')}</button></div></td></tr>)}</tbody></table></div></div>
    {f && <Modal cls="narrow" title={t('add_user')} onClose={() => setF(null)} foot={<><button className="btn btn-ghost" onClick={() => setF(null)}>{t('cancel')}</button><button className="btn btn-primary" onClick={() => api('/api/admin/users', { method: 'POST', body: f }).then(() => { setF(null); reload(); toast(t('saved')) }).catch(e => toast(e.message, true))}>{t('save')}</button></>}>
      <div className="form"><label>{t('name')}<input value={f.name} onChange={e => setF({ ...f, name: e.target.value })} /></label><label>{t('username')}<input value={f.username} onChange={e => setF({ ...f, username: e.target.value })} autoComplete="off" /></label><label>{t('password')}<input type="password" value={f.password} onChange={e => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></label>
        <label>{t('role')}<select value={f.role} onChange={e => setF({ ...f, role: e.target.value })}>{['waiter', 'chef', 'cashier', 'admin'].map(r => <option key={r} value={r}>{t('role_' + r)}</option>)}</select></label></div></Modal>}</>
}

export default function Admin() {
  const { t } = useI(); const [tab, setTab] = useState('analytics')
  const nav = [['analytics', 'chart'], ['tables', 'qr'], ['menu', 'list'], ['users', 'users']]
  return <div className="adm"><aside className="side card"><div className="side-brand"><span className="mark lg"><Ic n="utensils" s={20} /></span><div><b>Дастархон</b><small>{t('branch')}</small></div></div>
    <nav className="side-nav">{nav.map(([k, i]) => <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}><Ic n={i} s={18} /><span>{t('nav_' + k)}</span></button>)}</nav>
    <div className="side-foot"><div className="live"><i />{t('live')}</div></div></aside>
    <main className="adm-main">{tab === 'analytics' ? <Analytics /> : tab === 'tables' ? <Tables /> : tab === 'menu' ? <MenuMgr /> : <Users />}</main></div>
}
