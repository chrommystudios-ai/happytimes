import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Check, Mail, Phone, User, X } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { normalizeIndianPhone } from '../features/checkout/schema'

export default function AccountProfile() {
  const { user, profile, updateProfile } = useAuth()
  const [fullName, setFullName] = useState(profile?.full_name ?? user?.fullName ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  async function onSubmit(e: FormEvent) {
    e.preventDefault()
    setMsg('')
    setErr('')
    if (fullName.trim().length < 2) {
      setErr('Please enter your full name (at least 2 characters).')
      return
    }
    const normalized = normalizeIndianPhone(phone)
    if (!/^[6-9][0-9]{9}$/.test(normalized)) {
      setErr('Please enter a valid 10-digit Indian mobile number.')
      return
    }
    setBusy(true)
    const error = await updateProfile(fullName.trim(), normalized)
    setBusy(false)
    if (error) setErr(error)
    else setMsg('Profile updated.')
  }

  const inputCls =
    'min-h-[44px] w-full rounded-xl border border-ink/20 bg-white pl-10 pr-3.5 text-sm focus:border-berry focus:outline-none'

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-xl">
        <Link
          to="/account"
          className="inline-flex items-center gap-1.5 rounded-full bg-cream px-3.5 py-1.5 text-xs font-bold text-berry shadow-soft transition hover:bg-pink"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back to account
        </Link>

        <div className="mt-4">
          <SectionTitle as="h1">Manage account</SectionTitle>
        </div>

        <Card className="mt-6">
          <form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
            <div className="flex items-center gap-3 rounded-2xl bg-pink/40 p-3.5 text-sm">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-berry shadow-soft">
                <Mail size={16} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink/65">Google Email</p>
                <p className="truncate font-bold text-ink">{user?.email}</p>
              </div>
            </div>

            <label className="grid gap-1.5 text-xs font-bold text-ink/80">
              Full name *
              <div className="relative">
                <User
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-berry/65"
                  aria-hidden="true"
                />
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className={inputCls}
                  placeholder="Your full name"
                />
              </div>
            </label>

            <label className="grid gap-1.5 text-xs font-bold text-ink/80">
              Mobile number *
              <div className="relative">
                <Phone
                  size={15}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-berry/65"
                  aria-hidden="true"
                />
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className={inputCls}
                  placeholder="9876543210"
                />
              </div>
            </label>

            {msg && (
              <div role="status" className="flex items-center justify-between gap-2 rounded-xl bg-[#DFF2E6] px-3.5 py-2.5 text-xs font-bold text-[#1D6B4A]">
                <span>{msg}</span>
                <button type="button" aria-label="Dismiss" onClick={() => setMsg('')}>
                  <X size={14} />
                </button>
              </div>
            )}
            {err && (
              <div role="alert" className="flex items-center justify-between gap-2 rounded-xl bg-[#FBE0DC] px-3.5 py-2.5 text-xs font-bold text-[#A2293E]">
                <span>{err}</span>
                <button type="button" aria-label="Dismiss" onClick={() => setErr('')}>
                  <X size={14} />
                </button>
              </div>
            )}

            <div className="pt-1">
              <Button type="submit" disabled={busy}>
                <Check size={15} className="mr-1.5" aria-hidden="true" />
                {busy ? 'Saving…' : 'Save changes'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </StripedSection>
  )
}
