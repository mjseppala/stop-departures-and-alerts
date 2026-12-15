/* eslint-disable */
import * as types from './graphql';



/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "\n  fragment DepartureFields on Stoptime {\n    serviceDay\n    scheduledDeparture\n    realtimeDeparture\n    departureDelay\n    realtime\n    realtimeState\n    headsign\n    trip {\n      route {\n        gtfsId\n        shortName\n      }\n    }\n  }\n": typeof types.DepartureFieldsFragmentDoc,
    "\n  fragment DirectionFields on Pattern {\n    directionId\n    headsign\n    stops {\n      ...StopFields\n    }\n  }\n": typeof types.DirectionFieldsFragmentDoc,
    "\n  query DemoRoutes {\n    line4: route(id: \"HSL:1004\") {\n      ...RouteFields\n    }\n    line9: route(id: \"HSL:1009\") {\n      ...RouteFields\n    }\n  }\n": typeof types.DemoRoutesDocument,
    "\n  query RouteDetail($id: String!) {\n    route(id: $id) {\n      ...RouteFields\n      patterns {\n        ...DirectionFields\n      }\n    }\n  }\n": typeof types.RouteDetailDocument,
    "\n  query StopDetail($id: String!) {\n    stop(id: $id) {\n      ...StopFields\n      routes {\n        ...RouteFields\n      }\n    }\n  }\n": typeof types.StopDetailDocument,
    "\n  query StopSearch($name: String!) {\n    stops(name: $name) {\n      ...StopFields\n    }\n  }\n": typeof types.StopSearchDocument,
    "\n  query StopDepartures($id: String!, $startTime: Long!, $count: Int!) {\n    stop(id: $id) {\n      stoptimesWithoutPatterns(numberOfDepartures: $count, startTime: $startTime, omitCanceled: false) {\n        ...DepartureFields\n      }\n    }\n  }\n": typeof types.StopDeparturesDocument,
    "\n  fragment RouteFields on Route {\n    gtfsId\n    shortName\n    longName\n  }\n": typeof types.RouteFieldsFragmentDoc,
    "\n  fragment StopFields on Stop {\n    gtfsId\n    name\n    code\n    platformCode\n    lat\n    lon\n    wheelchairBoarding\n  }\n": typeof types.StopFieldsFragmentDoc,
};
const documents: Documents = {
    "\n  fragment DepartureFields on Stoptime {\n    serviceDay\n    scheduledDeparture\n    realtimeDeparture\n    departureDelay\n    realtime\n    realtimeState\n    headsign\n    trip {\n      route {\n        gtfsId\n        shortName\n      }\n    }\n  }\n": types.DepartureFieldsFragmentDoc,
    "\n  fragment DirectionFields on Pattern {\n    directionId\n    headsign\n    stops {\n      ...StopFields\n    }\n  }\n": types.DirectionFieldsFragmentDoc,
    "\n  query DemoRoutes {\n    line4: route(id: \"HSL:1004\") {\n      ...RouteFields\n    }\n    line9: route(id: \"HSL:1009\") {\n      ...RouteFields\n    }\n  }\n": types.DemoRoutesDocument,
    "\n  query RouteDetail($id: String!) {\n    route(id: $id) {\n      ...RouteFields\n      patterns {\n        ...DirectionFields\n      }\n    }\n  }\n": types.RouteDetailDocument,
    "\n  query StopDetail($id: String!) {\n    stop(id: $id) {\n      ...StopFields\n      routes {\n        ...RouteFields\n      }\n    }\n  }\n": types.StopDetailDocument,
    "\n  query StopSearch($name: String!) {\n    stops(name: $name) {\n      ...StopFields\n    }\n  }\n": types.StopSearchDocument,
    "\n  query StopDepartures($id: String!, $startTime: Long!, $count: Int!) {\n    stop(id: $id) {\n      stoptimesWithoutPatterns(numberOfDepartures: $count, startTime: $startTime, omitCanceled: false) {\n        ...DepartureFields\n      }\n    }\n  }\n": types.StopDeparturesDocument,
    "\n  fragment RouteFields on Route {\n    gtfsId\n    shortName\n    longName\n  }\n": types.RouteFieldsFragmentDoc,
    "\n  fragment StopFields on Stop {\n    gtfsId\n    name\n    code\n    platformCode\n    lat\n    lon\n    wheelchairBoarding\n  }\n": types.StopFieldsFragmentDoc,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment DepartureFields on Stoptime {\n    serviceDay\n    scheduledDeparture\n    realtimeDeparture\n    departureDelay\n    realtime\n    realtimeState\n    headsign\n    trip {\n      route {\n        gtfsId\n        shortName\n      }\n    }\n  }\n"): typeof import('./graphql').DepartureFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment DirectionFields on Pattern {\n    directionId\n    headsign\n    stops {\n      ...StopFields\n    }\n  }\n"): typeof import('./graphql').DirectionFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query DemoRoutes {\n    line4: route(id: \"HSL:1004\") {\n      ...RouteFields\n    }\n    line9: route(id: \"HSL:1009\") {\n      ...RouteFields\n    }\n  }\n"): typeof import('./graphql').DemoRoutesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query RouteDetail($id: String!) {\n    route(id: $id) {\n      ...RouteFields\n      patterns {\n        ...DirectionFields\n      }\n    }\n  }\n"): typeof import('./graphql').RouteDetailDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query StopDetail($id: String!) {\n    stop(id: $id) {\n      ...StopFields\n      routes {\n        ...RouteFields\n      }\n    }\n  }\n"): typeof import('./graphql').StopDetailDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query StopSearch($name: String!) {\n    stops(name: $name) {\n      ...StopFields\n    }\n  }\n"): typeof import('./graphql').StopSearchDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  query StopDepartures($id: String!, $startTime: Long!, $count: Int!) {\n    stop(id: $id) {\n      stoptimesWithoutPatterns(numberOfDepartures: $count, startTime: $startTime, omitCanceled: false) {\n        ...DepartureFields\n      }\n    }\n  }\n"): typeof import('./graphql').StopDeparturesDocument;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment RouteFields on Route {\n    gtfsId\n    shortName\n    longName\n  }\n"): typeof import('./graphql').RouteFieldsFragmentDoc;
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "\n  fragment StopFields on Stop {\n    gtfsId\n    name\n    code\n    platformCode\n    lat\n    lon\n    wheelchairBoarding\n  }\n"): typeof import('./graphql').StopFieldsFragmentDoc;


export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}
