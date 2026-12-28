import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { normalizeIndianPhone } from '../features/checkout/schema'
import { supabase } from '../lib/supabase'

export interface AddressRecord {
  id: string
  label: string
  recipient_name: string
  phone: string
  address: string
  landmark: string | null
  pincode: string
  is_default: boolean
}

export default function AccountAddresses() {
  const { user, profile } = useAuth()
  const [list, setList] = useState<AddressRecord[]>([])
  const [loadedUid, setLoadedUid] = useState('')
  const [label, setLabel] = useState('Home')
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [address, setAddress] = useState('')
  const [landmark, setLandmark] = useState('')
  const [pincode, setPincode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const uid = user?.id ?? ''
  const loading = Boolean(supabase && uid && loadedUid !== uid)

  useEffect(() => {
    if (!supabase || !uid) return
    let alive = true
    void supabase
      .from('user_addresses')
      .select('id,label,recipient_name,phone,address,landmark,pincode,is_default')
      .order('is_default', { ascending: false })
      .order('created_at', { ascending: false })
      .then(({ data, error }) => {
        if (!alive) return
        if (error) setErr(error.message)
        else setList((data ?? []) as AddressRecord[])
        setLoadedUid(uid)
      })
    return () => {
      alive = false
    }
  }, [uid])

  async function onAdd(e: FormEvent) {
    e.preventDefault()
    if (!supabase || !uid) return
    setErr('')
    setMsg('')

    const cleanPhone = normalizeIndianPhone(phone)
    if (name.trim().length < 2) return setErr('Enter recipient name.')
    if (!/^[6-9][0-9]{9}$/.test(cleanPhone)) return setErr('Enter a valid 10-digit Indian mobile number.')
    if (address.trim().length < 6) return setErr('Enter the full delivery address.')
    if (!/^[0-9]{6}$/.test(pincode.trim())) return setErr('Enter a 6-digit pincode.')

    setBusy(true)
    const { data, error } = await supabase
      .from('user_addresses')
      .insert({
        user_id: uid,
        label: label.trim() || 'Home',
        recipient_name: name.trim(),
        phone: cleanPhone,
        address: address.trim(),
        landmark: landmark.trim() || null,
        pincode: pincode.trim(),
        is_default: list.length === 0,
      })
      .select('id,label,recipient_name,phone,address,landmark,pincode,is_default')
      .single()
    setBusy(false)

    if (error || !data) {
      setErr(error?.message ?? 'Could not save address.')
      return
    }
    setList((prev) => [data as AddressRecord, ...prev])
    setAddress('')
    setLandmark('')
    setPincode('')
    setMsg('Address saved.')
  }

  async function setDefault(id: string) {
    if (!supabase || !uid) return
    setErr('')
    await supabase.from('user_addresses').update({ is_default: false }).eq('user_id', uid)
    const { error } = await supabase.from('user_addresses').update({ is_default: true }).eq('id', id)
    if (error) setErr(error.message)
    else setList((prev) => prev.map((a) => ({ ...a, is_default: a.id === id })))
  }

  async function onDelete(id: string) {
    if (!supabase) return
    const { error } = await supabase.from('user_addresses').delete().eq('id', id)
    if (error) setErr(error.message)
    else setList((prev) => prev.filter((a) => a.id !== id))
  }

  const inputCls = 'min-h-[44px] w-full rounded-xl border border-ink/30 bg-white px-3 text-sm'

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <Link to="/account" className="text-sm font-bold text-berry underline">
          ← Back to account
        </Link>
        <div className="mt-3">
          <SectionTitle as="h1">Saved addresses</SectionTitle>
        </div>

        <div className="mt-6 grid gap-5">
          {loading ? (
            <Card><p role="status">Loading addresses…</p></Card>
          ) : list.length === 0 ? (
            <Card><p className="text-sm text-ink/75">No saved addresses yet. Add one below for faster checkout.</p></Card>
          ) : (
            list.map((a) => (
              <Card key={a.id} className="grid gap-2 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-black text-coral">{a.label}</span>
                  {a.is_default && (
                    <span className="rounded-full bg-berry px-2.5 py-0.5 text-xs font-bold text-white">Default</span>
                  )}
                </div>
                <p className="font-bold">{a.recipient_name} · {a.phone}</p>
                <p>{a.address}{a.landmark ? `, ${a.landmark}` : ''} — {a.pincode}</p>
                <div className="flex flex-wrap gap-3 pt-1 text-xs font-bold text-berry">
                  {!a.is_default && (
                    <button type="button" className="underline" onClick={() => void setDefault(a.id)}>
                      Set default
                    </button>
                  )}
                  <button type="button" className="underline" onClick={() => void onDelete(a.id)}>
                    Delete
                  </button>
                </div>
              </Card>
            ))
          )}

          <Card>
            <h2 className="text-lg font-black text-coral">Add new address</h2>
            <form onSubmit={(e) => void onAdd(e)} className="mt-4 grid gap-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="grid gap-1 text-xs font-bold">
                  Label
                  <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Home / Work" className={inputCls} />
                </label>
                <label className="grid gap-1 text-xs font-bold">
                  Recipient name *
                  <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
                </label>
                <label className="grid gap-1 text-xs font-bold">
                  Mobile number *
                  <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
                </label>
              </div>
              <label className="grid gap-1 text-xs font-bold">
                Delivery address *
                <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className={inputCls} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1 text-xs font-bold">
                  Landmark
                  <input value={landmark} onChange={(e) => setLandmark(e.target.value)} className={inputCls} />
                </label>
                <label className="grid gap-1 text-xs font-bold">
                  Pincode *
                  <input inputMode="numeric" maxLength={6} value={pincode} onChange={(e) => setPincode(e.target.value)} className={inputCls} />
                </label>
              </div>

              {msg && <p role="status" className="rounded-xl bg-pink/70 p-3 text-sm font-bold text-berry">{msg}</p>}
              {err && <p role="alert" className="rounded-xl bg-pink p-3 text-sm font-bold text-berry">{err}</p>}

              <Button type="submit" disabled={busy}>
                {busy ? 'Saving…' : 'Save address'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </StripedSection>
  )
}
