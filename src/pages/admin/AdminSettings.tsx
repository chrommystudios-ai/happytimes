import { useEffect, useState, type FormEvent } from 'react'
import Button from '../../components/ui/Button'
import Card from '../../components/ui/Card'
import { formatDisplayDate } from '../../features/checkout/dates'
import { supabase } from '../../lib/supabase'

interface BlockedRow {
  blocked_on: string
  reason: string | null
}

export default function AdminSettings() {
  const [capacity, setCapacity] = useState('5')
  const [deliveryFee, setDeliveryFee] = useState('60')
  const [eggless, setEggless] = useState('0')
  const [pincodes, setPincodes] = useState('')
  const [stdHours, setStdHours] = useState('48')
  const [customHours, setCustomHours] = useState('72')

  const [blocked, setBlocked] = useState<BlockedRow[]>([])
  const [blockDate, setBlockDate] = useState('')
  const [blockReason, setBlockReason] = useState('')

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')

  useEffect(() => {
    if (!supabase) return
    const client = supabase
    let alive = true

    void (async () => {
      const [{ data: s }, { data: b }] = await Promise.all([
        client.from('settings').select('*').eq('id', 1).maybeSingle(),
        client.from('blocked_dates').select('blocked_on,reason').order('blocked_on'),
      ])
      if (!alive) return
      if (s) {
        setCapacity(String(s.daily_capacity))
        setDeliveryFee(String(s.delivery_fee))
        setEggless(String(s.eggless_surcharge))
        setPincodes((s.serviceable_pincodes ?? []).join(', '))
        setStdHours(String(s.standard_lead_hours))
        setCustomHours(String(s.custom_lead_hours))
      }
      setBlocked((b ?? []) as BlockedRow[])
      setLoading(false)
    })()

    return () => {
      alive = false
    }
  }, [])

  async function saveSettings(e: FormEvent) {
    e.preventDefault()
    if (!supabase) return
    const cap = Number(capacity)
    const fee = Number(deliveryFee)
    const egg = Number(eggless)
    const std = Number(stdHours)
    const cst = Number(customHours)
    if ([cap, fee, egg, std, cst].some((n) => Number.isNaN(n) || n < 0)) {
      setMsg('All numbers must be 0 or higher.')
      return
    }
    const list = pincodes
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (list.some((p) => !/^[0-9]{6}$/.test(p))) {
      setMsg('Every pincode must be 6 digits (e.g., 560001, 560002).')
      return
    }

    setSaving(true)
    setMsg('')
    const { error } = await supabase
      .from('settings')
      .update({
        daily_capacity: cap,
        delivery_fee: fee,
        eggless_surcharge: egg,
        serviceable_pincodes: list,
        standard_lead_hours: std,
        custom_lead_hours: cst,
      })
      .eq('id', 1)
    setSaving(false)
    setMsg(error?.message ?? 'Store settings saved.')
  }

  async function addBlockedDate(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !blockDate) return
    setMsg('')
    const reason = blockReason.trim() || null
    const { error } = await supabase
      .from('blocked_dates')
      .upsert({ blocked_on: blockDate, reason }, { onConflict: 'blocked_on' })
    if (error) {
      setMsg(error.message)
      return
    }
    setBlocked((prev) =>
      [...prev.filter((d) => d.blocked_on !== blockDate), { blocked_on: blockDate, reason }].sort((a, b) =>
        a.blocked_on.localeCompare(b.blocked_on),
      ),
    )
    setBlockDate('')
    setBlockReason('')
    setMsg(`Blocked ${blockDate}.`)
  }

  async function unblockDate(date: string) {
    if (!supabase) return
    setMsg('')
    const { error } = await supabase.from('blocked_dates').delete().eq('blocked_on', date)
    if (error) {
      setMsg(error.message)
      return
    }
    setBlocked((prev) => prev.filter((d) => d.blocked_on !== date))
    setMsg(`Unblocked ${date}.`)
  }

  const input = 'min-h-[44px] w-full rounded-xl border border-ink/25 bg-white px-3 text-sm'

  if (loading) return <Card><p role="status">Loading settings…</p></Card>

  return (
    <div className="grid gap-6">
      {msg && (
        <p role="status" className="rounded-xl bg-cream p-3 text-sm font-bold text-berry shadow-soft">
          {msg}
        </p>
      )}

      <Card>
        <h2 className="text-xl font-black text-coral">Bakery settings</h2>
        <form onSubmit={saveSettings} className="mt-4 grid gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1 text-sm font-bold">
              Daily capacity (orders/day)
              <input type="number" min={0} className={input} value={capacity} onChange={(e) => setCapacity(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-bold">
              Delivery fee (₹)
              <input type="number" min={0} className={input} value={deliveryFee} onChange={(e) => setDeliveryFee(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-bold">
              Eggless surcharge (₹)
              <input type="number" min={0} className={input} value={eggless} onChange={(e) => setEggless(e.target.value)} />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-sm font-bold">
              Standard notice (hours)
              <input type="number" min={0} className={input} value={stdHours} onChange={(e) => setStdHours(e.target.value)} />
            </label>
            <label className="grid gap-1 text-sm font-bold">
              Custom/tiered notice (hours)
              <input type="number" min={0} className={input} value={customHours} onChange={(e) => setCustomHours(e.target.value)} />
            </label>
          </div>

          <label className="grid gap-1 text-sm font-bold">
            Serviceable pincodes (comma-separated; leave empty to allow all)
            <textarea
              rows={2}
              className="w-full rounded-xl border border-ink/25 bg-white p-3 text-sm"
              placeholder="560001, 560002, 560003"
              value={pincodes}
              onChange={(e) => setPincodes(e.target.value)}
            />
          </label>

          <div>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving…' : 'Save settings'}
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        <h2 className="text-xl font-black text-coral">Blocked dates</h2>
        <form onSubmit={addBlockedDate} className="mt-4 grid gap-2 sm:grid-cols-[170px_1fr_auto] sm:items-end">
          <label className="grid gap-1 text-xs font-bold">
            Date to block
            <input type="date" required className={input} value={blockDate} onChange={(e) => setBlockDate(e.target.value)} />
          </label>
          <label className="grid gap-1 text-xs font-bold">
            Reason (optional)
            <input className={input} value={blockReason} onChange={(e) => setBlockReason(e.target.value)} placeholder="Holiday / sold out" />
          </label>
          <Button type="submit">Block date</Button>
        </form>

        <ul className="mt-4 divide-y divide-ink/15">
          {blocked.length === 0 && <li className="py-2 text-sm text-ink/70">No blocked dates.</li>}
          {blocked.map((b) => (
            <li key={b.blocked_on} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
              <div>
                <span className="font-bold">{formatDisplayDate(b.blocked_on)}</span>
                {b.reason && <span className="ml-2 text-ink/75">({b.reason})</span>}
              </div>
              <Button type="button" variant="ghost" onClick={() => void unblockDate(b.blocked_on)}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
