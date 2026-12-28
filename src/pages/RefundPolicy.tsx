import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'

export default function RefundPolicy() {
  return (
    <StripedSection className="min-h-[60vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <SectionTitle as="h1">Cancellation &amp; refund policy</SectionTitle>
        <Card className="mt-6 space-y-3 text-sm leading-relaxed">
          <p>
            Because every order is Cash on Delivery, no online prepayment is collected.
          </p>
          <p>
            You may cancel an order directly from your account while its status is still <strong>Placed</strong>. Once the
            bakery confirms the order and begins preparation, cancellations are handled directly with the bakery owner.
          </p>
        </Card>
      </div>
    </StripedSection>
  )
}
