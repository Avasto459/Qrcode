import { useState } from 'react'
import { api, useApi, useNow } from '../api'
import { Ago, Art, Empty, Ic, Pill, Stepper, useI } from '../ctx'

const META = { ready: ['hat', 'ok', 'n_ready'], bill: ['receipt', 'brand', 'n_bill'], help: ['hand', 'bad', 'n_call'], water: ['hand', 'bad', 'n_call'], new: ['bell', 'slate', 'n_new'] }

function Sheet({ title, onClose, children, foot, tall }) {
  const { t } = useI()
  return <><div className="sh-back" onClick={onClose} /><div className={'sheet anim ' + (tall ? 'tall' : '')} role="dialog" aria-label={title}><div className="grab" /><div className="sh-h"><h3>{title}</h3><button className="ibtn" onClick={onClose} aria-label={t('close')}><Ic n="x" s={16} /></button></div><div className="sh-b">{children}</div>{foot && <div className="sh-f">{foot}</div>}</div></>
}

export default function Waiter({ user }) {
  const { t, li, money, nm, toast } = useI()
  const [floor, reloadF] = useApi('/api/floor'); const [orders, reloadO] = useApi('/api/orders'); const [calls, reloadC] = useApi('/api/calls'); const [menu] = useApi('/api/menu')
  const [tab, setTab] = useState('tables'); const [filter, setFilter] = useState('all'); const [sheet, setSheet] = useState(null)
  const [cart, setCart] = useState({}); const [cat, setCat] = useState(null); const [note, setNote] = useState(''); const [km, setKm] = useState(null); const [kt, setKt] = useState('')
  const now = useNow(15000)
  const reload = () => { reloadF(); reloadO(); reloadC() }
  const run = (p, msg) => p.then(() => { reload(); if (msg) toast(msg); setSheet(null) }).catch(e => toast(e.message, true))
  const tables = floor || [], alerts = (calls || []).filter(c => c.type !== 'kitchen'), unread = alerts.filter(c => !c.done).length
  const needs = s => ['attn', 'ready', 'bill'].includes(s)
  const list = filter === 'act' ? tables.filter(x => needs(x.status)) : filter === 'free' ? tables.filter(x => x.status === 'free') : tables
  const openOrder = n => { setCart({}); setNote(''); setCat(menu?.categories.find(c => c.visible)?.id); setSheet({ t: 'order', n }) }
  const cnt = Object.values(cart).reduce((a, b) => a + b, 0)
  const dishes = menu ? Object.fromEntries(menu.dishes.map(d => [d.id, d])) : {}
  const tot = Object.entries(cart).reduce((a, [id, q]) => a + dishes[id].price * q, 0)
  const setQ = (id, d) => setCart(c => { const q = (c[id] || 0) + d; const n = { ...c }; q > 0 ? n[id] = q : delete n[id]; return n })

  let sh = null
  if (sheet?.t === 'table') {
    const x = tables.find(f => f.number === sheet.n), os = (orders || []).filter(o => o.table === sheet.n)
    sh = <Sheet title={`${t('table')} ${sheet.n}`} onClose={() => setSheet(null)} foot={<>
      {os.some(o => o.status === 'ready') && <button className="btn btn-ok btn-lg block" onClick={() => run(api(`/api/waiter/serve/${sheet.n}`, { method: 'POST' }), `${t('table')} ${sheet.n} · ${t('o_served')}`)}><Ic n="check" s={18} />{t('mark_served')}</button>}
      {x?.status === 'attn' && <button className="btn btn-ghost block" onClick={() => run(api(`/api/waiter/resolve/${sheet.n}`, { method: 'POST' }), t('done'))}><Ic n="hand" s={16} />{t('resolve')}</button>}
      <div className="row2"><button className="btn btn-primary" onClick={() => openOrder(sheet.n)}><Ic n="plus" s={16} />{t('add_order')}</button>{os.length > 0 && <button className="btn btn-ghost" disabled={x?.status === 'bill'} onClick={() => run(api(`/api/waiter/bill/${sheet.n}`, { method: 'POST' }), t('bill_toast'))}><Ic n="receipt" s={16} />{x?.status === 'bill' ? t('bill_sent') : t('req_receipt')}</button>}</div></>}>
      <div className="ts-top">{x && <Pill st={x.status} />}<span className="muted"><Ic n="users" s={14} /> {x?.seats}</span></div>
      {os.map(o => <div className="so" key={o.id}><div className="so-h"><b>#{o.id}</b><Pill o st={o.status} /><small><Ago at={o.created_at} now={now} /></small></div><ul>{o.items.map((i, k) => <li key={k}><span className="q">{i.qty}×</span>{i.n[li]}<b>{i.price * i.qty}</b></li>)}</ul>{o.note && <div className="tk-note sm"><Ic n="alert" s={14} />{o.note}</div>}</div>)}
      {!os.length && <Empty i="utensils">{t('no_active')}</Empty>}
      {os.length > 0 && <div className="ts-tot"><span>{t('total')}</span><b>{money(os.reduce((a, o) => a + o.total, 0))}</b></div>}
    </Sheet>
  } else if (sheet?.t === 'pick') {
    const bill = sheet.then === 'bill', ok = tables.filter(x => bill ? x.orders > 0 && x.status !== 'bill' : true)
    sh = <Sheet title={bill ? t('req_receipt') : t('pick_table')} onClose={() => setSheet(null)}><p className="muted sm">{bill ? t('pick_bill') : t('pick_table_sub')}</p>
      <div className="pgrid">{ok.map(x => <button key={x.number} className={'pt s-' + x.status} onClick={() => bill ? run(api(`/api/waiter/bill/${x.number}`, { method: 'POST' }), t('bill_toast')) : openOrder(x.number)}><b>{x.number}</b><small>{t(x.status === 'cook' ? 'st_cook' : 'st_' + x.status)}</small></button>)}{!ok.length && <Empty i="receipt">{t('nothing')}</Empty>}</div></Sheet>
  } else if (sheet?.t === 'order' && menu) {
    const items = menu.dishes.filter(d => d.visible && d.category_id === cat)
    sh = <Sheet tall title={`${t('take_order')} · ${t('table')} ${sheet.n}`} onClose={() => setSheet(null)} foot={<button className="btn btn-primary btn-lg block" disabled={!cnt} onClick={() => run(api('/api/waiter/orders', { method: 'POST', body: { table_number: sheet.n, type: 'dine', note, items: Object.entries(cart).map(([id, qty]) => ({ dish_id: +id, qty })) } }), `${t('table')} ${sheet.n} · ${t('sent_kitchen')}`)}><Ic n="send" s={18} />{t('send_kitchen')}{cnt ? ` · ${cnt} · ${money(tot)}` : ''}</button>}>
      <div className="chips">{menu.categories.filter(c => c.visible).map(c => <button key={c.id} className={'chip ' + (cat === c.id ? 'on' : '')} onClick={() => setCat(c.id)}>{nm(c)}</button>)}</div>
      <ul className="plist">{items.map(d => <li key={d.id} className={d.available ? '' : 'off'}><div className="thumb"><Art dish={d} /></div><div className="pi"><b>{nm(d)}</b><small>{d.available ? money(d.price) : t('sold_out')}</small></div>{d.available && (cart[d.id] ? <Stepper small q={cart[d.id]} onChange={x => setQ(d.id, x)} /> : <button className="btn btn-ghost btn-sm" onClick={() => setQ(d.id, 1)} aria-label="+"><Ic n="plus" s={14} /></button>)}</li>)}</ul>
      <label className="field"><span>{t('kitchen_note')}</span><input value={note} onChange={e => setNote(e.target.value)} placeholder={t('note_ph')} /></label>
    </Sheet>
  } else if (sheet?.t === 'kitchen') {
    sh = <Sheet title={t('call_kitchen')} onClose={() => setSheet(null)} foot={<button className="btn btn-primary btn-lg block" disabled={!km} onClick={() => run(api('/api/waiter/kitchen', { method: 'POST', body: { text: t(km), table_number: kt ? +kt : null } }), t('sent_kitchen'))}><Ic n="send" s={18} />{t('send')}</button>}>
      <p className="muted sm">{t('quick_msg')}</p><div className="chips wrap">{['km_rush', 'km_eta', 'km_allergy', 'km_extra'].map(k => <button key={k} className={'chip ' + (km === k ? 'on' : '')} onClick={() => setKm(k)}>{t(k)}</button>)}</div>
      <label className="field"><span>{t('table')} ({t('optional')})</span><select value={kt} onChange={e => setKt(e.target.value)}><option value="">—</option>{tables.map(x => <option key={x.number} value={x.number}>{t('table')} {x.number}</option>)}</select></label></Sheet>
  }

  return <div className="stage"><div className="phone real">
    <div className="phead"><div className="who"><span className="av">{(user.name || user.username).slice(0, 2).toUpperCase()}</span><div><b>{user.name || user.username}</b><small>{t('waiter_zone')}</small></div></div><span className="pill p-ok"><i className="dot" />{t('on_shift')}</span></div>
    <div className="ptabs"><button className={tab === 'tables' ? 'on' : ''} onClick={() => setTab('tables')}><Ic n="grid" s={16} />{t('tables')}</button><button className={tab === 'alerts' ? 'on' : ''} onClick={() => setTab('alerts')}><Ic n="bell" s={16} />{t('alerts')}{unread > 0 && <i className="badge">{unread}</i>}</button></div>
    <div className="pbody has-qa">
      {tab === 'tables' ? <>
        <div className="chips pad-x">{[['all', 'all', tables.length], ['act', 'f_action', tables.filter(x => needs(x.status)).length], ['free', 'st_free', tables.filter(x => x.status === 'free').length]].map(([k, l, c]) => <button key={k} className={'chip ' + (filter === k ? 'on' : '')} onClick={() => setFilter(k)}>{t(l)} <em>{c}</em></button>)}</div>
        <div className="wgrid">{list.map(x => <button key={x.number} className={'wc s-' + x.status} onClick={() => setSheet({ t: 'table', n: x.number })}><div className="wc-h"><b>{t('table')} {x.number}</b>{x.status === 'ready' && <span className="ring"><Ic n="bell" s={14} /></span>}</div><Pill st={x.status} /><div className="wc-f"><span><Ic n="users" s={13} />{x.seats}</span><span>{x.orders ? money(x.total) : t('z_' + x.zone)}</span></div></button>)}</div>
      </> : <div className="feed">{alerts.map(c => { const [i, col, l] = META[c.type] || META.new; return <div key={c.id} className={'nt ' + (c.done ? 'done' : '')}><span className={'ni p-' + col}><Ic n={i} s={18} /></span><div className="nb" onClick={() => c.table && setSheet({ t: 'table', n: c.table })}><b>{t(l)}</b><small>{c.table ? `${t('table')} ${c.table}` : c.order_id ? `${t('takeaway')} #${c.order_id}` : ''} · <Ago at={c.at} now={now} /></small></div>{c.done ? <span className="muted sm">{t('done')}</span> : <button className="ibtn ok" aria-label={t('done')} onClick={() => api(`/api/calls/${c.id}/done`, { method: 'PATCH' }).then(reload)}><Ic n="check" s={16} /></button>}</div> })}{!alerts.length && <Empty i="bell">{t('no_alerts')}</Empty>}</div>}
    </div>
    <div className="qa"><button onClick={() => { setKm(null); setKt(''); setSheet({ t: 'kitchen' }) }}><Ic n="hat" s={20} /><span>{t('call_kitchen')}</span></button><button className="main" onClick={() => setSheet({ t: 'pick', then: 'order' })}><Ic n="plus" s={20} /><span>{t('take_order')}</span></button><button onClick={() => setSheet({ t: 'pick', then: 'bill' })}><Ic n="receipt" s={20} /><span>{t('req_receipt')}</span></button></div>
    {sh}
  </div></div>
}
