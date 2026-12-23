import { universities } from '@/utils/resources/universities';

// T-31: the chosen campus, where the server can read it. Written only in the
// browser (UniversityContext); not a secret and not tied to a session.
export const UNIVERSITY_COOKIE = 'selectedUniversity';

export const DEFAULT_UNIVERSITY = universities[0] ?? '';

/** The value if it is one of our universities, null otherwise. */
export const knownUniversity = (value: unknown): string | null =>
  universities.find(university => university === value) ?? null;

const ONE_YEAR = 60 * 60 * 24 * 365;

/** For `document.cookie`. The names have spaces, hence the encoding. */
export const universityCookie = (university: string) =>
  `${UNIVERSITY_COOKIE}=${encodeURIComponent(university)}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
