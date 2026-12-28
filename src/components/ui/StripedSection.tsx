import type { ComponentPropsWithoutRef } from 'react'

export default function StripedSection({
  children,
  className = '',
  ...rest
}: ComponentPropsWithoutRef<'section'>) {
  return (
    <section className={`stripes ${className}`} {...rest}>
      {children}
    </section>
  )
}
