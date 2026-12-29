import { Link } from 'react-router-dom'
import { ChevronRight, LayoutDashboard, LogOut, MapPin, Package, UserCog } from 'lucide-react'
import LoyaltyStampCard from '../components/LoyaltyStampCard'
import { ButtonLink } from '../components/ui/Button'
import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'
import { useAuth } from '../features/auth/AuthContext'

export default function Account() {
  const { user, profile, isAdmin, signOut } = useAuth()
  const displayName = profile?.full_name || user?.fullName || 'Happy Times Customer'
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join('') || 'HT'

  const links = [
    {
      to: '/account/orders',
      title: 'My orders',
      desc: 'Track deliveries, reorder cakes, or cancel placed orders',
      icon: Package,
    },
    {
      to: '/account/addresses',
      title: 'Saved addresses',
      desc: 'Manage delivery locations and your default address',
      icon: MapPin,
    },
    {
      to: '/account/profile',
      title: 'Manage account & privacy',
      desc: 'Update contact details, email preferences, or request data deletion',
      icon: UserCog,
    },
  ]

  return (
    <StripedSection className="min-h-[65vh] px-4 py-8">
      <div className="mx-auto w-full min-w-0 max-w-2xl">
        <SectionTitle as="h1">My account</SectionTitle>

        <div className="mt-6 grid min-w-0 gap-5">
          {/* Profile Banner */}
          <Card className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5">
              <span
                aria-hidden="true"
                className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-berry text-lg font-black text-white shadow-soft"
              >
                {initials}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-lg font-black text-ink">{displayName}</p>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      isAdmin ? 'bg-berry text-white' : 'bg-pink text-berry'
                    }`}
                  >
                    {isAdmin ? 'Admin' : 'Customer'}
                  </span>
                </div>
                <p className="truncate text-sm text-ink/75">{user?.email}</p>
                {profile?.phone && <p className="text-xs font-bold text-berry">{profile.phone}</p>}
              </div>
            </div>

            <button
              type="button"
              onClick={() => void signOut()}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 self-start whitespace-nowrap rounded-full border border-berry/25 bg-white px-3.5 text-xs font-bold text-berry transition hover:bg-pink sm:self-center"
            >
              <LogOut size={13} aria-hidden="true" />
              Sign out
            </button>
          </Card>

          <LoyaltyStampCard />

          {/* Admin Quick Card */}
          {isAdmin && (
            <div className="min-w-0 rounded-[22px] bg-gradient-to-br from-berry to-[#7E1D2F] p-5 text-white shadow-soft">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-pink">
                    <LayoutDashboard size={14} aria-hidden="true" /> Bakery Owner
                  </p>
                  <p className="mt-1 text-lg font-black">Admin dashboard ready</p>
                  <p className="mt-0.5 text-xs text-pink/85">
                    Manage sales analytics, orders, coupons, menu prices, and blocked dates.
                  </p>
                </div>
                <ButtonLink to="/admin" variant="ghost" className="self-start border-white/30 bg-white text-berry hover:bg-pink sm:self-center">
                  Open Dashboard
                </ButtonLink>
              </div>
            </div>
          )}

          {/* Account Navigation Cards */}
          <Card className="min-w-0 !p-2">
            <ul className="divide-y divide-ink/10">
              {links.map((item) => (
                <li key={item.to} className="min-w-0">
                  <Link
                    to={item.to}
                    className="flex items-center justify-between gap-3 rounded-2xl p-3.5 transition hover:bg-pink/35"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                      <span
                        aria-hidden="true"
                        className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-pink text-berry"
                      >
                        <item.icon size={18} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-ink">{item.title}</p>
                        <p className="text-xs leading-snug text-ink/70">{item.desc}</p>
                      </div>
                    </div>
                    <ChevronRight size={17} className="shrink-0 text-berry/60" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
    </StripedSection>
  )
}
