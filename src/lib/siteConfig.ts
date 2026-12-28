export const siteConfig = {
  name: 'Happy Times',
  subtitle: 'Cakes and Brownies',
  address: (import.meta.env.VITE_BAKERY_ADDRESS as string | undefined) || '',
  phone: (import.meta.env.VITE_BAKERY_PHONE as string | undefined) || '',
  whatsapp: (import.meta.env.VITE_BAKERY_WHATSAPP as string | undefined) || '',
  email: (import.meta.env.VITE_BAKERY_EMAIL as string | undefined) || '',
  fssai: (import.meta.env.VITE_BAKERY_FSSAI as string | undefined) || '',
}
