import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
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

  const inputCls = 'min-h-[44px] w-full rounded-xl border border-ink/30 bg-white px-3.5 text-sm'

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-xl">
        <Link to="/account" className="text-sm font-bold text-berry underline">
          ← Back to account
        </Link>
        <div className="mt-3">
          <SectionTitle as="h1">Profile</SectionTitle>
        </div>

        <Card className="mt-6">
          <form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
            <div className="text-sm">
              <p className="font-bold text-ink/70">Google Email</p>
              <p className="font-bold">{user?.email}</p>
            </div>

            <label className="grid gap-1 text-sm font-bold">
              Full name *
              <input value={fullName} onChange={(e) => setFullName(e.target.value)} className={inputCls} />
            </label>

            <label className="grid gap-1 text-sm font-bold">
              Mobile number *
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
            </label>

            {msg && <p role="status" className="rounded-xl bg-pink/70 p-3 text-sm font-bold text-berry">{msg}</p>}
            {err && <p role="alert" className="rounded-xl bg-pink p-3 text-sm font-bold text-berry">{err}</p>}

            <Button type="submit" disabled={busy}>
              {busy ? 'Saving…' : 'Save changes'}
            </Button>
          </form>
        </Card>
      </div>
    </StripedSection>
  )
}
