import {
  formatDateTimeIST,
  statusStepsFor,
  type FulfillmentType,
  type OrderStatus,
  type OrderStatusHistoryRecord,
} from './orderTypes'

interface Props {
  status: OrderStatus
  fulfillmentType?: FulfillmentType
  history: OrderStatusHistoryRecord[]
}

export default function StatusTimeline({ status, fulfillmentType, history }: Props) {
  const steps = statusStepsFor(fulfillmentType)
  const timeByStatus = new Map<OrderStatus, string>()
  for (const h of history) {
    if (!timeByStatus.has(h.status)) timeByStatus.set(h.status, h.changed_at)
  }

  if (status === 'cancelled') {
    const cancelledAt = timeByStatus.get('cancelled')
    return (
      <div className="rounded-xl border-2 border-berry/40 bg-pink/60 p-4">
        <p className="font-bold text-berry">This order was cancelled</p>
        {cancelledAt && <p className="mt-1 text-xs text-ink/75">Cancelled on {formatDateTimeIST(cancelledAt)}</p>}
      </div>
    )
  }

  const currentIdx = steps.findIndex((s) => s.key === status)

  return (
    <ol className="space-y-3" aria-label="Order progress">
      {steps.map((step, idx) => {
        const reached = idx <= currentIdx
        const active = idx === currentIdx
        const ts = timeByStatus.get(step.key)
        return (
          <li
            key={step.key}
            aria-current={active ? 'step' : undefined}
            className="flex items-start gap-3"
          >
            <div className="flex flex-col items-center pt-0.5">
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs font-bold ${
                  active
                    ? 'border-berry bg-berry text-white ring-4 ring-pink'
                    : reached
                      ? 'border-berry bg-berry text-white'
                      : 'border-ink/25 bg-white text-ink/40'
                }`}
              >
                {reached ? '✓' : idx + 1}
              </span>
              {idx < steps.length - 1 && (
                <span className={`mt-1 h-5 w-0.5 ${idx < currentIdx ? 'bg-berry' : 'bg-ink/20'}`} />
              )}
            </div>

            <div className="flex-1 pb-1">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className={`text-sm font-bold ${reached ? 'text-ink' : 'text-ink/50'}`}>{step.label}</p>
                {ts && <span className="text-xs text-ink/70">{formatDateTimeIST(ts)}</span>}
              </div>
              <p className={`text-xs ${reached ? 'text-ink/75' : 'text-ink/45'}`}>{step.hint}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
