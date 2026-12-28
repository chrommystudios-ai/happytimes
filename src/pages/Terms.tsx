import Card from '../components/ui/Card'
import SectionTitle from '../components/ui/SectionTitle'
import StripedSection from '../components/ui/StripedSection'

export default function Terms() {
  return (
    <StripedSection className="min-h-[60vh] px-4 py-8">
      <div className="mx-auto max-w-2xl">
        <SectionTitle as="h1">Terms &amp; conditions</SectionTitle>
        <Card className="mt-6 space-y-3 text-sm leading-relaxed">
          <p>
            All cakes and brownies are baked fresh to order. Standard orders require at least 48 hours&apos; notice; tiered,
            shaped, or reference-photo orders require at least 72 hours&apos; notice.
          </p>
          <p>
            All prices are in Indian Rupees (INR). Final order totals are calculated and confirmed on the server at checkout.
            Payment is Cash on Delivery only.
          </p>
          <p>
            Delivery slots are subject to daily kitchen capacity and serviceable pincodes.
          </p>
        </Card>
      </div>
    </StripedSection>
  )
}
