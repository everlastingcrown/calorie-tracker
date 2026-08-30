/** @type {import('tailwindcss').Config} */
const contrastColors = require('./src/theme/contrastColors.json');

module.exports = {
  darkMode: 'class',
  content: ['./app/**/*.{js,jsx,ts,tsx}', './src/**/*.{js,jsx,ts,tsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: contrastColors,
    },
  },
  plugins: [],
};
