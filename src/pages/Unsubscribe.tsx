import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { BellOff, CheckCircle2, MailCheck } from 'lucide-react'
import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'
import { supabase } from '../lib/supabase'

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export default function Unsubscribe() {
  const [params] = useSearchParams()
  const token = params.get('token')?.trim() ?? ''
  const { user, profile, updateEmailNotifications } = useAuth()

  const validFormat = Boolean(token && UUID_RE.test(token))

  const [tokenState, setTokenState] = useState<'idle' | 'working' | 'done' | 'error'>(() =>
    !token ? 'idle' : !validFormat || !supabase ? 'error' : 'working',
  )
  const [tokenMsg, setTokenMsg] = useState(() =>
    !token
      ? ''
      : !validFormat
        ? 'Invalid unsubscribe link format.'
        : !supabase
          ? 'Email preferences service is currently unavailable.'
          : '',
  )
  const [prefBusy, setPrefBusy] = useState(false)
  const [prefMsg, setPrefMsg] = useState('')

  useEffect(() => {
    if (!validFormat || !supabase) return
    let alive = true
    void supabase.rpc('unsubscribe_by_token', { p_token: token }).then(({ data, error }) => {
      if (!alive) return
      if (error) {
        setTokenState('error')
        setTokenMsg(error.message)
        return
      }
      const res = (data ?? {}) as { ok?: boolean; message?: string }
      if (res.ok) {
        setTokenState('done')
        setTokenMsg(res.message || 'You have been unsubscribed from Happy Times email updates.')
      } else {
        setTokenState('error')
        setTokenMsg(res.message || 'Unsubscribe link could not be verified.')
      }
    })
    return () => {
      alive = false
    }
  }, [token, validFormat])

  async function toggleEmail(next: boolean) {
    setPrefBusy(true)
    setPrefMsg('')
    const err = await updateEmailNotifications(next)
    setPrefBusy(false)
    if (err) setPrefMsg(err)
    else setPrefMsg(next ? 'Email notifications re-enabled.' : 'You have been unsubscribed from email updates.')
  }

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-xl">
        <SectionTitle as="h1">Email preferences</SectionTitle>

        <Card className="mt-6 grid gap-4 text-sm leading-relaxed text-ink">
          {tokenState === 'working' && (
            <p role="status" className="text-center font-bold text-berry">
              Updating your email preferences…
            </p>
          )}

          {tokenState === 'done' && (
            <div role="status" className="grid gap-2 rounded-2xl bg-[#DFF2E6] p-4 text-[#1D6B4A]">
              <p className="flex items-center gap-2 font-black">
                <CheckCircle2 size={18} aria-hidden="true" /> Unsubscribed
              </p>
              <p className="text-xs font-medium">{tokenMsg}</p>
            </div>
          )}

          {tokenState === 'error' && (
            <p role="alert" className="rounded-2xl bg-[#FBE0DC] p-4 text-xs font-bold text-[#A2293E]">
              {tokenMsg}
            </p>
          )}

          {user ? (
            <div className="grid gap-3">
              <p className="text-ink/85">
                Signed in as <strong>{user.email}</strong>. Order status email updates are currently{' '}
                <strong className="text-berry">
                  {profile?.email_notifications === false ? 'Paused / Unsubscribed' : 'Enabled'}
                </strong>
                .
              </p>
              {prefMsg && (
                <p role="status" className="rounded-xl bg-pink/50 px-3 py-2 text-xs font-bold text-berry">
                  {prefMsg}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {profile?.email_notifications === false ? (
                  <Button type="button" disabled={prefBusy} onClick={() => void toggleEmail(true)}>
                    <MailCheck size={15} className="mr-1.5" aria-hidden="true" />
                    {prefBusy ? 'Saving…' : 'Enable order emails'}
                  </Button>
                ) : (
                  <Button type="button" variant="ghost" disabled={prefBusy} onClick={() => void toggleEmail(false)}>
                    <BellOff size={15} className="mr-1.5" aria-hidden="true" />
                    {prefBusy ? 'Updating…' : 'Unsubscribe from emails'}
                  </Button>
                )}
                <ButtonLink to="/account/profile" variant="ghost">
                  Manage account
                </ButtonLink>
              </div>
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="text-ink/85">
                Sign in to manage your order email preferences or review your account settings anytime.
              </p>
              <div className="flex flex-wrap gap-2">
                <ButtonLink to="/login?next=/unsubscribe">Sign in to manage preferences</ButtonLink>
                <ButtonLink to="/" variant="ghost">
                  Go home
                </ButtonLink>
              </div>
            </div>
          )}
        </Card>
      </div>
    </StripedSection>
  )
}
