import nextCoreWebVitals from 'eslint-config-next/core-web-vitals';

const config = [
  ...nextCoreWebVitals,
  {
    // T-188: rules that arrived with eslint-config-next 16 and flag 18 places
    // written before them. Warnings until that task goes through them one by
    // one; then delete this block so they are errors again.
    rules: {
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/purity': 'warn',
    },
  },
];

export default config;
