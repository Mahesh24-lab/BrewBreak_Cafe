/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        cream: {
          primary: '#FFF0D5',
          secondary: '#FBE4BD',
          card: '#FFF9EF',
        },
        coffee: {
          primary: '#6B2E0A',
        },
        choco: {
          dark: '#4A1F08',
        },
        caramel: '#B87538',
        vintage: {
          border: '#D9B98C',
        },
      },
      fontFamily: {
        serif: ['"Playfair Display"', 'Georgia', 'serif'],
        sans: ['Poppins', 'system-ui', 'sans-serif'],
        script: ['Pacifico', 'Caveat', 'cursive'],
        hand: ['Caveat', 'cursive'],
        cambria: ['Cambria', 'Georgia', '"Times New Roman"', 'serif'],
      },
      boxShadow: {
        vintage: '0 8px 28px -6px rgba(74, 31, 8, 0.14)',
        'vintage-lg': '0 18px 40px -10px rgba(74, 31, 8, 0.22)',
      },
    },
  },
  plugins: [],
};
