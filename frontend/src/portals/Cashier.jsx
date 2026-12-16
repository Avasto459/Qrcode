import { useState } from 'react'
import { api, useApi, useNow } from '../api'
import { Empty, Header, Ic, Modal, PAYS, Pill, ts, useI } from '../ctx'

export default function Cashier() {
  const { t, li, money, num, toast } = useI()
  const [orders, reload] = useApi('/api/orders'); const [floor] = useApi('/api/floor'); const [sum, reloadS] = useApi('/api/cashier/summary')
  const [filter, setFilter] = useState('all'); const [sel, setSel] = useState(null)
  const [disc, setDisc] = useState(0); const [split, setSplit] = useState(1); const [pay, setPay] = useState('cash'); const [recv, setRecv] = useState(''); const [receipt, setReceipt] = useState(false)
  useNow(30000)
  const act = orders || []
  // targets: every table, plus takeaway orders with no table
  const targets = [...(floor || []).map(f => ({ key: 't' + f.number, table: f.number, label: `${t('table')} ${f.number}`, st: f.status, orders: act.filter(o => o.table === f.number) })),
    ...act.filter(o => !o.table).map(o => ({ key: 'o' + o.id, label: `${o.type === 'delivery' ? t('delivery') : t('takeaway')} #${o.id}`, st: o.status === 'ready' ? 'ready' : o.status === 'served' ? 'dining' : 'cook', orders: [o], single: o.id }))]
  const list = filter === 'open' ? targets.filter(x => x.orders.length) : filter === 'bill' ? targets.filter(x => x.st === 'bill') : targets
  const cur = sel && targets.find(x => x.key === sel)
  const open = (x) => { if (!x.orders.length) return toast(t('no_active'), true); setSel(x.key); setDisc(0); setSplit(1); setRecv('') }
  const bill = cur && (() => {
    const m = {}; cur.orders.forEach(o => o.items.forEach(i => { const k = i.dish_id ?? i.n[1]; (m[k] ||= { ...i, qty: 0 }).qty += i.qty }))
    const lines = Object.values(m), subtotal = lines.reduce((s, l) => s + l.price * l.qty, 0), d = Math.round(subtotal * disc) / 100, total = subtotal - d
    return { lines, subtotal, d, total, per: Math.ceil(total / split * 100) / 100 }
  })()
  const confirm = async () => {
    try {
      await api('/api/cashier/pay', { method: 'POST', body: { table_number: cur.table ?? null, order_id: cur.single ?? null, method: pay, discount_pct: disc } })
      toast(`${cur.label} · ${t('paid_ok')} ${money(bill.total)}`); setReceipt(false); setSel(null); reload(); reloadS()
    } catch (e) { toast(e.message, true) }
  }
  const s = sum || { revenue: 0, paid: 0, discounts: 0, methods: {}, open: 0 }
  const change = parseFloat(recv) >= (bill?.total ?? Infinity) ? parseFloat(recv) - bill.total : null
  const openCount = targets.filter(x => x.orders.length).length
  return <>
    <Header title={t('role_cashier')} sub={`${t('shift')} · ${t('opened')} 09:00`}><span className="pill p-ok"><i className="dot" />{t('shift_open')}</span></Header>
    <section className="card metrics">
      <div className="ms"><small>{t('m_rev')}</small><b>{money(s.revenue)}</b></div>
      <div className="ms warnc"><small>{t('m_open')}</small><b>{openCount}</b><em>{t('bills_lc')}</em></div>
      <div className="ms okc"><small>{t('m_paid')}</small><b>{s.paid}</b><em>{t('bills_lc')}</em></div>
      <div className="ms"><small>{t('m_disc')}</small><b>{money(s.discounts)}</b></div>
      <div className="ms mm"><small>{t('m_totals')}</small><div className="mgrid">{PAYS.map(([k]) => <span key={k}>{t('pm_' + k)}<b>{num(s.methods[k] || 0)}</b></span>)}</div></div>
    </section>
    <section className="toolbar"><div className="chips">{[['all', 'all'], ['open', 'f_open'], ['bill', 'f_bill']].map(([k, l]) => <button key={k} className={'chip ' + (filter === k ? 'on' : '')} onClick={() => setFilter(k)}>{t(l)}</button>)}</div>
      <div className="legend-row">{['free', 'cook', 'ready', 'dining', 'bill'].map(k => <Pill key={k} st={k} />)}</div></section>
    <section className="ctgrid">{list.map(x => {
      const tot = x.orders.reduce((a, o) => a + o.total, 0), n = x.orders.reduce((a, o) => a + o.items.reduce((q, i) => q + i.qty, 0), 0)
      return <button key={x.key} className={`ct s-${x.st} ${sel === x.key ? 'sel' : ''} ${x.orders.length ? '' : 'idle'}`} onClick={() => open(x)}>
        <div className="ct-h"><span className="ct-n">{x.table ?? '#' + x.single}</span></div><div className="ct-l">{x.table ? t('table') : t('takeaway')}</div>
        <div className="ct-a">{x.orders.length ? money(tot) : '—'}</div><div className="ct-f">{x.orders.length ? `${n} ${t('items_lc')}` : t('st_free')}</div>
        {x.st === 'bill' && <span className="ct-b"><Ic n="receipt" s={12} />{t('bill_req_short')}</span>}
      </button>
    })}{!list.length && <Empty i="receipt">{t('nothing')}</Empty>}</section>

    {cur && bill && <><div className="drawer-back" onClick={() => setSel(null)} /><aside className="drawer anim" role="dialog" aria-label={t('checkout')}>
      <div className="dr-h"><div><small>{t('checkout')}</small><h2>{cur.label}</h2></div><Pill st={cur.st} /><button className="ibtn" onClick={() => setSel(null)} aria-label={t('close')}><Ic n="x" s={18} /></button></div>
      <div className="dr-b">
        <ul className="lines">{bill.lines.map((l, k) => <li key={k}><span className="q">{l.qty}×</span><span className="ln">{l.n[li]}</span><b>{money(l.price * l.qty)}</b></li>)}</ul>
        {cur.orders.filter(o => o.note).map(o => <div key={o.id} className="tk-note sm"><Ic n="alert" s={14} />#{o.id}: {o.note}</div>)}
        <div className="blk"><div className="blk-h"><Ic n="percent" s={16} />{t('discount')}</div><div className="chips">{[0, 5, 10, 15, 20].map(v => <button key={v} className={'chip ' + (disc === v ? 'on' : '')} onClick={() => setDisc(v)}>{v}%</button>)}
          <label className="mini-in"><input type="number" min="0" max="100" value={disc} onChange={e => setDisc(Math.max(0, Math.min(100, parseFloat(e.target.value) || 0)))} aria-label="%" /><span>%</span></label></div></div>
        <div className="blk"><div className="blk-h"><Ic n="split" s={16} />{t('split')}<div className="stepper r"><button onClick={() => setSplit(Math.max(1, split - 1))} aria-label="-"><Ic n="minus" s={14} /></button><b>{split}</b><button onClick={() => setSplit(Math.min(10, split + 1))} aria-label="+"><Ic n="plus" s={14} /></button></div></div>{split > 1 && <div className="split-note">{split} × <b>{money(bill.per)}</b></div>}</div>
        <div className="blk"><div className="blk-h"><Ic n="card" s={16} />{t('payment')}</div><div className="paygrid">{PAYS.map(([k, i]) => <button key={k} className={'pay ' + (pay === k ? 'on' : '')} onClick={() => setPay(k)} aria-pressed={pay === k}><Ic n={i} s={20} /><span>{t('pm_' + k)}</span></button>)}</div>
          {pay === 'cash' && <div className="cashin"><label>{t('received')}<input type="number" min="0" value={recv} onChange={e => setRecv(e.target.value)} placeholder={String(Math.ceil(bill.total / 10) * 10)} /></label><div className={'chg ' + (change != null ? 'ok' : '')}><small>{t('change_due')}</small><b>{change != null ? money(change) : '—'}</b></div></div>}</div>
      </div>
      <div className="dr-f"><div className="sum"><div><span>{t('subtotal')}</span><b>{money(bill.subtotal)}</b></div>{bill.d > 0 && <div className="dsc"><span>{t('discount')} {disc}%</span><b>−{money(bill.d)}</b></div>}<div className="tot"><span>{t('total')}</span><b>{money(bill.total)}</b></div></div>
        <button className="btn btn-primary btn-xl block" onClick={() => setReceipt(true)}><Ic n="printer" s={20} />{t('print_bill')}</button></div>
    </aside></>}

    {receipt && cur && bill && <Modal cls="narrow" title={t('print_bill')} onClose={() => setReceipt(false)} foot={<><button className="btn btn-ghost" onClick={() => setReceipt(false)}>{t('back')}</button><button className="btn btn-ok btn-lg" onClick={confirm}><Ic n="check" s={18} />{t('confirm_pay')}</button></>}>
      <div className="paper"><div className="rcpt"><div className="rc-h"><span className="mark lg"><Ic n="utensils" s={20} /></span><b>Дастархон</b><small>{new Date().toLocaleString()}</small></div><div className="rc-sep" />
        <div className="rc-m"><span>{cur.label}</span></div><div className="rc-sep" />
        {bill.lines.map((l, k) => <div key={k} className="rc-l"><span>{l.qty} × {l.n[li]}</span><span>{num(l.price * l.qty)}</span></div>)}<div className="rc-sep" />
        <div className="rc-l"><span>{t('subtotal')}</span><span>{num(bill.subtotal)}</span></div>{bill.d > 0 && <div className="rc-l"><span>{t('discount')} {disc}%</span><span>−{num(bill.d)}</span></div>}
        <div className="rc-l tot"><span>{t('total')}</span><span>{money(bill.total)}</span></div>{split > 1 && <div className="rc-l"><span>{t('split')} ×{split}</span><span>{money(bill.per)}</span></div>}
        <div className="rc-l"><span>{t('payment')}</span><span>{t('pm_' + pay)}</span></div><div className="rc-sep" /><div className="rc-f">{t('thanks')}</div></div></div>
    </Modal>}
  </>
}
