export type OptionType = 'shape' | 'tier' | 'filling' | 'frosting' | 'topping' | 'candle'

export interface Category {
  slug: string
  name: string
  kind: 'cake' | 'brownie'
}
export interface Product {
  id: string
  slug: string
  name: string
  description?: string
  category: string // category slug
  kind: 'cake' | 'brownie'
  p1: number // exact 1 kg price
  p05: number // exact 1/2 kg price
}
export interface Option {
  id: string
  type: OptionType
  name: string
  price: number
  needs72h?: boolean
}
export interface MenuData {
  categories: Category[]
  products: Product[]
  options: Option[]
}

export const categories: Category[] = [
  { slug: 'classic-cakes', name: 'Classic cakes', kind: 'cake' },
  { slug: 'signature-cakes', name: 'Signature cakes', kind: 'cake' },
  { slug: 'brownies', name: 'Brownies', kind: 'brownie' },
]

const rows: [string, string, number, number][] = [
  ['classic-cakes', 'Black Forest', 750, 450],
  ['classic-cakes', 'White Forest', 750, 450],
  ['classic-cakes', 'Chocolate', 850, 500],
  ['classic-cakes', 'Red Velvet', 850, 500],
  ['classic-cakes', 'Choco Truffle', 950, 550],
  ['classic-cakes', 'Butterscotch', 950, 550],
  ['classic-cakes', 'Vanilla', 700, 400],
  ['classic-cakes', 'Pistachio', 700, 400],
  ['classic-cakes', 'Mango', 700, 400],
  ['classic-cakes', 'Blueberry', 800, 450],
  ['classic-cakes', 'Black Currant', 800, 450],
  ['signature-cakes', 'Choco Cloud Delight', 900, 550],
  ['signature-cakes', 'Nutella Choco Cake', 1050, 650],
  ['signature-cakes', 'Triple Chocolate Cake', 950, 550],
  ['signature-cakes', 'Rich Strawberry Cake', 850, 500],
  ['brownies', 'Classic Brownie', 1050, 650],
  ['brownies', 'Nutella Brownie', 1450, 850],
  ['brownies', 'Brownie Tower Cake', 1050, 650],
  ['brownies', 'Triple Choco Brownie', 1250, 750],
]

export const products: Product[] = rows.map(([category, name, p1, p05]) => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return {
    id: slug,
    slug,
    name,
    category,
    kind: category === 'brownies' ? 'brownie' : 'cake',
    p1,
    p05,
  }
})

// Placeholder option prices, same as the database seed. Owner to confirm.
const opt = (type: OptionType, name: string, price: number, needs72h = false): Option => ({
  id: `${type}:${name}`,
  type,
  name,
  price,
  needs72h,
})
export const options: Option[] = [
  opt('shape', 'Round', 0), opt('shape', 'Heart', 100, true), opt('shape', 'Square', 50, true),
  opt('tier', '1 Tier', 0), opt('tier', '2 Tier', 600, true), opt('tier', '3 Tier', 1400, true),
  opt('filling', 'None', 0), opt('filling', 'Chocolate Ganache', 100), opt('filling', 'Fresh Fruit', 120), opt('filling', 'Caramel', 90),
  opt('frosting', 'Whipped Cream', 0), opt('frosting', 'Buttercream', 50), opt('frosting', 'Chocolate Ganache', 100),
  opt('topping', 'Sprinkles', 30), opt('topping', 'Fresh Berries', 150), opt('topping', 'Chocolate Shards', 80),
  opt('candle', 'Regular candles', 0), opt('candle', 'Number candle', 40),
]

export const staticMenu: MenuData = { categories, products, options }
