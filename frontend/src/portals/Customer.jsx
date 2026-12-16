import { useEffect, useState } from 'react'
import { api, connectLive, useApi, useNow } from '../api'
import { Ago, Art, Empty, Ic, LangSeg, Pill, Stepper, ThemeBtn, PAYS, orderLabel, useI } from '../ctx'

const ls = { get: k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } }, set: (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k) } catch { /* ignore */ } } }

function Sheet({ title, onClose, children, foot, tall }) {
  const { t } = useI()
  return <><div className="sh-back" onClick={onClose} /><div className={'sheet anim ' + (tall ? 'tall' : '')} role="dialog" aria-label={title}><div className="grab" /><div className="sh-h"><h3>{title}</h3><button className="ibtn" onClick={onClose} aria-label={t('close')}><Ic n="x" s={16} /></button></div><div className="sh-b">{children}</div>{foot && <div className="sh-f">{foot}</div>}</div></>
}

export default function Customer() {
  const { t, li, money, num, nm, toast } = useI()
  const qrTable = +(new URLSearchParams(location.search).get('t')) || null
  const [step, setStep] = useState(qrTable ? 'menu' : 'welcome')
  const [mode, setMode] = useState(qrTable ? 'dine' : null); const [table, setTable] = useState(qrTable); const [viaQr] = useState(!!qrTable)
  const [cat, setCat] = useState(null); const [showAll, setShowAll] = useState(false); const [q, setQ] = useState(''); const [cart, setCart] = useState({}); const [sheet, setSheet] = useState(null); const [selectedDish, setSelectedDish] = useState(null)
  const [f, setF] = useState({ kind: 'pickup', pay: 'cash', name: '', phone: '', addr: '', note: '' }); const [busy, setBusy] = useState(false)
  const [mine, setMine] = useState(ls.get('dk_order')); const [pick, setPick] = useState(null)
  const [menu] = useApi('/api/menu'); const [tables] = useApi('/api/public/tables', { enabled: step === 'tables' })
  const [track] = useApi(mine ? `/api/orders/${mine.id}/track?token=${mine.token}` : '', { enabled: !!mine && (step === 'track' || step === 'menu') })
  const now = useNow(30000)
  useEffect(() => connectLive(), [])
  useEffect(() => { if (menu && !cat) setCat(menu.categories.find(c => c.visible)?.id) }, [menu, cat])
  const dishes = menu ? Object.fromEntries(menu.dishes.map(d => [d.id, d])) : {}
  const lines = Object.entries(cart).filter(([id]) => dishes[id]).map(([id, qty]) => ({ d: dishes[id], qty }))
  const cnt = lines.reduce((a, l) => a + l.qty, 0), total = lines.reduce((a, l) => a + l.d.price * l.qty, 0)
  const setQ2 = (id, d) => setCart(c => { const n = { ...c }, v = (c[id] || 0) + d; v > 0 ? n[id] = v : delete n[id]; return n })
  const live = mine && track && track.status !== 'paid'

  const place = async () => {
    const dine = mode === 'dine'
    if (!dine && (!f.name.trim() || !f.phone.trim() || (f.kind === 'delivery' && !f.addr.trim()))) return toast(t('fill_req'), true)
    setBusy(true)
    try {
      const o = await api('/api/orders', { method: 'POST', body: { table_number: dine ? table : null, type: dine ? 'dine' : f.kind === 'delivery' ? 'delivery' : 'take', note: f.note, name: f.name, phone: f.phone, address: f.addr, items: lines.map(l => ({ dish_id: l.d.id, qty: l.qty })) } })
      const m = { id: o.id, token: o.token }; ls.set('dk_order', m); setMine(m); setCart({}); setSheet(null); setStep('track'); toast(t('order_sent'))
    } catch (e) { toast(e.message, true) } finally { setBusy(false) }
  }
  const call = async type => { try { await api('/api/calls', { method: 'POST', body: { type, table_number: table } }); setSheet(null); toast(type === 'bill' ? t('bill_toast') : t('waiter_coming')) } catch (e) { toast(e.message, true) } }

  let body = null, bar = null
  if (step === 'welcome') {
    const pop = menu ? menu.dishes.filter(d => d.visible && d.available).slice(0, 6) : []
    body = <div className="pbody narrow"><div className="cw-top"><span className="mark lg"><Ic n="utensils" s={20} /></span><div><b>Дастархон</b><small><Ic n="clock" s={12} /> {t('open_until')} · {t('city')}</small></div><div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 7 }}><LangSeg /><ThemeBtn /><button type="button" className="ibtn cw-cart-top" onClick={() => setSheet('cart')} aria-label={t('cart')} title={t('cart')}><Ic n="cart" s={18} />{cnt > 0 && <span className="cnt">{cnt}</span>}</button></div></div>
      <div className="hero"><span className="pill glass-p"><Ic n="check" s={12} />{t('no_qr')}</span><h2>{t('cw_title')}</h2><p>{t('cw_sub')}</p></div>
      <div className="opts"><button className="opt" onClick={() => setStep('tables')}><span className="oi"><Ic n="utensils" s={24} /></span><span className="ot"><b>{t('opt_dine')}</b><small>{t('opt_dine_s')}</small></span><Ic n="chev" /></button>
        <button className="opt" onClick={() => { setMode('take'); setTable(null); setStep('menu') }}><span className="oi alt"><Ic n="bag" s={24} /></span><span className="ot"><b>{t('opt_take')}</b><small>{t('opt_take_s')}</small></span><Ic n="chev" /></button></div>
      {live && <button className="trackbn" onClick={() => setStep('track')}><Pill o st={track.status} /><b>#{track.id} · {t('track')}</b><Ic n="chev" s={16} /></button>}
      {pop.length > 0 && <><div className="popular-heading"><h4 className="sec">{t('popular')}</h4><button type="button" className="popular-all" onClick={() => { setShowAll(true); setQ(''); setStep('menu') }}>Смотреть все <Ic n="chev" s={15} /></button></div><div className="hscroll">{pop.map(d => <div className="mini" key={d.id}>
        <button type="button" className="dish-detail-trigger" onClick={() => setSelectedDish(d)}><Art dish={d} /></button>
        <button type="button" className="dish-detail-name" onClick={() => setSelectedDish(d)}>{nm(d)}</button>
        <small>{money(d.price)}</small>
      </div>)}</div></>}
    </div>
  } else if (step === 'tables') {
    body = <div className="pbody narrow has-bar"><div className="nav"><button className="ibtn" onClick={() => setStep('welcome')} aria-label={t('back')}><Ic n="back" /></button><h3>{t('pick_table')}</h3></div><p className="muted pad-x">{t('pick_table_sub')}</p>
      <div className="pgrid pad-x">{(tables || []).map(x => { const free = x.status === 'free'; return <button key={x.number} className={`pt ${free ? 's-free' : 's-cook off'} ${pick === x.number ? 'sel' : ''}`} disabled={!free} onClick={() => setPick(x.number)}><b>{x.number}</b><small>{free ? `${x.seats} ${t('seats_lc')}` : t('busy')}</small></button> })}</div></div>
    bar = <div className="fbar"><button className="btn btn-primary btn-lg block" disabled={!pick} onClick={() => { setTable(pick); setMode('dine'); setStep('menu') }}>{t('continue')}{pick ? ` · ${t('table')} ${pick}` : ''}<Ic n="chev" /></button></div>
  } else if (step === 'menu') {
    const ql = q.trim().toLowerCase(), cats = (menu?.categories || []).filter(c => c.visible)
    const items = (menu?.dishes || []).filter(d => d.visible && cats.some(c => c.id === d.category_id) && (showAll ? true : ql ? d.n.join(' ').toLowerCase().includes(ql) : d.category_id === cat))
    body = <div className="pbody wide has-bar"><div className="nav"><button className="ibtn" onClick={() => setStep('welcome')} aria-label={t('back')}><Ic n="back" /></button><button className="modechip" onClick={() => setStep('welcome')}>{mode === 'dine' ? <><Ic n={viaQr ? 'scan' : 'utensils'} s={14} />{t('table')} {table}</> : <><Ic n="bag" s={14} />{t('takeaway')} / {t('delivery')}</>}<em>{t('change')}</em></button></div>
      {live && <button className="trackbn" onClick={() => setStep('track')}><Pill o st={track.status} /><b>#{track.id} · {t('track')}</b><Ic n="chev" s={16} /></button>}
      <label className="search pad-x2"><Ic n="search" s={16} /><input value={q} onChange={e => { setQ(e.target.value); setShowAll(false) }} placeholder={t('search_dish')} autoComplete="off" /></label>
      <div className="catrow">{cats.map(c => { const d = menu.dishes.find(x => x.category_id === c.id); return <button key={c.id} className={'cc ' + (!ql && cat === c.id ? 'on' : '')} onClick={() => { setCat(c.id); setShowAll(false); setQ('') }}>{d && <Art dish={d} />}<span>{nm(c)}</span></button> })}</div>
      <div className="dgrid">{items.map(d => { const n = cart[d.id] || 0, off = !d.available
        return <div key={d.id} className={'dc ' + (off ? 'off' : '')}>
          <button type="button" className="dish-detail-trigger" onClick={() => setSelectedDish(d)} aria-label={nm(d)}><Art dish={d} /></button>
          {off && <span className="sold">{t('sold_out')}</span>}
          <div className="dc-b">
            <button type="button" className="dish-detail-name" onClick={() => setSelectedDish(d)}>{nm(d)}</button>
            <small>{d.weight} {li === 2 ? 'g' : 'г'} · {d.minutes} {t('min')}</small><div className="pr">{money(d.price)}</div>
          {n ? <div className="dc-q"><Stepper q={n} onChange={x => setQ2(d.id, x)} /></div> : <button className="btn btn-primary btn-sm block" disabled={off} onClick={() => setQ2(d.id, 1)}><Ic n="plus" s={14} />{t('add_cart')}</button>}</div></div> })}
        {!items.length && <div className="span2">{menu ? <Empty i="search">{t('nothing')}</Empty> : null}</div>}</div></div>
    bar = <div className="fbar two"><button className="btn btn-primary btn-lg vc" onClick={() => setSheet('cart')}><Ic n="cart" s={20} /><span>{t('view_cart')}</span>{cnt > 0 && <><span className="cnt">{cnt}</span><b>{money(total)}</b></>}</button><button className="btn btn-call" onClick={() => setSheet('call')}><Ic n={mode === 'dine' ? 'bell' : 'call'} s={20} /><span>{mode === 'dine' ? t('call_waiter') : t('call_us')}</span></button></div>
  } else if (step === 'track') {
    const o = track, flow = ['new', 'cooking', 'ready', 'served'], idx = !o ? 0 : o.status === 'paid' ? 4 : flow.indexOf(o.status)
    const labels = o ? [t('tr_recv'), t('tr_cook'), o.type === 'dine' ? t('tr_ready') : t('tr_pickup'), o.type === 'dine' ? t('tr_served') : t('tr_done')] : []
    body = <div className="pbody narrow"><div className="nav"><button className="ibtn" onClick={() => setStep(mode ? 'menu' : 'welcome')} aria-label={t('back')}><Ic n="back" /></button><h3>{t('your_order')} {o && '#' + o.id}</h3></div>
      {!o ? <Empty i="receipt">{t('loading')}</Empty> : <>
        <div className={'trk-hero ' + o.status}><span className="big-ic"><Ic n={['receipt', 'flame', 'check', 'utensils', 'star'][idx]} s={34} /></span><h2>{o.status === 'paid' ? t('thanks') : labels[idx]}</h2><p>{{ new: t('trk_new'), cooking: t('trk_cook'), ready: o.type === 'dine' ? t('trk_ready') : t('trk_pickup'), served: t('trk_served') }[o.status]}</p></div>
        <ol className="steps">{labels.map((l, i) => <li key={i} className={i < idx ? 'done' : i === idx ? 'cur' : ''}><i>{i < idx ? <Ic n="check" s={12} /> : i + 1}</i><span>{l}</span></li>)}</ol>
        <div className="card pad sm-card"><div className="so-h"><b>{orderLabel(o, t)}</b><small><Ago at={o.created_at} now={now} /></small></div><ul className="lines">{o.items.map((i, k) => <li key={k}><span className="q">{i.qty}×</span><span className="ln">{i.n[li]}</span><b>{num(i.price * i.qty)}</b></li>)}</ul><div className="ts-tot"><span>{t('total')}</span><b>{money(o.total)}</b></div></div>
        <div className="trk-act"><button className="btn btn-primary btn-lg block" onClick={() => { if (o.status === 'paid') { ls.set('dk_order', null); setMine(null) } setStep(mode ? 'menu' : 'welcome') }}><Ic n="plus" s={18} />{t('order_more')}</button>
          {o.type === 'dine' && o.status !== 'paid' && <div className="row2"><button className="btn btn-ghost" onClick={() => setSheet('call')}><Ic n="bell" s={16} />{t('call_waiter')}</button><button className="btn btn-ghost" onClick={() => call('bill')}><Ic n="receipt" s={16} />{t('req_receipt')}</button></div>}</div></>}</div>
  }

  let sh = null
  if (sheet === 'cart') {
    const dine = mode === 'dine', set = (k, v) => setF({ ...f, [k]: v })
    sh = !lines.length ? <Sheet title={t('cart')} onClose={() => setSheet(null)} foot={<button className="btn btn-primary btn-lg block" onClick={() => setSheet(null)}>{t('browse')}</button>}><Empty i="cart">{t('cart_empty')}</Empty></Sheet>
      : <Sheet tall title={t('cart')} onClose={() => setSheet(null)} foot={<><div className="ts-tot"><span>{t('total')}</span><b>{money(total)}</b></div><button className="btn btn-primary btn-lg block" disabled={busy} onClick={place}><Ic n="send" s={18} />{t('place_order')}</button></>}>
        <ul className="plist">{lines.map(({ d, qty }) => <li key={d.id}><div className="thumb"><Art dish={d} /></div><div className="pi"><b>{nm(d)}</b><small>{money(d.price * qty)}</small></div><Stepper small q={qty} onChange={x => setQ2(d.id, x)} /></li>)}</ul>
        {dine ? <div className="infoline"><Ic n="utensils" s={16} /><span>{t('table')} {table} · {t('dinein')}</span></div> : <>
          <div className="seg block">{['pickup', 'delivery'].map(k => <button key={k} className={f.kind === k ? 'on' : ''} onClick={() => set('kind', k)}><Ic n={k === 'pickup' ? 'bag' : 'truck'} s={15} />{t(k)}</button>)}</div>
          <label className="field"><span>{t('your_name')}</span><input value={f.name} onChange={e => set('name', e.target.value)} autoComplete="name" /></label>
          <label className="field"><span>{t('phone')}</span><input value={f.phone} onChange={e => set('phone', e.target.value)} inputMode="tel" placeholder="+992 …" autoComplete="tel" /></label>
          {f.kind === 'delivery' && <label className="field"><span>{t('address')}</span><input value={f.addr} onChange={e => set('addr', e.target.value)} autoComplete="street-address" /></label>}</>}
        <label className="field"><span>{t('kitchen_note')}</span><input value={f.note} onChange={e => set('note', e.target.value)} placeholder={t('note_ph')} /></label>
      </Sheet>
  } else if (sheet === 'call') {
    sh = mode !== 'dine' && !(track?.type === 'dine') ? <Sheet title={t('call_us')} onClose={() => setSheet(null)}><div className="callbox"><Ic n="call" s={28} /><b>+992 37 221 00 00</b><small>{t('open_until')}</small></div></Sheet>
      : <Sheet title={t('call_waiter')} onClose={() => setSheet(null)}><p className="muted sm">{t('table')} {table ?? track?.table}</p><div className="calls">{[['help', 'hand', 'cw_help'], ['water', 'utensils', 'cw_water'], ['bill', 'receipt', 'cw_bill']].map(([k, i, l]) => <button key={k} className="callopt" onClick={() => call(k)}><span className="oi"><Ic n={i} s={22} /></span><b>{t(l)}</b><Ic n="chev" s={16} /></button>)}</div></Sheet>
  }
  const detailText = [
    { description: 'Тавсиф', ingredients: 'Таркиб', add: 'Ба сабад', close: 'Пӯшидан', empty: 'Маълумот ҳоло илова нашудааст.' },
    { description: 'Описание', ingredients: 'Состав', add: 'В корзину', close: 'Закрыть', empty: 'Информация пока не добавлена.' },
    { description: 'Description', ingredients: 'Ingredients', add: 'Add to cart', close: 'Close', empty: 'Information has not been added yet.' }
  ][li] || { description: 'Description', ingredients: 'Ingredients', add: 'Add to cart', close: 'Close', empty: 'Information has not been added yet.' }

  const localized = (arr) => arr?.[li] || arr?.find(x => x && x.trim()) || ''

  return <div className="stage" style={{ maxWidth: 'none' }}><div className="phone real">
    {body}{bar}{sh}
    {selectedDish && <Sheet
      tall
      title={nm(selectedDish)}
      onClose={() => setSelectedDish(null)}
      foot={<div className="dish-detail-actions">
        <button className="btn btn-ghost" onClick={() => setSelectedDish(null)}>{detailText.close}</button>
        <button className="btn btn-primary" disabled={!selectedDish.available} onClick={() => { setQ2(selectedDish.id, 1); setSelectedDish(null) }}>
          <Ic n="plus" s={16} />{detailText.add} · {money(selectedDish.price)}
        </button>
      </div>}
    >
      <div className="dish-detail">
        <div className="dish-detail-photo"><Art dish={selectedDish} /></div>
        <h2>{nm(selectedDish)}</h2>
        <div className="dish-detail-meta">
          <b>{money(selectedDish.price)}</b>
          <span>{selectedDish.weight} {li === 2 ? 'g' : 'г'}</span>
          <span>{selectedDish.minutes} {t('min')}</span>
        </div>
        <section>
          <h4>{detailText.description}</h4>
          <p>{localized(selectedDish.description) || detailText.empty}</p>
        </section>
        <section>
          <h4>{detailText.ingredients}</h4>
          <p className="dish-detail-ingredients">{localized(selectedDish.ingredients) || detailText.empty}</p>
        </section>
        {!selectedDish.available && <p className="dish-detail-unavailable">{t('sold_out')}</p>}
      </div>
    </Sheet>}
  </div></div>
}
