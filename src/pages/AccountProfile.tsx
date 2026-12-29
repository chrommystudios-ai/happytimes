import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Bell, Check, Mail, Phone, ShieldAlert, Trash2, User, X } from 'lucide-react'
import Button from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { normalizeIndianPhone } from '../features/checkout/schema'
import { openCookiePreferences } from '../lib/consent'
import { supabase } from '../lib/supabase'

interface DeletionRequestRow {
  id: string
  status: 'pending' | 'completed' | 'cancelled'
  reason: string | null
  created_at: string
  resolved_at: string | null
}

export default function AccountProfile() {
  const { user, profile, updateProfile, updateEmailNotifications } = useAuth()
  const [fullName, setFullName] = useState(profile?.full_name ?? user?.fullName ?? '')
  const [phone, setPhone] = useState(profile?.phone ?? '')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [err, setErr] = useState('')

  const [emailBusy, setEmailBusy] = useState(false)
  const [emailMsg, setEmailMsg] = useState('')

  const [deletionReq, setDeletionReq] = useState<DeletionRequestRow | null>(null)
  const [delReason, setDelReason] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const [delBusy, setDelBusy] = useState(false)
  const [delMsg, setDelMsg] = useState('')
  const [delErr, setDelErr] = useState('')

  const emailOn = profile?.email_notifications !== false

  useEffect(() => {
    if (!supabase || !user?.id) return
    let alive = true
    void supabase
      .from('data_deletion_requests')
      .select('id,status,reason,created_at,resolved_at')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (alive && data) setDeletionReq(data as DeletionRequestRow)
      })
    return () => {
      alive = false
    }
  }, [user?.id])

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

  async function onToggleEmail(next: boolean) {
    setEmailBusy(true)
    setEmailMsg('')
    const error = await updateEmailNotifications(next)
    setEmailBusy(false)
    if (error) setEmailMsg(error)
    else setEmailMsg(next ? 'Order email updates enabled.' : 'Unsubscribed from Happy Times email updates.')
  }

  async function onRequestDeletion(e: FormEvent) {
    e.preventDefault()
    if (!supabase || delBusy) return
    setDelErr('')
    setDelMsg('')
    setDelBusy(true)
    const { data, error } = await supabase.rpc('request_data_deletion', {
      p_reason: delReason.trim() || null,
    })
    setDelBusy(false)
    if (error) {
      setDelErr(error.message)
      return
    }
    if (data) setDeletionReq(data as DeletionRequestRow)
    setPhone('')
    setConfirmDel(false)
    setDelReason('')
    setDelMsg(
      'Deletion request submitted. Saved addresses, mobile number, and email subscriptions have been cleared immediately; complete order PII erasure will follow upon admin review.',
    )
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

        <div className="mt-6 grid gap-5">
          <Card>
            <form onSubmit={(e) => void onSubmit(e)} className="grid gap-4">
              <div className="flex items-center gap-3 rounded-2xl bg-pink/40 p-3.5 text-sm">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white text-berry shadow-soft">
                  <Mail size={16} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-ink/75">Google Email</p>
                  <p className="truncate font-bold text-ink">{user?.email}</p>
                </div>
              </div>

              <label className="grid gap-1.5 text-xs font-bold text-ink/85">
                Full name *
                <div className="relative">
                  <User
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-berry/75"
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

              <label className="grid gap-1.5 text-xs font-bold text-ink/85">
                Mobile number *
                <div className="relative">
                  <Phone
                    size={15}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-berry/75"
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

          {/* Email notifications & Cookie controls */}
          <Card id="notifications" className="grid gap-3">
            <div className="flex items-center gap-2 border-b border-ink/10 pb-2.5">
              <Bell size={16} className="text-berry" aria-hidden="true" />
              <h2 className="text-lg font-black text-coral">Notifications &amp; privacy</h2>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-xs leading-relaxed text-ink/85">
                <p className="font-black text-ink">Order &amp; status emails</p>
                <p>Receive email receipts and kitchen status updates when placing an order.</p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={emailOn}
                disabled={emailBusy}
                onClick={() => void onToggleEmail(!emailOn)}
                className={`inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-full border px-4 text-xs font-bold transition ${
                  emailOn
                    ? 'border-berry bg-berry text-white'
                    : 'border-berry/30 bg-white text-berry hover:bg-pink'
                }`}
              >
                {emailBusy ? 'Saving…' : emailOn ? 'Emails enabled' : 'Unsubscribed'}
              </button>
            </div>

            {emailMsg && (
              <p role="status" className="rounded-xl bg-pink/50 px-3 py-2 text-xs font-bold text-berry">
                {emailMsg}
              </p>
            )}

            <div className="flex flex-wrap gap-3 border-t border-ink/10 pt-3 text-xs font-bold text-berry">
              <button type="button" onClick={openCookiePreferences} className="underline">
                Manage cookie preferences
              </button>
              <Link to="/privacy" className="underline">
                Privacy Policy
              </Link>
              <Link to="/cookies" className="underline">
                Cookie Policy
              </Link>
            </div>
          </Card>

          {/* Self-service Data Deletion Request */}
          <Card id="deletion" className="grid gap-3">
            <div className="flex items-center gap-2 border-b border-ink/10 pb-2.5">
              <ShieldAlert size={16} className="text-berry" aria-hidden="true" />
              <h2 className="text-lg font-black text-coral">Data deletion request</h2>
            </div>

            <p className="text-xs leading-relaxed text-ink/85">
              Submitting a deletion request immediately removes your saved delivery addresses, clears your stored mobile
              number, unsubscribes order emails, and queues personal details on finished orders for complete
              anonymization.
            </p>

            {delMsg && (
              <p role="status" className="rounded-xl bg-[#DFF2E6] px-3.5 py-2.5 text-xs font-bold text-[#1D6B4A]">
                {delMsg}
              </p>
            )}
            {delErr && (
              <p role="alert" className="rounded-xl bg-[#FBE0DC] px-3.5 py-2.5 text-xs font-bold text-[#A2293E]">
                {delErr}
              </p>
            )}

            {deletionReq && deletionReq.status === 'pending' ? (
              <div className="rounded-2xl border border-berry/20 bg-pink/40 p-3.5 text-xs">
                <p className="font-black text-berry">Deletion request in progress</p>
                <p className="mt-0.5 text-ink/80">
                  Submitted on {new Date(deletionReq.created_at).toLocaleDateString('en-IN')}. Your saved addresses and
                  email subscription have been cleared; owner review will finalize anonymization.
                </p>
              </div>
            ) : !confirmDel ? (
              <div>
                <button
                  type="button"
                  onClick={() => setConfirmDel(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border-2 border-berry bg-white px-4 text-xs font-bold text-berry transition hover:bg-pink"
                >
                  <Trash2 size={14} aria-hidden="true" />
                  Request account data deletion
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void onRequestDeletion(e)} className="grid gap-3 rounded-2xl border border-berry/20 bg-pink/30 p-3.5">
                <label className="grid gap-1 text-xs font-bold text-ink">
                  Reason (optional)
                  <input
                    value={delReason}
                    onChange={(e) => setDelReason(e.target.value)}
                    placeholder="No longer using the service"
                    className="min-h-[40px] rounded-xl border border-ink/20 bg-white px-3 text-xs focus:border-berry focus:outline-none"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <Button type="submit" disabled={delBusy} className="min-h-[38px] text-xs">
                    {delBusy ? 'Submitting…' : 'Confirm deletion request'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => setConfirmDel(false)}
                    className="min-h-[38px] text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      </div>
    </StripedSection>
  )
}
