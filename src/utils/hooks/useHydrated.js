import { useSyncExternalStore } from 'react';

const never = () => () => {};

// False on the server and in the browser's first render, which has to match the
// server's; true from then on, and at once after a client navigation.
export const useHydrated = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false
  );
