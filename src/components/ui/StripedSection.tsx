import type { ComponentPropsWithoutRef } from 'react'

export default function StripedSection({
  children,
  className = '',
  ...rest
}: ComponentPropsWithoutRef<'section'>) {
  return (
    <section className={`stripes w-full min-w-0 ${className}`} {...rest}>
      {children}
    </section>
  )
}
