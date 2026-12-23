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

  const university = chosen ?? legacy ?? DEFAULT_UNIVERSITY;
  // T-219: nobody chose yet, so `university` is only the default.
  const isUndecided = (chosen ?? legacy) === null;
  // T-219: the header's selector, so an empty list can open it.
  const selectorRef = useRef(null);
  const value = useMemo(
    () => ({ university, setUniversity, isUndecided, selectorRef }),
    [university, setUniversity, isUndecided]
  );

  return <UniversityContext.Provider value={value}>{children}</UniversityContext.Provider>;
};

export const useUniversity = () => useContext(UniversityContext);
