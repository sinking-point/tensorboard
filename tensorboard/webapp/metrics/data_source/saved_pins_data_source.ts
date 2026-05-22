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
import {Injectable} from '@angular/core';
import {
  isPluginType,
  isSampledPlugin,
  isSingleRunPlugin,
  PluginType,
} from './types';
import {CardUniqueInfo} from '../internal_types';

const SAVED_PINS_KEY = 'tb-saved-pinned-cards';
const LEGACY_SCALAR_PINS_KEY = 'tb-saved-scalar-pins';

@Injectable()
export class SavedPinsDataSource {
  setSavedPinnedCards(cards: CardUniqueInfo[]): void {
    window.localStorage.setItem(SAVED_PINS_KEY, JSON.stringify(cards));
  }

  getSavedPinnedCards(): CardUniqueInfo[] {
    const savedPins = window.localStorage.getItem(SAVED_PINS_KEY);
    if (savedPins !== null) {
      return parsePinnedCardsFromStorageText(savedPins);
    }
    return migrateLegacyScalarPinsFromLocalStorage() ?? [];
  }

  clearSavedPinnedCards(): void {
    window.localStorage.setItem(SAVED_PINS_KEY, JSON.stringify([]));
  }
}

export function parsePinnedCardsFromStorageText(
  storageText: string
): CardUniqueInfo[] {
  let object;
  try {
    object = JSON.parse(storageText) as unknown;
  } catch {
    return [];
  }
  if (!Array.isArray(object)) {
    return [];
  }

  const result = [];
  for (const item of object) {
    const isPluginString = typeof item.plugin === 'string';
    const isRunString = typeof item.runId === 'string';
    const isSampleNumber = typeof item.sample === 'number';
    const isTagString = typeof item.tag === 'string';
    const isRunTypeValid = isRunString || typeof item.runId === 'undefined';
    const isSampleTypeValid =
      isSampleNumber || typeof item.sample === 'undefined';
    if (
      !isPluginString ||
      !isTagString ||
      !isRunTypeValid ||
      !isSampleTypeValid
    ) {
      continue;
    }

    if (!isPluginType(item.plugin)) {
      continue;
    }
    if (!item.tag) {
      continue;
    }
    if (isSingleRunPlugin(item.plugin)) {
      if (!item.runId) {
        continue;
      }
    } else {
      if (item.runId) {
        continue;
      }
    }
    if (isSampleNumber) {
      if (!isSampledPlugin(item.plugin)) {
        continue;
      }
      if (!Number.isInteger(item.sample) || item.sample < 0) {
        continue;
      }
    }

    const resultItem = {plugin: item.plugin, tag: item.tag} as CardUniqueInfo;
    if (isRunString) {
      resultItem.runId = item.runId;
    }
    if (isSampleNumber) {
      resultItem.sample = item.sample;
    }
    result.push(resultItem);
  }
  return result;
}

/**
 * One-time migration from tb-saved-scalar-pins (tag strings) to
 * tb-saved-pinned-cards (CardUniqueInfo[]). Removes the legacy key after read.
 */
export function migrateLegacyScalarPinsFromLocalStorage(): CardUniqueInfo[] | null {
  const legacyPins = window.localStorage.getItem(LEGACY_SCALAR_PINS_KEY);
  if (legacyPins === null) {
    return null;
  }

  let tags: unknown;
  try {
    tags = JSON.parse(legacyPins) as unknown;
  } catch {
    window.localStorage.removeItem(LEGACY_SCALAR_PINS_KEY);
    return null;
  }
  if (!Array.isArray(tags)) {
    window.localStorage.removeItem(LEGACY_SCALAR_PINS_KEY);
    return null;
  }

  const cards: CardUniqueInfo[] = [];
  for (const tag of tags) {
    if (typeof tag !== 'string' || !tag) {
      continue;
    }
    cards.push({plugin: PluginType.SCALARS, tag});
  }

  window.localStorage.removeItem(LEGACY_SCALAR_PINS_KEY);
  if (cards.length > 0) {
    window.localStorage.setItem(SAVED_PINS_KEY, JSON.stringify(cards));
  }
  return cards;
}
