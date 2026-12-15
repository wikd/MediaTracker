/** @type {import("@types/tailwindcss/plugin").TailwindPluginFn } */
const plugin = require('tailwindcss/plugin');

/** @type {import("@types/tailwindcss/tailwind-config").TailwindConfig } */
module.exports = {
  content: ['./src/**/*.{js,jsx,ts,tsx}', './public/index.html'],
  darkMode: 'class',
  important: true,
  theme: {
    extend: {
      colors: {
        ink: '#f2f2f2',
        surface: {
          DEFAULT: '#17181a',
          border: '#26272a',
        },
      },
    },
  },
  plugins: [
    plugin(({ addUtilities }) => {
      addUtilities({
        '.writing-mode-vertical': {
          'writing-mode': 'vertical-lr',
        },

        '.writing-mode-initial': {
          'writing-mode': 'initial',
        },
        '.link': {
          '@apply text-blue-800 underline dark:text-ink dark:decoration-neutral-500 dark:hover:decoration-ink': {},
        },
      });
    }),
    plugin(({ addUtilities }) => {
      const btn = {
        display: 'inline-block',
        padding: '4px 16px',
        borderRadius: '8px',
        borderWidth: '1px',
        cursor: 'pointer',
        transition: 'all 150ms',
        userSelect: 'none',
        padding: '4px 16px',
        textAlign: 'center',
        '@apply dark:border-current border-current hover:shadow shadow-current hover:shadow-current disabled:shadow-none disabled:cursor-auto dark:disabled:bg-gray-500 disabled:bg-gray-300':
          {},
      };

      addUtilities({
        '.btn': btn,
        '.btn-red': {
          ...btn,
          '@apply text-red-700 dark:text-red-500': {},
        },
        '.btn-blue': {
          ...btn,
          '@apply text-blue-800 dark:text-ink': {},
        },
      });
    }),
  ],
};
