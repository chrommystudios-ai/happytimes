import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, MapPin, Plus, Star, Trash2, X } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import { ListPageSkeleton } from '../components/ui/Skeleton'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { COIMBATORE_PIN_RE, normalizeIndianPhone } from '../features/checkout/schema'
import { readCache, writeCache } from '../lib/cache'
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

const EXPO: [number, number, number, number] = [0.16, 1, 0.3, 1]

export default function AccountAddresses() {
  const { user, profile } = useAuth()
  const uid = user?.id ?? ''
  const cached = uid ? readCache<AddressRecord[]>(`user:addresses:${uid}`) : undefined
  const [list, setList] = useState<AddressRecord[]>(() => cached ?? [])
  const [loadedUid, setLoadedUid] = useState(() => (cached && uid ? uid : ''))
  const [showAdd, setShowAdd] = useState(false)
  const [label, setLabel] = useState('Home')
  const [name, setName] = useState(profile?.full_name ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [address, setAddress] = useState('')
  const [landmark, setLandmark] = useState('')
  const [pincode, setPincode] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const loading = Boolean(supabase && uid && loadedUid !== uid && !cached)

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
        else {
          const rows = (data ?? []) as AddressRecord[]
          setList(rows)
          writeCache(`user:addresses:${uid}`, rows)
        }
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
    if (!/^[0-9]{6}$/.test(pincode.trim())) return setErr('Enter a 6-digit Coimbatore pincode.')
    if (!COIMBATORE_PIN_RE.test(pincode.trim())) {
      return setErr('Home delivery is available in Coimbatore only (641xxx pincodes).')
    }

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
    setShowAdd(false)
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

  const inputCls =
    'min-h-[42px] w-full rounded-xl border border-ink/20 bg-white px-3 text-sm focus:border-berry focus:outline-none'

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            to="/account"
            className="inline-flex items-center gap-1.5 rounded-full bg-cream px-3.5 py-1.5 text-xs font-bold text-berry shadow-soft transition hover:bg-pink"
          >
            <ArrowLeft size={14} aria-hidden="true" />
            Back to account
          </Link>

          <Button type="button" onClick={() => setShowAdd((s) => !s)}>
            {showAdd ? <X size={15} className="mr-1.5" /> : <Plus size={15} className="mr-1.5" />}
            {showAdd ? 'Close' : 'Add address'}
          </Button>
        </div>

        <div className="mt-4">
          <SectionTitle as="h1">Saved addresses</SectionTitle>
        </div>

        <div className="mt-6 grid gap-4">
          {msg && (
            <div role="status" className="flex items-center justify-between gap-2 rounded-2xl bg-[#DFF2E6] px-4 py-3 text-xs font-bold text-[#1D6B4A]">
              <span>{msg}</span>
              <button type="button" aria-label="Dismiss" onClick={() => setMsg('')}>
                <X size={14} />
              </button>
            </div>
          )}
          {err && (
            <div role="alert" className="flex items-center justify-between gap-2 rounded-2xl bg-[#FBE0DC] px-4 py-3 text-xs font-bold text-[#A2293E]">
              <span>{err}</span>
              <button type="button" aria-label="Dismiss" onClick={() => setErr('')}>
                <X size={14} />
              </button>
            </div>
          )}

          <AnimatePresence initial={false}>
            {(showAdd || (!loading && list.length === 0)) && (
              <motion.div
                initial={{ opacity: 0, y: -8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.25, ease: EXPO }}
              >
                <Card>
                  <h2 className="text-lg font-black text-coral">Add new address</h2>
                  <form onSubmit={(e) => void onAdd(e)} className="mt-4 grid gap-3">
                    <div className="grid gap-3 sm:grid-cols-3">
                      <label className="grid gap-1 text-xs font-bold text-ink/80">
                        Label
                        <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Home / Work" className={inputCls} />
                      </label>
                      <label className="grid gap-1 text-xs font-bold text-ink/80">
                        Recipient name *
                        <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
                      </label>
                      <label className="grid gap-1 text-xs font-bold text-ink/80">
                        Mobile number *
                        <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
                      </label>
                    </div>
                    <label className="grid gap-1 text-xs font-bold text-ink/80">
                      Delivery address *
                      <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full rounded-xl border border-ink/20 bg-white p-3 text-sm focus:border-berry focus:outline-none" />
                    </label>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-1 text-xs font-bold text-ink/80">
                        Landmark
                        <input value={landmark} onChange={(e) => setLandmark(e.target.value)} className={inputCls} />
                      </label>
                      <label className="grid gap-1 text-xs font-bold text-ink/80">
                        Pincode (Coimbatore only) *
                        <input inputMode="numeric" maxLength={6} placeholder="641023" value={pincode} onChange={(e) => setPincode(e.target.value)} className={inputCls} />
                      </label>
                    </div>

                    <div>
                      <Button type="submit" disabled={busy}>
                        <Check size={15} className="mr-1.5" aria-hidden="true" />
                        {busy ? 'Saving…' : 'Save address'}
                      </Button>
                    </div>
                  </form>
                </Card>
              </motion.div>
            )}
          </AnimatePresence>

          {loading ? (
            <ListPageSkeleton tiles={0} rows={3} />
          ) : list.length === 0 ? (
            <Card><p className="text-sm text-ink/70">No saved addresses yet. Add one above for faster checkout.</p></Card>
          ) : (
            <Card className="!p-2">
              <ul className="divide-y divide-ink/10">
                {list.map((a) => (
                  <li key={a.id} className="flex flex-wrap items-start justify-between gap-3 rounded-2xl p-3.5 transition hover:bg-pink/25">
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        aria-hidden="true"
                        className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${
                          a.is_default ? 'bg-berry text-white' : 'bg-pink text-berry'
                        }`}
                      >
                        <MapPin size={17} />
                      </span>

                      <div className="min-w-0 text-sm">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-ink">{a.label}</span>
                          {a.is_default && (
                            <span className="rounded-full bg-berry px-2.5 py-0.5 text-[11px] font-bold text-white">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs font-bold text-ink/80">
                          {a.recipient_name} · {a.phone}
                        </p>
                        <p className="mt-0.5 text-xs text-ink/70">
                          {a.address}
                          {a.landmark ? `, ${a.landmark}` : ''} — {a.pincode}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {!a.is_default && (
                        <button
                          type="button"
                          onClick={() => void setDefault(a.id)}
                          className="inline-flex h-8 items-center gap-1 rounded-full border border-berry/25 bg-white px-3 text-xs font-bold text-berry transition hover:bg-pink"
                        >
                          <Star size={12} aria-hidden="true" />
                          Set default
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete ${a.label}`}
                        onClick={() => void onDelete(a.id)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-berry/20 bg-white text-berry/75 transition hover:bg-pink hover:text-berry"
                      >
                        <Trash2 size={13} aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </StripedSection>
  )
}
