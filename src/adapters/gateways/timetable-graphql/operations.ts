import { graphql } from './gql'

/** The demo's two lines in one request; works the same against Digitransit, where `routes` would list every tram. */
export const DemoRoutesQuery = graphql(`
  query DemoRoutes {
    line4: route(id: "HSL:1004") {
      ...RouteFields
    }
    line9: route(id: "HSL:1009") {
      ...RouteFields
    }
  }
`)

export const RouteDetailQuery = graphql(`
  query RouteDetail($id: String!) {
    route(id: $id) {
      ...RouteFields
      patterns {
        ...DirectionFields
      }
    }
  }
`)

export const StopDetailQuery = graphql(`
  query StopDetail($id: String!) {
    stop(id: $id) {
      ...StopFields
      routes {
        ...RouteFields
      }
    }
  }
`)

export const StopSearchQuery = graphql(`
  query StopSearch($name: String!) {
    stops(name: $name) {
      ...StopFields
    }
  }
`)

export const StopDeparturesQuery = graphql(`
  query StopDepartures($id: String!, $startTime: Long!, $count: Int!) {
    stop(id: $id) {
      stoptimesWithoutPatterns(numberOfDepartures: $count, startTime: $startTime, omitCanceled: false) {
        ...DepartureFields
      }
    }
  }
`)
