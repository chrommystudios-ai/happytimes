import type { ReactNode } from 'react'

export default function SectionTitle({ children, as: Tag = 'h2' }: { children: ReactNode; as?: 'h1' | 'h2' | 'h3' }) {
  return (
    <div className="text-center">
      <Tag className="font-script text-4xl text-coral">{children}</Tag>
      <hr className="mx-auto mt-2 w-full max-w-xs border-t border-ink/70" />
    </div>
  )
}
