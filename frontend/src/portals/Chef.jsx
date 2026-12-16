import { useState } from 'react'
import { api, useApi, useNow } from '../api'
import { Ago, Empty, Header, Ic, Pill, fmtMS, orderLabel, sinceCls, ts, typeIcon, useI } from '../ctx'

export default function Chef() {
  const { t, li, toast } = useI()
  const [orders, reload] = useApi('/api/orders'); const [calls, reloadC] = useApi('/api/calls')
  const [filter, setFilter] = useState('all'); const now = useNow()
  const live = (orders || []).filter(o => ['new', 'cooking', 'ready'].includes(o.status))
  const cnt = s => live.filter(o => o.status === s).length
  const list = filter === 'all' ? live : live.filter(o => o.status === filter)
  const msgs = (calls || []).filter(c => c.type === 'kitchen' && !c.done)
  const cooking = live.filter(o => o.status === 'cooking')
  const avg = cooking.length ? Math.round(cooking.reduce((s, o) => s + now - ts(o.created_at), 0) / cooking.length / 60000) : 0
  const set = (o, status) => api(`/api/orders/${o.id}/status`, { method: 'PATCH', body: { status } }).then(() => { reload(); if (status === 'ready') toast(`${orderLabel(o, t)} · ${t('o_ready')}`) }).catch(e => toast(e.message, true))
  const Stat = ({ s, i, cls }) => <button className={`ks ${cls} ${filter === s ? 'on' : ''}`} onClick={() => setFilter(s)}><Ic n={i} s={20} /><div><b>{s === 'all' ? live.length : cnt(s)}</b><small>{t(s === 'all' ? 'all' : 'o_' + s)}</small></div></button>
  return <>
    <Header title={t('role_chef')} sub={`${t('kitchen')} · ${t('avg_time')}: ${avg} ${t('min')}`} />
    {msgs.map(m => <div className="kmsg" key={m.id}><Ic n="bell" s={18} /><div><b>{t('waiter_msg')}{m.table ? ' · ' + t('table') + ' ' + m.table : ''}</b><span>{m.text}</span></div><small><Ago at={m.at} now={now} /></small><button className="ibtn" aria-label={t('done')} onClick={() => api(`/api/calls/${m.id}/done`, { method: 'PATCH' }).then(reloadC)}><Ic n="check" s={16} /></button></div>)}
    <section className="kstats"><Stat s="all" i="list" cls="neutral" /><Stat s="new" i="bell" cls="new" /><Stat s="cooking" i="flame" cls="cook" /><Stat s="ready" i="check" cls="rdy" /></section>
    <section className="tkgrid">{list.map(o => {
      const ms = now - ts(o.created_at)
      return <article key={o.id} className={'tk st-' + o.status}>
        <header><div className="tk-t"><span className="ti"><Ic n={typeIcon(o)} s={20} /></span><div><b>{orderLabel(o, t)}</b><small>#{o.id}{o.name ? ' · ' + o.name : ''}</small></div></div><span className={'timer ' + (o.status === 'ready' ? 'ok' : sinceCls(ms))}><Ic n="clock" s={14} />{fmtMS(ms)}</span></header>
        <ul className="tk-items">{o.items.map((i, k) => <li key={k}><span className="q">{i.qty}</span><span>{i.n[li]}</span></li>)}</ul>
        {o.note && <div className="tk-note"><Ic n="alert" s={16} /><span>{o.note}</span></div>}
        <footer>{o.status === 'new' ? <button className="btn btn-primary btn-xl block" onClick={() => set(o, 'cooking')}><Ic n="flame" s={20} />{t('start_cook')}</button>
          : o.status === 'cooking' ? <button className="btn btn-ok btn-xl block" onClick={() => set(o, 'ready')}><Ic n="check" s={20} />{t('mark_ready')}</button>
          : <><div className="wait"><Ic n="bell" s={16} />{t('wait_pickup')}</div><button className="btn btn-ghost" onClick={() => set(o, 'served')}>{t('bump')}</button></>}</footer>
      </article>
    })}{!list.length && <Empty i="hat">{t('no_tickets')}</Empty>}</section>
  </>
}
