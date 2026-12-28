import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'

export default function Privacy() {
  return (
    <StripedSection className="min-h-[60vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <SectionTitle as="h1">Privacy policy</SectionTitle>
        <Card className="mt-6 space-y-3 text-sm leading-relaxed">
          <p>
            We collect only the details needed to bake and deliver your order: your name, phone number, delivery address,
            email address, and any cake customisations or reference photos you upload.
          </p>
          <p>
            Orders and reference photos are protected by database access rules so only you and the bakery administrator can view them.
          </p>
          <p>
            Your cart is stored locally in your browser so it stays intact while you browse or sign in, and is cleared when you log out.
          </p>
        </Card>
      </div>
    </StripedSection>
  )
}
