// T-211: what students type and what they must get. One table for the word
// rules (tests/unit/search.test.js) and for the real query
// (tests/integration/busqueda-productos.test.js).

export const EAFIT = 'Universidad EAFIT';

export const STORES = {
  parche: { businessName: 'El Parche', approved: true, university: EAFIT },
  ines: { businessName: 'Café Doña Inés', approved: true, university: EAFIT },
  paused: { businessName: 'Postres Pausa', approved: true, paused: true, university: EAFIT },
  pending: { businessName: 'Jugos Nuevos', approved: false, university: EAFIT },
  elsewhere: { businessName: 'Fritos EIA', approved: true, university: 'Universidad EIA' },
};

const antojo = (store, name, category) => ({ store, name, category, section: 'antojos' });

export const PRODUCTS = [
  antojo('parche', 'Jugo de mango', 'Frutas'),
  antojo('parche', 'Brownie de chocolate', 'Repostería'),
  antojo('parche', 'Empanada de pollo', 'Frituras'),
  antojo('parche', 'Pan de bono', 'Panadería'),
  antojo('parche', 'Papa rellena', 'Frituras'),
  antojo('ines', 'CAFÉ CON LECHE', 'Otros'),
  antojo('ines', 'Limonada de coco', 'Otros'),
  antojo('ines', 'Postre de limón', 'Repostería'),
  antojo('ines', 'Alfajor de maní', 'Dulces'),
  antojo('ines', 'Papaya picada', 'Frutas'),
  antojo('ines', 'Torta de nueces', 'Repostería'),
  antojo('ines', 'Galleta de avena', 'Galletas'),
  antojo('ines', 'Merengue', 'Dulces'),
  antojo('ines', 'Cheesecake de mora', 'Repostería'),
  // Stored with its accent as a separate character, as a Mac may type it.
  antojo('ines', 'Salpicón'.normalize('NFD'), 'Otros'),
  antojo('paused', 'Brownie de arequipe', 'Repostería'),
  antojo('pending', 'Jugo de mango biche', 'Frutas'),
  antojo('elsewhere', 'Empanada de carne', 'Frituras'),
  { store: 'parche', name: 'Termo para jugo', category: 'Termos', section: 'marketplace' },
];

const visible = PRODUCTS.filter(
  ({ store, section }) => ['parche', 'ines'].includes(store) && section === 'antojos'
);
const EVERYTHING = visible.map(({ name }) => name);
const from = store => visible.filter(p => p.store === store).map(({ name }) => name);

// [what is typed, exactly what is found, why it is here]. Whatever is not
// listed must not come back.
export const SEARCHES = [
  // The finding's own examples.
  ['jugo mango', ['Jugo de mango'], 'no connecting word'],
  ['brownies', ['Brownie de chocolate'], 'plural; not the paused store'],
  ['empanadas', ['Empanada de pollo'], 'plural; not the other university'],
  ['El Parche', from('parche'), 'store name'],

  ['mango jugo', ['Jugo de mango'], 'any order'],
  ['jugo con mango', ['Jugo de mango'], 'another connecting word'],
  ['jugos de mango', ['Jugo de mango'], 'plural among other words'],
  ['jugo pollo', [], 'every word is required'],
  ['alfajores', ['Alfajor de maní'], 'plural in -es'],
  ['limones', ['Postre de limón'], 'plural in -es, accent; not "Limonada"'],
  ['panes', ['Pan de bono'], 'short plural in -es'],
  ['papas', ['Papa rellena'], 'plural; not "Papaya"'],
  ['nuez', ['Torta de nueces'], '-z / -ces'],
  ['torta nueces', ['Torta de nueces'], 'stored plural'],
  ['choco', ['Brownie de chocolate'], 'start of a word'],
  ['jugo m', ['Jugo de mango'], 'still typing'],
  ['pan', ['Pan de bono'], 'not the middle of "Empanada"'],
  ['cake', ['Cheesecake de mora'], 'the middle, from 4 letters'],
  ['cakes', ['Cheesecake de mora'], 'the middle, in plural'],

  ['CAFE LECHE', ['CAFÉ CON LECHE'], 'accent only stored'],
  ['Júgo Mángo', ['Jugo de mango'], 'accent only typed'],
  ['mani', ['Alfajor de maní'], 'accent only stored'],
  ['salpicon', ['Salpicón'.normalize('NFD')], 'separate accent'],
  ['salpicón', ['Salpicón'.normalize('NFD')], 'separate accent, typed'],

  ['dona ines', from('ines'), 'store name, no ñ'],
  ['brownie parche', ['Brownie de chocolate'], 'product and store'],
  ['fritura', ['Empanada de pollo', 'Papa rellena'], 'category'],
  ['reposteria limon', ['Postre de limón'], 'category and product'],
  ['postres pausa', [], 'paused store'],
  ['arequipe', [], 'product of a paused store'],
  ['jugos nuevos', [], 'store waiting for approval'],
  ['fritos eia', [], 'store of another university'],
  ['termo', [], 'the other section'],

  ['gas', [], 'too short to cut: "ga" is in "Galleta"'],
  ['mes', [], 'too short to cut: "me" is in "Merengue"'],
  ['con', ['CAFÉ CON LECHE'], 'only a connecting word'],
  ['de la', [], 'only connecting words, both required'],
  ['pizza', [], 'nobody sells it'],

  ['   ', EVERYTHING, 'only spaces is no search'],
  ['???', [], 'only symbols'],
  ['.*', [], 'never a pattern'],
  ['m.ngo', [], 'never a pattern'],
  ['(jugo) [mango]!', ['Jugo de mango'], 'symbols around words'],
  ['a(b', [], 'unbalanced'],
  ['jugo\u0000mango', ['Jugo de mango'], 'a null character'],
  ['jugo mango '.repeat(9), ['Jugo de mango'], 'long and repeated'],
  ['j ju jug jugo m ma man mang pizza', ['Jugo de mango'], 'the ninth word is ignored'],
];
