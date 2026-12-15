import { NOTICE_LIMITS } from '../../domain/notice'

/** Hard limits at every entry point (TM-D-02). */
export const LIMITS = {
  pageMax: 50,
  pageDefault: 10,
  departuresMax: 30,
  departuresDefault: 12,
  searchMin: 2,
  searchMax: 60,
  cursorMax: 512,
  bodyMaxBytes: 16 * 1024,
  usernameMax: 64,
  passwordMax: 200,
  idempotencyKeyMax: 100,
  headlineMax: NOTICE_LIMITS.headlineMax,
  descriptionMax: NOTICE_LIMITS.descriptionMax,
  routesMax: NOTICE_LIMITS.routesMax,
} as const
