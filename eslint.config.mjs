import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

const config = [
  ...nextCoreWebVitals,
  {
    // T-188: the last files written before these rules (they arrived with
    // eslint-config-next 16). Take each one off the list when it is fixed or
    // deleted; everywhere else the rules are errors.
    files: [
      'src/app/antojos/game/page.jsx',
      'src/components/Carousel.jsx',
      'src/components/CarouselModal.jsx',
      'src/components/products/ProductGridFavorite.jsx',
      'src/components/products/ProductModal.jsx',
      'src/components/seller/index/SellerModal.jsx',
    ],
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
];

export default config;
