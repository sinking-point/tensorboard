/* Copyright 2020 The TensorFlow Authors. All Rights Reserved.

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
import {Store} from '@ngrx/store';
import {combineLatest, Observable} from 'rxjs';
import {combineLatestWith, map} from 'rxjs/operators';
import {DeepLinkProvider} from '../app_routing/deep_link_provider';
import {SerializableQueryParams} from '../app_routing/types';
import {State} from '../app_state';
import {
  getFeatureFlagsMetadata,
  getOverriddenFeatureFlags,
} from '../feature_flag/store/feature_flag_selectors';
import {GroupBy, GroupByKey} from '../runs/types';
import * as selectors from '../selectors';
import {parsePinnedCardsFromStorageText} from '../metrics/data_source/saved_pins_data_source';
import {
  DeserializedState,
  PINNED_CARDS_KEY,
  RUN_COLOR_GROUP_KEY,
  RUN_FILTER_KEY,
  SMOOTHING_KEY,
  TAG_FILTER_KEY,
} from './dashboard_deeplink_provider_types';
import {featureFlagsToSerializableQueryParams} from './feature_flag_serializer';

const COLOR_GROUP_REGEX_VALUE_PREFIX = 'regex:';
const COLOR_GROUP_REGEX_BY_EXP_VALUE_PREFIX = 'regex_by_exp:';

/**
 * Provides deeplinking for the core dashboards page.
 */
@Injectable()
export class DashboardDeepLinkProvider extends DeepLinkProvider {
  serializeStateToQueryParams(
    store: Store<State>
  ): Observable<SerializableQueryParams> {
    return combineLatest([
      store.select(selectors.getMetricsTagFilter).pipe(
        map((filterText) => {
          if (!filterText) {
            return [];
          }
          return [{key: TAG_FILTER_KEY, value: filterText}];
        })
      ),
      combineLatest([
        store.select(getOverriddenFeatureFlags),
        store.select(getFeatureFlagsMetadata),
      ]).pipe(
        map(([overriddenFeatureFlags, featureFlagsMetadata]) => {
          return featureFlagsToSerializableQueryParams(
            overriddenFeatureFlags,
            featureFlagsMetadata
          );
        })
      ),
      store.select(selectors.getMetricsSettingOverrides).pipe(
        map((settingOverrides) => {
          if (Number.isFinite(settingOverrides.scalarSmoothing)) {
            return [
              {
                key: SMOOTHING_KEY,
                value: String(settingOverrides.scalarSmoothing),
              },
            ];
          }
          return [];
        })
      ),
      store.select(selectors.getRunUserSetGroupBy).pipe(
        map((groupBy) => {
          if (!groupBy) return [];
          let value: string;

          switch (groupBy.key) {
            case GroupByKey.EXPERIMENT:
              value = 'experiment';
              break;
            case GroupByKey.RUN:
              value = 'run';
              break;
            case GroupByKey.REGEX:
              value = `${COLOR_GROUP_REGEX_VALUE_PREFIX}${groupBy.regexString}`;
              break;
            case GroupByKey.REGEX_BY_EXP:
              value = `${COLOR_GROUP_REGEX_BY_EXP_VALUE_PREFIX}${groupBy.regexString}`;
              break;
            default:
              throw new RangeError(`Serialization not implemented`);
          }

          return [{key: RUN_COLOR_GROUP_KEY, value}];
        })
      ),
      store.select(selectors.getRunSelectorRegexFilter).pipe(
        map((value) => {
          if (!value) return [];
          return [{key: RUN_FILTER_KEY, value}];
        })
      ),
    ]).pipe(
      combineLatestWith(store.select(selectors.getUnknownQueryParams)),
      map(([queryParamList, unknownQueryParams]) => {
        // Filter out any known params from unknownQueryParams.
        const knownQueryParamKeys = new Set(
          queryParamList.flat().map((qp) => qp.key)
        );
        const filteredUnknownQueryParams = Object.entries(unknownQueryParams)
          .filter(([key]) => !knownQueryParamKeys.has(key))
          .map(([key, value]) => ({key, value}));

        return [...queryParamList, ...filteredUnknownQueryParams].flat();
      })
    );
  }

  deserializeQueryParams(
    queryParams: SerializableQueryParams
  ): DeserializedState {
    let pinnedCards: DeserializedState['metrics']['pinnedCards'] = [];
    let smoothing = null;
    let tagFilter = null;
    let groupBy: GroupBy | null = null;
    let runFilter = null;
    const unknownQueryParams: Record<string, string> = {};

    for (const {key, value} of queryParams) {
      switch (key) {
        case PINNED_CARDS_KEY:
          pinnedCards = parsePinnedCardsFromStorageText(value);
          break;
        case SMOOTHING_KEY:
          smoothing = Number(value);
          break;
        case RUN_COLOR_GROUP_KEY: {
          switch (value) {
            case 'experiment':
              groupBy = {key: GroupByKey.EXPERIMENT};
              break;
            case 'run':
              groupBy = {key: GroupByKey.RUN};
              break;
          }

          if (value.startsWith(COLOR_GROUP_REGEX_VALUE_PREFIX)) {
            const regexString = value.slice(
              COLOR_GROUP_REGEX_VALUE_PREFIX.length
            );
            groupBy = {key: GroupByKey.REGEX, regexString};
          }
          if (value.startsWith(COLOR_GROUP_REGEX_BY_EXP_VALUE_PREFIX)) {
            const regexString = value.slice(
              COLOR_GROUP_REGEX_BY_EXP_VALUE_PREFIX.length
            );
            groupBy = {key: GroupByKey.REGEX_BY_EXP, regexString};
          }
          break;
        }
        case TAG_FILTER_KEY:
          tagFilter = value;
          break;
        case RUN_FILTER_KEY:
          runFilter = value;
          break;
        default:
          unknownQueryParams[key] = value;
          break;
      }
    }

    return {
      unknownQueryParams,
      metrics: {
        pinnedCards,
        smoothing,
        tagFilter,
      },
      runs: {
        groupBy,
        regexFilter: runFilter,
      },
    };
  }
}
