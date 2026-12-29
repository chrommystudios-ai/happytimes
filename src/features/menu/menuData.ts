export type CategoryKind = 'cake' | 'brownie' | 'cupcake'
export type OptionType = string

export interface BuilderCategory {
  slug: string
  name: string
  multiSelect: boolean
  appliesToKinds: CategoryKind[]
  sortOrder: number
}

export interface Category {
  slug: string
  name: string
  kind: CategoryKind
}
export interface Product {
  id: string
  slug: string
  name: string
  description?: string
  category: string // category slug
  kind: CategoryKind
  p1: number // exact 1 kg price (or box of 12 for cupcakes)
  p05: number // exact 1/2 kg price (or box of 6 for cupcakes)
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
  builderCategories: BuilderCategory[]
}

export const categories: Category[] = [
  { slug: 'classic-cakes', name: 'Classic cakes', kind: 'cake' },
  { slug: 'signature-cakes', name: 'Signature cakes', kind: 'cake' },
  { slug: 'brownies', name: 'Brownies', kind: 'brownie' },
  { slug: 'cupcakes', name: 'Cupcakes', kind: 'cupcake' },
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
  ['cupcakes', 'Choco', 800, 450],
  ['cupcakes', 'Vanilla', 700, 400],
  ['cupcakes', 'Strawberry', 800, 450],
  ['cupcakes', 'Butterscotch', 900, 500],
  ['cupcakes', 'Custom Flavours', 900, 500],
]

export const products: Product[] = rows.map(([category, name, p1, p05]) => {
  const baseSlug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const slug = category === 'cupcakes' ? `cupcakes-${baseSlug}` : baseSlug
  return {
    id: slug,
    slug,
    name,
    category,
    kind: category === 'brownies' ? 'brownie' : category === 'cupcakes' ? 'cupcake' : 'cake',
    p1,
    p05,
  }
})

export const builderCategories: BuilderCategory[] = [
  { slug: 'shape', name: 'Shape', multiSelect: false, appliesToKinds: ['cake'], sortOrder: 1 },
  { slug: 'tier', name: 'Tiers', multiSelect: false, appliesToKinds: ['cake'], sortOrder: 2 },
  { slug: 'frosting', name: 'Frosting', multiSelect: false, appliesToKinds: ['cake', 'cupcake'], sortOrder: 3 },
  { slug: 'topping', name: 'Toppings', multiSelect: true, appliesToKinds: ['cake', 'brownie', 'cupcake'], sortOrder: 4 },
  { slug: 'candle', name: 'Candles', multiSelect: false, appliesToKinds: ['cake', 'brownie', 'cupcake'], sortOrder: 5 },
]

// Seed option prices mirroring the database seed.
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
  opt('frosting', 'Whipped Cream', 0), opt('frosting', 'Buttercream', 50), opt('frosting', 'Chocolate Ganache', 100),
  opt('topping', 'Sprinkles', 30), opt('topping', 'Fresh Berries', 150), opt('topping', 'Chocolate Shards', 80),
  opt('candle', 'Regular candles', 0), opt('candle', 'Number candle', 40),
]

export const staticMenu: MenuData = { categories, products, options, builderCategories }
