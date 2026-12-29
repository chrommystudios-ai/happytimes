import type { CategoryKind, Product } from './menuData'

export type Weight = 0.5 | 1 | 1.5 | 2

export const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`

/** Weights a product can be sold in. Brownies & cupcakes: 1/2 kg (or box of 6) and 1 kg (or box of 12) only. */
export const weightsFor = (p: Product): Weight[] =>
  p.kind === 'brownie' || p.kind === 'cupcake' ? [0.5, 1] : [0.5, 1, 1.5, 2]

/**
 * Exact stored prices for 1/2 kg and 1 kg.
 * 1.5 kg = 1 kg + 1/2 kg, 2 kg = 2 x 1 kg. Mirrors place_order() on the server.
 */
export function basePrice(p: Product, w: Weight): number {
  switch (w) {
    case 0.5: return p.p05
    case 1: return p.p1
    case 1.5: return p.p1 + p.p05
    case 2: return 2 * p.p1
  }
}

export const weightLabel = (w: number, kind?: CategoryKind) => {
  if (kind === 'cupcake') {
    if (w === 0.5) return 'Box of 6'
    if (w === 1) return 'Box of 12'
    return `${w} box`
  }
  return w === 0.5 ? '½ kg' : `${w} kg`
}
