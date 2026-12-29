import type { ButtonHTMLAttributes } from 'react'
import { Link, type LinkProps } from 'react-router-dom'

type Variant = 'primary' | 'ghost'
const base =
  'inline-flex min-h-[44px] shrink-0 whitespace-nowrap items-center justify-center rounded-full px-5 py-2 text-sm font-bold transition-[transform,background-color,color,opacity] duration-150 ease-out hover:-translate-y-0.5 active:scale-[0.97] sm:px-6 sm:text-base'
const variants: Record<Variant, string> = {
  primary: 'bg-berry text-white shadow-soft',
  ghost: 'border-2 border-berry bg-transparent text-berry',
}

export default function Button({
  variant = 'primary',
  className = '',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={`${base} ${variants[variant]} ${className}`} {...rest} />
}

export function ButtonLink({
  variant = 'primary',
  className = '',
  ...rest
}: LinkProps & { variant?: Variant }) {
  return <Link className={`${base} ${variants[variant]} ${className}`} {...rest} />
}
