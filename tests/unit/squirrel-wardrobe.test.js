import { describe, expect, it } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import { change, EMPTY, find, GARMENTS, readWardrobe } from '@/lib/squirrel-game/wardrobe';

describe('the clothes of the squirrel', () => {
  it('puts on what it finds, instead of what was in the same place', () => {
    const wardrobe = ['cap', 'glasses', 'crown', 'cap'].reduce(find, EMPTY);
    expect(wardrobe.owned).toEqual(['cap', 'glasses', 'crown']);
    expect(wardrobe.on.toSorted()).toEqual(['cap', 'glasses']);
  });

  it('puts on and takes off only what it has', () => {
    const owner = find(EMPTY, 'cap');
    expect(change(owner, 'cap').on).toEqual([]);
    expect(change(change(owner, 'cap'), 'cap').on).toEqual(['cap']);
    expect(change(owner, 'crown')).toEqual(owner);
  });

  it('reads what was saved, and nothing else', () => {
    const wardrobe = ['mochila', 'vueltiao'].reduce(find, EMPTY);
    const read = readWardrobe(JSON.parse(JSON.stringify(wardrobe)));
    expect(read.owned.toSorted()).toEqual(['mochila', 'vueltiao']);
    expect(read.on.toSorted()).toEqual(['mochila', 'vueltiao']);

    for (const broken of [null, 3, 'cap', [], {}, { owned: 'cap', on: 7 }]) {
      expect(readWardrobe(broken)).toEqual(EMPTY);
    }
    expect(
      readWardrobe({ owned: ['cap', 'crown', 'toString', 4], on: ['cap', 'crown', 'glasses'] })
    ).toEqual({ owned: ['cap', 'crown'], on: ['cap'] });
  });

  it('has a name for each one in both languages', () => {
    for (const { SquirrelGame } of [es, en]) {
      expect(Object.keys(SquirrelGame.garments).toSorted()).toEqual(GARMENTS.toSorted());
    }
  });
});
