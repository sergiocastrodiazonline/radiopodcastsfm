/** @type {import('tailwindcss').Config} */
export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx,html}',
  ],
  theme: {
    extend: {
      fontSize: {
        xs: ['calc(0.75rem * var(--font-scale))', { lineHeight: 'calc(1rem * var(--font-scale))' }],
        sm: ['calc(0.875rem * var(--font-scale))', { lineHeight: 'calc(1.25rem * var(--font-scale))' }],
        base: ['calc(1rem * var(--font-scale))', { lineHeight: 'calc(1.5rem * var(--font-scale))' }],
        lg: ['calc(1.125rem * var(--font-scale))', { lineHeight: 'calc(1.75rem * var(--font-scale))' }],
        xl: ['calc(1.25rem * var(--font-scale))', { lineHeight: 'calc(1.75rem * var(--font-scale))' }],
        '2xl': ['calc(1.5rem * var(--font-scale))', { lineHeight: 'calc(2rem * var(--font-scale))' }],
        '3xl': ['calc(1.875rem * var(--font-scale))', { lineHeight: 'calc(2.25rem * var(--font-scale))' }],
        '4xl': ['calc(2.25rem * var(--font-scale))', { lineHeight: 'calc(2.5rem * var(--font-scale))' }],
        '5xl': ['calc(3rem * var(--font-scale))', { lineHeight: '1' }],
      },
    },
  },
  plugins: [],
};
