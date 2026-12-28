import Button, { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'

export default function Account() {
  const { user, profile, isAdmin, signOut } = useAuth()

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <SectionTitle as="h1">My account</SectionTitle>

        <Card className="mt-6 grid gap-5">
          <div className="flex flex-wrap items-start justify-between gap-2 border-b border-ink/15 pb-4">
            <div>
              <p className="text-lg font-black text-coral">{profile?.full_name || 'Happy Times Customer'}</p>
              <p className="text-sm text-ink/80">{user?.email}</p>
              {profile?.phone && <p className="text-sm text-ink/80">{profile.phone}</p>}
            </div>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                isAdmin ? 'bg-berry text-white' : 'bg-pink text-berry'
              }`}
            >
              {isAdmin ? 'Admin' : 'Customer'}
            </span>
          </div>

          {isAdmin && (
            <div className="rounded-xl border border-berry/25 bg-pink/60 p-4 text-sm">
              <p className="font-black text-berry">Admin access verified</p>
              <p className="mt-1 text-ink/80">
                View new orders, customer list, baking statuses, menu prices, and blocked dates.
              </p>
              <ButtonLink to="/admin" className="mt-3 w-full">
                Open Admin Dashboard
              </ButtonLink>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <ButtonLink to="/account/orders" variant={isAdmin ? 'ghost' : 'primary'} className="w-full">
              My orders
            </ButtonLink>
            <ButtonLink to="/account/addresses" variant="ghost" className="w-full">
              Saved addresses
            </ButtonLink>
            <ButtonLink to="/account/profile" variant="ghost" className="w-full">
              Edit profile
            </ButtonLink>
          </div>

          <div className="border-t border-ink/15 pt-3">
            <Button type="button" variant="ghost" onClick={() => void signOut()}>
              Logout &amp; clear browser cart
            </Button>
          </div>
        </Card>
      </div>
    </StripedSection>
  )
}
