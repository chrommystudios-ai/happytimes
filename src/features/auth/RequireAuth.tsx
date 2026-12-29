import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import Card from '../../components/ui/Card'
import SectionTitle from '../../components/ui/SectionTitle'
import { ListPageSkeleton } from '../../components/ui/Skeleton'
import StripedSection from '../../components/ui/StripedSection'
import { useAuth } from './AuthContext'
import LoginPanel from './LoginPanel'

export default function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, profileLoading, needsProfile } = useAuth()
  const loc = useLocation()

  if (loading || (user && profileLoading)) {
    return (
      <StripedSection className="min-h-[60vh] px-4 py-8">
        <div className="mx-auto max-w-3xl">
          <ListPageSkeleton tiles={0} rows={3} />
        </div>
      </StripedSection>
    )
  }

  if (!user || needsProfile) {
    return (
      <StripedSection className="min-h-[65vh] px-4 py-8">
        <div className="mx-auto max-w-lg">
          <SectionTitle as="h1">{needsProfile ? 'Complete profile' : 'Sign in required'}</SectionTitle>
          <Card className="mt-6">
            <LoginPanel
              title="Sign in to continue"
              note="Continue with your Google account. Your cart stays safely saved."
              returnTo={loc.pathname + loc.search}
            />
          </Card>
        </div>
      </StripedSection>
    )
  }

  return <>{children}</>
}
