// Word search for the product list (T-24, T-211).
//
// Regexes and not a Mongo text index: the list searches while the student
// types, and $text does not match by prefix ("bro" does not find "Brownie").
//
// The rules, each word on its own and in any order:
// - accents and capitals never matter, on either side;
// - connecting words are ignored, unless nothing else was typed;
// - a word matches the start of a stored word ("choco" -> "chocolate"), and from
//   4 letters also its middle ("cake" -> "cheesecake"; "pan" is not "empanada");
// - a plural also matches its singular, but only as a whole word: "papas"
//   finds "papa" and not "papaya". A singular needs no rule, being the start
//   of its plural - except "nuez" / "nueces".

const MAX_LENGTH = 100;
const MAX_WORDS = 8;

// Shorter than this, a singular is no longer a word: "gas" -> "ga".
const MIN_SINGULAR_LENGTH = 3;

// Shorter than this, the middle of a word is a coincidence: "pan" in "empanada".
const MIN_MIDDLE_LENGTH = 4;

const CONNECTING_WORDS = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'con', 'y', 'en', 'para',
]);

const ACCENT_VARIANTS: Record<string, string> = {
  a: 'áàäâã',
  e: 'éèëê',
  i: 'íìïî',
  o: 'óòöôõ',
  u: 'úùüû',
  n: 'ñ',
  c: 'ç',
};

// The accents NFD splits off a letter. A name typed on a Mac may be stored
// that way, so they are allowed after a letter as well as stripped. The
// characters themselves and not a \u escape in the pattern: MongoDB's regex
// engine (PCRE) rejects those.
const COMBINING_MARKS = '\u0300-\u036f';
const COMBINING_DIACRITICS = new RegExp(`[${COMBINING_MARKS}]`, 'g');

// What a word is made of, for "starts here" and "ends here". Not \b: it takes
// an accented letter for the end of a word.
const WORD_CHAR = `[0-9a-zà-öø-ÿ${COMBINING_MARKS}]`;

export const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The words to look for. Empty when the text has no letter or digit. */
export function searchWords(text: string): string[] {
  const plain = text
    .slice(0, MAX_LENGTH)
    .normalize('NFD')
    .replace(COMBINING_DIACRITICS, '')
    .toLowerCase();
  const words = [...new Set(plain.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [])];
  const meaningful = words.filter(word => !CONNECTING_WORDS.has(word));

  return (meaningful.length > 0 ? meaningful : words).slice(0, MAX_WORDS);
}

function otherNumber(word: string): string[] {
  const forms: string[] = [];
  if (word.endsWith('s')) forms.push(word.slice(0, -1));
  if (word.endsWith('es')) forms.push(word.slice(0, -2));
  if (word.endsWith('ces')) forms.push(`${word.slice(0, -3)}z`);
  if (word.endsWith('z')) forms.push(`${word.slice(0, -1)}ces`);
  return forms.filter(form => form.length >= MIN_SINGULAR_LENGTH);
}

const accentInsensitive = (word: string) =>
  Array.from(word, char => {
    const variants = ACCENT_VARIANTS[char];
    return variants ? `[${char}${variants}][${COMBINING_MARKS}]*` : escapeRegex(char);
  }).join('');

/** Matches a stored text that has `word`, one of searchWords(). */
export function wordRegex(word: string): RegExp {
  const from = (form: string) =>
    (form.length < MIN_MIDDLE_LENGTH ? `(?<!${WORD_CHAR})` : '') + accentInsensitive(form);
  const wholeWords = otherNumber(word).map(form => `${from(form)}(?!${WORD_CHAR})`);

  return new RegExp([from(word), ...wholeWords].join('|'), 'i');
}
