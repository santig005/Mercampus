const plugin = require('tailwindcss/plugin');

/** @type {import('tailwindcss').Config} */
module.exports = {
  // T-73: 'dark:' variants track our own data-theme attribute (the daisyUI
  // switcher convention) instead of the OS prefers-color-scheme media query
  // - a visitor's explicit choice in the SideBar toggle should win over
  // their OS setting, and daisyUI's own theme CSS already keys off
  // data-theme the same way.
  darkMode: ['selector', '[data-theme="dark"]'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    // T-215: the cards' classes. Before, they only existed if a component
    // happened to use the same ones.
    './src/lib/card-variant.js',
  ],
  daisyui: {
    // T-179: daisyUI's default is to paint its dark theme by itself on an
    // OS-dark device whenever data-theme is missing. The `dark:` variants
    // above never follow it there, so the page came out half-dark. The script
    // in ThemeScript.jsx reads the OS setting instead and always sets
    // data-theme, which leaves that attribute as the only source of truth.
    darkTheme: false,
    themes: [
      {
        light: {
          ...require('daisyui/src/theming/themes')['light'],
          primary: '#FF7622',
          'primary-content': '#ffffff',
          // T-213: 4.8:1 as text on the page's #f8f8f8 (#797c8a was 3.9:1).
          secondary: '#6a6d7b',
        },
      },
      {
        // T-73: hand-picked "warm charcoal" palette, not daisyUI's stock
        // "dark" preset - keeps the brand orange (lightened one step for
        // AA contrast on a dark surface) and a warm-toned background
        // instead of a neutral/blue-grey one, so dark mode still reads as
        // this brand rather than a generic dark UI. Non-brand tokens
        // (accent, neutral, state colors) come from daisyUI's own "dark"
        // theme as a base, same as `light` above spreads daisyUI's "light".
        dark: {
          ...require('daisyui/src/theming/themes')['dark'],
          primary: '#FF8A3D',
          'primary-content': '#1A1108',
          secondary: '#A8ABBA',
          'secondary-content': '#14151A',
          accent: '#FFC48A',
          neutral: '#2A2420',
          'base-100': '#241D17',
          'base-200': '#201A15',
          'base-300': '#17130F',
          'base-content': '#EDE6DE',
        },
      },
    ],
  },
  theme: {
    extend: {
      screens: {
        'xs': '375px',
      },
    },
  },
  plugins: [
    require('daisyui'),
    // T-215: where a photo fits beside the details better than above them: a
    // laptop, a phone on its side, a laptop at 200% zoom. Not in `screens`: a
    // raw one there turns off the `min-[...]` variants.
    plugin(({ addVariant }) => {
      addVariant('side', '@media (min-width: 1024px), (min-width: 640px) and (max-height: 500px)');
      // `hover`, but not on touch, where it sticks after a tap.
      addVariant('mouse', '@media (hover: hover) { &:hover }');
    }),
  ],
};
