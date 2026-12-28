/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: '#F6F3EE',
        pink: '#FFD4CE',
        stripe: '#FECCC5',
        coral: '#F26673',
        berry: '#B83249',
        ink: '#333333',
      },
      fontFamily: {
        brand: ['Fraunces', 'Georgia', 'serif'],
        script: ['Borel', 'cursive'],
        sans: ['"DM Sans"', 'system-ui', 'sans-serif'],
      },
      borderRadius: { card: '1.25rem' },
      boxShadow: { soft: '0 6px 20px -8px rgba(184, 50, 73, 0.3)' },
    },
  },
  plugins: [],
}
