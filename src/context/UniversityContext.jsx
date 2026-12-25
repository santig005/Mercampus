'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_UNIVERSITY, knownUniversity, universityCookie } from '@/lib/university';
import { useLocalStorage } from '@/utils/hooks/useLocalStorage';

const UniversityContext = createContext();

// T-31: the cookie is what the server renders with, so when there is one it
// wins and the first browser render already agrees. localStorage only decides
// for a visitor who chose before the cookie existed.
export const UniversityProvider = ({ children, cookieValue }) => {
  const [chosen, setChosen] = useState(() => knownUniversity(cookieValue));
  const [stored, setStored] = useLocalStorage('selectedUniversity', null);
  const legacy = chosen ? null : knownUniversity(stored);
  // T-153: from what a shared link opened, see useSuggestedUniversity.
  const [suggested, setSuggested] = useState(null);

  useEffect(() => {
    if (legacy) document.cookie = universityCookie(legacy);
  }, [legacy]);

  const setUniversity = useCallback(
    university => {
      document.cookie = universityCookie(university);
      setStored(university);
      setChosen(university);
    },
    [setStored]
  );

  const university = chosen ?? legacy ?? suggested ?? DEFAULT_UNIVERSITY;
  // T-219: nobody chose yet, so `university` is only a guess.
  const isUndecided = (chosen ?? legacy) === null;
  // T-219: the header's selector, so an empty list can open it.
  const selectorRef = useRef(null);
  const value = useMemo(
    () => ({ university, setUniversity, setSuggested, isUndecided, selectorRef }),
    [university, setUniversity, isUndecided]
  );

  return <UniversityContext.Provider value={value}>{children}</UniversityContext.Provider>;
};

export const useUniversity = () => useContext(UniversityContext);

/**
 * T-153: who has not chosen a university gets the one of the store they opened,
 * so a shared link leads to a list with that store in it. Not saved: it is a
 * guess, the list still asks, and a choice always wins.
 */
export function useSuggestedUniversity(storeUniversity) {
  const { setSuggested } = useUniversity();
  const known = knownUniversity(storeUniversity);

  useEffect(() => {
    if (known) setSuggested(known);
  }, [known, setSuggested]);
}
