/* eslint-disable */
import type { DocumentTypeDecoration } from '@graphql-typed-document-node/core';
/** Internal type. DO NOT USE DIRECTLY. */
type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
/** Internal type. DO NOT USE DIRECTLY. */
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type RealtimeState =
  | 'ADDED'
  | 'CANCELED'
  | 'MODIFIED'
  | 'SCHEDULED'
  | 'UPDATED';

export type WheelchairBoarding =
  | 'NOT_POSSIBLE'
  | 'NO_INFORMATION'
  | 'POSSIBLE';

export type DepartureFieldsFragment = { serviceDay: number | null, scheduledDeparture: number | null, realtimeDeparture: number | null, departureDelay: number | null, realtime: boolean | null, realtimeState: RealtimeState | null, headsign: string | null, trip: { route: { gtfsId: string, shortName: string | null } } | null } & { ' $fragmentName'?: 'DepartureFieldsFragment' };

export type DirectionFieldsFragment = { directionId: number | null, headsign: string | null, stops: Array<{ ' $fragmentRefs'?: { 'StopFieldsFragment': StopFieldsFragment } }> | null } & { ' $fragmentName'?: 'DirectionFieldsFragment' };

export type DemoRoutesQueryVariables = Exact<{ [key: string]: never; }>;


export type DemoRoutesQuery = { line4: { ' $fragmentRefs'?: { 'RouteFieldsFragment': RouteFieldsFragment } } | null, line9: { ' $fragmentRefs'?: { 'RouteFieldsFragment': RouteFieldsFragment } } | null };

export type RouteDetailQueryVariables = Exact<{
  id: string;
}>;


export type RouteDetailQuery = { route: (
    { patterns: Array<{ ' $fragmentRefs'?: { 'DirectionFieldsFragment': DirectionFieldsFragment } } | null> | null }
    & { ' $fragmentRefs'?: { 'RouteFieldsFragment': RouteFieldsFragment } }
  ) | null };

export type StopDetailQueryVariables = Exact<{
  id: string;
}>;


export type StopDetailQuery = { stop: (
    { routes: Array<{ ' $fragmentRefs'?: { 'RouteFieldsFragment': RouteFieldsFragment } }> | null }
    & { ' $fragmentRefs'?: { 'StopFieldsFragment': StopFieldsFragment } }
  ) | null };

export type StopSearchQueryVariables = Exact<{
  name: string;
}>;


export type StopSearchQuery = { stops: Array<{ ' $fragmentRefs'?: { 'StopFieldsFragment': StopFieldsFragment } } | null> | null };

export type StopDeparturesQueryVariables = Exact<{
  id: string;
  startTime: number;
  count: number;
}>;


export type StopDeparturesQuery = { stop: { stoptimesWithoutPatterns: Array<{ ' $fragmentRefs'?: { 'DepartureFieldsFragment': DepartureFieldsFragment } } | null> | null } | null };

export type RouteFieldsFragment = { gtfsId: string, shortName: string | null, longName: string | null } & { ' $fragmentName'?: 'RouteFieldsFragment' };

export type StopFieldsFragment = { gtfsId: string, name: string, code: string | null, platformCode: string | null, lat: number | null, lon: number | null, wheelchairBoarding: WheelchairBoarding | null } & { ' $fragmentName'?: 'StopFieldsFragment' };

export class TypedDocumentString<TResult, TVariables>
  extends String
  implements DocumentTypeDecoration<TResult, TVariables>
{
  __apiType?: NonNullable<DocumentTypeDecoration<TResult, TVariables>['__apiType']>;
  private value: string;
  public __meta__?: Record<string, any> | undefined;

  constructor(value: string, __meta__?: Record<string, any> | undefined) {
    super(value);
    this.value = value;
    this.__meta__ = __meta__;
  }

  override toString(): string & DocumentTypeDecoration<TResult, TVariables> {
    return this.value;
  }
}
export const DepartureFieldsFragmentDoc = new TypedDocumentString(`
    fragment DepartureFields on Stoptime {
  serviceDay
  scheduledDeparture
  realtimeDeparture
  departureDelay
  realtime
  realtimeState
  headsign
  trip {
    route {
      gtfsId
      shortName
    }
  }
}
    `, {"fragmentName":"DepartureFields"}) as unknown as TypedDocumentString<DepartureFieldsFragment, unknown>;
export const StopFieldsFragmentDoc = new TypedDocumentString(`
    fragment StopFields on Stop {
  gtfsId
  name
  code
  platformCode
  lat
  lon
  wheelchairBoarding
}
    `, {"fragmentName":"StopFields"}) as unknown as TypedDocumentString<StopFieldsFragment, unknown>;
export const DirectionFieldsFragmentDoc = new TypedDocumentString(`
    fragment DirectionFields on Pattern {
  directionId
  headsign
  stops {
    ...StopFields
  }
}
    fragment StopFields on Stop {
  gtfsId
  name
  code
  platformCode
  lat
  lon
  wheelchairBoarding
}`, {"fragmentName":"DirectionFields"}) as unknown as TypedDocumentString<DirectionFieldsFragment, unknown>;
export const RouteFieldsFragmentDoc = new TypedDocumentString(`
    fragment RouteFields on Route {
  gtfsId
  shortName
  longName
}
    `, {"fragmentName":"RouteFields"}) as unknown as TypedDocumentString<RouteFieldsFragment, unknown>;
export const DemoRoutesDocument = new TypedDocumentString(`
    query DemoRoutes {
  line4: route(id: "HSL:1004") {
    ...RouteFields
  }
  line9: route(id: "HSL:1009") {
    ...RouteFields
  }
}
    fragment RouteFields on Route {
  gtfsId
  shortName
  longName
}`) as unknown as TypedDocumentString<DemoRoutesQuery, DemoRoutesQueryVariables>;
export const RouteDetailDocument = new TypedDocumentString(`
    query RouteDetail($id: String!) {
  route(id: $id) {
    ...RouteFields
    patterns {
      ...DirectionFields
    }
  }
}
    fragment DirectionFields on Pattern {
  directionId
  headsign
  stops {
    ...StopFields
  }
}
fragment RouteFields on Route {
  gtfsId
  shortName
  longName
}
fragment StopFields on Stop {
  gtfsId
  name
  code
  platformCode
  lat
  lon
  wheelchairBoarding
}`) as unknown as TypedDocumentString<RouteDetailQuery, RouteDetailQueryVariables>;
export const StopDetailDocument = new TypedDocumentString(`
    query StopDetail($id: String!) {
  stop(id: $id) {
    ...StopFields
    routes {
      ...RouteFields
    }
  }
}
    fragment RouteFields on Route {
  gtfsId
  shortName
  longName
}
fragment StopFields on Stop {
  gtfsId
  name
  code
  platformCode
  lat
  lon
  wheelchairBoarding
}`) as unknown as TypedDocumentString<StopDetailQuery, StopDetailQueryVariables>;
export const StopSearchDocument = new TypedDocumentString(`
    query StopSearch($name: String!) {
  stops(name: $name) {
    ...StopFields
  }
}
    fragment StopFields on Stop {
  gtfsId
  name
  code
  platformCode
  lat
  lon
  wheelchairBoarding
}`) as unknown as TypedDocumentString<StopSearchQuery, StopSearchQueryVariables>;
export const StopDeparturesDocument = new TypedDocumentString(`
    query StopDepartures($id: String!, $startTime: Long!, $count: Int!) {
  stop(id: $id) {
    stoptimesWithoutPatterns(
      numberOfDepartures: $count
      startTime: $startTime
      omitCanceled: false
    ) {
      ...DepartureFields
    }
  }
}
    fragment DepartureFields on Stoptime {
  serviceDay
  scheduledDeparture
  realtimeDeparture
  departureDelay
  realtime
  realtimeState
  headsign
  trip {
    route {
      gtfsId
      shortName
    }
  }
}`) as unknown as TypedDocumentString<StopDeparturesQuery, StopDeparturesQueryVariables>;