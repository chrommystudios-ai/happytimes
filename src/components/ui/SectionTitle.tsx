import type { ReactNode } from 'react'

export default function SectionTitle({ children, as: Tag = 'h2' }: { children: ReactNode; as?: 'h1' | 'h2' | 'h3' }) {
  return (
    <div className="text-center">
      <Tag className="pt-1 font-script text-4xl leading-[1.35] text-coral">{children}</Tag>
      <hr className="mx-auto mt-2 w-full max-w-xs border-t border-ink/70" />
    </div>
  )
}
