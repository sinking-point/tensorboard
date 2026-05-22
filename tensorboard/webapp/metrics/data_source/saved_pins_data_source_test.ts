/* Copyright 2024 The TensorFlow Authors. All Rights Reserved.

Licensed under the Apache License, Version 2.0 (the "License");
you may not use this file except in compliance with the License.
You may obtain a copy of the License at

    http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing, software
distributed under the License is distributed on an "AS IS" BASIS,
WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
See the License for the specific language governing permissions and
limitations under the License.
==============================================================================*/
import {TestBed} from '@angular/core/testing';
import {PluginType} from './types';
import {
  migrateLegacyScalarPinsFromLocalStorage,
  parsePinnedCardsFromStorageText,
  SavedPinsDataSource,
} from './saved_pins_data_source';

const SAVED_PINS_KEY = 'tb-saved-pinned-cards';
const LEGACY_SCALAR_PINS_KEY = 'tb-saved-scalar-pins';

describe('SavedPinsDataSource Test', () => {
  let mockStorage: Record<string, string>;
  let dataSource: SavedPinsDataSource;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [SavedPinsDataSource],
    });

    dataSource = TestBed.inject(SavedPinsDataSource);

    mockStorage = {};
    spyOn(window.localStorage, 'setItem').and.callFake(
      (key: string, value: string) => {
        if (
          key !== SAVED_PINS_KEY &&
          key !== LEGACY_SCALAR_PINS_KEY
        ) {
          throw new Error('incorrect key used');
        }

        mockStorage[key] = value;
      }
    );

    spyOn(window.localStorage, 'getItem').and.callFake((key: string) => {
      if (
        key !== SAVED_PINS_KEY &&
        key !== LEGACY_SCALAR_PINS_KEY
      ) {
        throw new Error('incorrect key used');
      }

      return mockStorage[key] ?? null;
    });

    spyOn(window.localStorage, 'removeItem').and.callFake((key: string) => {
      if (
        key !== SAVED_PINS_KEY &&
        key !== LEGACY_SCALAR_PINS_KEY
      ) {
        throw new Error('incorrect key used');
      }

      delete mockStorage[key];
    });
  });

  describe('getSavedPinnedCards', () => {
    it('gets the saved pinned cards', () => {
      window.localStorage.setItem(
        SAVED_PINS_KEY,
        JSON.stringify([{plugin: PluginType.SCALARS, tag: 'new_tag'}])
      );

      const result = dataSource.getSavedPinnedCards();

      expect(result).toEqual([{plugin: PluginType.SCALARS, tag: 'new_tag'}]);
    });

    it('returns empty list if there is no saved pins', () => {
      const result = dataSource.getSavedPinnedCards();

      expect(result).toEqual([]);
    });

    it('migrates legacy scalar tag pins when the new key is absent', () => {
      window.localStorage.setItem(
        LEGACY_SCALAR_PINS_KEY,
        JSON.stringify(['loss', 'accuracy'])
      );

      const result = dataSource.getSavedPinnedCards();

      expect(result).toEqual([
        {plugin: PluginType.SCALARS, tag: 'loss'},
        {plugin: PluginType.SCALARS, tag: 'accuracy'},
      ]);
      expect(window.localStorage.getItem(LEGACY_SCALAR_PINS_KEY)).toBeNull();
      expect(window.localStorage.getItem(SAVED_PINS_KEY)).toBe(
        JSON.stringify([
          {plugin: PluginType.SCALARS, tag: 'loss'},
          {plugin: PluginType.SCALARS, tag: 'accuracy'},
        ])
      );
    });

    it('prefers the new key over legacy scalar pins', () => {
      window.localStorage.setItem(
        LEGACY_SCALAR_PINS_KEY,
        JSON.stringify(['legacy_only'])
      );
      window.localStorage.setItem(
        SAVED_PINS_KEY,
        JSON.stringify([{plugin: PluginType.SCALARS, tag: 'new_tag'}])
      );

      const result = dataSource.getSavedPinnedCards();

      expect(result).toEqual([{plugin: PluginType.SCALARS, tag: 'new_tag'}]);
      expect(window.localStorage.getItem(LEGACY_SCALAR_PINS_KEY)).toBe(
        JSON.stringify(['legacy_only'])
      );
    });
  });

  describe('setSavedPinnedCards', () => {
    it('stores the provided cards in local storage', () => {
      dataSource.setSavedPinnedCards([
        {plugin: PluginType.SCALARS, tag: 'tag1'},
      ]);

      expect(dataSource.getSavedPinnedCards()).toEqual([
        {plugin: PluginType.SCALARS, tag: 'tag1'},
      ]);
    });

    it('replaces existing cards', () => {
      dataSource.setSavedPinnedCards([
        {plugin: PluginType.SCALARS, tag: 'tag1'},
      ]);
      dataSource.setSavedPinnedCards([
        {plugin: PluginType.SCALARS, tag: 'tag2'},
      ]);

      expect(dataSource.getSavedPinnedCards()).toEqual([
        {plugin: PluginType.SCALARS, tag: 'tag2'},
      ]);
    });
  });

  describe('clearSavedPinnedCards', () => {
    it('removes all existing pins', () => {
      dataSource.setSavedPinnedCards([
        {plugin: PluginType.SCALARS, tag: 'tag3'},
        {plugin: PluginType.SCALARS, tag: 'tag4'},
      ]);

      dataSource.clearSavedPinnedCards();

      expect(dataSource.getSavedPinnedCards().length).toEqual(0);
    });
  });
});

describe('migrateLegacyScalarPinsFromLocalStorage', () => {
  let mockStorage: Record<string, string>;

  beforeEach(() => {
    mockStorage = {};
    spyOn(window.localStorage, 'setItem').and.callFake(
      (key: string, value: string) => {
        mockStorage[key] = value;
      }
    );
    spyOn(window.localStorage, 'getItem').and.callFake(
      (key: string) => mockStorage[key] ?? null
    );
    spyOn(window.localStorage, 'removeItem').and.callFake((key: string) => {
      delete mockStorage[key];
    });
  });

  it('returns null when legacy key is absent', () => {
    expect(migrateLegacyScalarPinsFromLocalStorage()).toBeNull();
  });

  it('migrates valid legacy tags and removes the legacy key', () => {
    window.localStorage.setItem(
      LEGACY_SCALAR_PINS_KEY,
      JSON.stringify(['tag1'])
    );

    expect(migrateLegacyScalarPinsFromLocalStorage()).toEqual([
      {plugin: PluginType.SCALARS, tag: 'tag1'},
    ]);
    expect(window.localStorage.getItem(LEGACY_SCALAR_PINS_KEY)).toBeNull();
  });
});

describe('parsePinnedCardsFromStorageText', () => {
  it('sanitizes pinned cards on deserialization', () => {
    const cases = [
      {
        serializedValue: 'blah[{"plugin":"scalars","tag":"accuracy"}]',
        expectedPinnedCards: [],
      },
      {
        serializedValue:
          '[{"tag":"loss"},{"plugin":"scalars","tag":"default"}]',
        expectedPinnedCards: [{plugin: PluginType.SCALARS, tag: 'default'}],
      },
      {
        serializedValue:
          '[{"plugin":"unknown","tag":"loss"},{"plugin":"scalars","tag":"default"}]',
        expectedPinnedCards: [{plugin: PluginType.SCALARS, tag: 'default'}],
      },
    ];
    for (const {serializedValue, expectedPinnedCards} of cases) {
      expect(parsePinnedCardsFromStorageText(serializedValue)).toEqual(
        expectedPinnedCards
      );
    }
  });
});
