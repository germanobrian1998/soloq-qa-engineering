/**
 * KATA Architecture - Environment Variables Configuration
 *
 * PROJECT-OWNED. `bun sync` never overwrites this file: every project adapts
 * its environments, its URLs, its credential map and its auth endpoints, and
 * that adaptation is the point.
 *
 * The synced half is `config/variables.core.ts`. It holds the `.env` bootstrap,
 * the Atlassian instance-resolver wiring, and the TMS / browser / reporting
 * blocks that synced code reads. Those used to live here, which meant an
 * adapted copy of this file stopped receiving resolver fixes — and the resolver
 * feeds `config.tms.jira.url`, the host the Jira-Direct TMS provider WRITES
 * results back onto. A stale host there does not fail loudly; it writes to the
 * wrong site in silence.
 *
 * WHAT TO EDIT HERE: `Environment`, `envDataMap`, `userCredentialsMap`, and the
 * `auth` block. Everything else is imported and should be changed upstream.
 *
 * Bun automatically loads .env files - no dotenv dependency needed.
 * But the Playwright VSCode extension requires reading process.env as Node.js,
 * so the core calls loadEnvFile() at import time.
 *
 * Usage:
 *   import { config, env } from '@variables';
 */

import {
  BROWSER_CONFIG,
  CORE_ENV,
  REPORTING_CONFIG,
  TMS_CONFIG,
} from './variables.core';

// ============================================
// Environment Type Definitions
// ============================================

export type Environment = 'local' | 'staging'; // Add more when needed (e.g., 'production')

// ============================================
// Test-User Credentials (variables from .env)
// Which variable holds which environment's credentials is project vocabulary,
// so the read stays here rather than in the synced core.
//
// Nothing validates these up front: not the installer, not the doctor, not the
// env schema, not `test:env:check`. The framework has no opinion on whether
// your app has a login. The one consumer that needs a value is `config.testUser`
// below, which throws a NAMED error the moment something reads it while the
// pair for the active environment is empty. The two auth setups in
// `tests/setup/` read it at t=0, so a missing credential is the first line of
// the run instead of an app-side login failure.
// ============================================

const {
  LOCAL_USER_EMAIL, // Used when TEST_ENV=local
  LOCAL_USER_PASSWORD, // Used when TEST_ENV=local
  STAGING_USER_EMAIL, // Used when TEST_ENV=staging
  STAGING_USER_PASSWORD, // Used when TEST_ENV=staging
  LOCAL_USER_B_EMAIL,
  LOCAL_USER_B_PASSWORD,
  STAGING_USER_B_EMAIL,
  STAGING_USER_B_PASSWORD,
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
} = process.env;

const userCredentialsMap: Record<Environment, { email: string, password: string }> = {
  local: {
    email: LOCAL_USER_EMAIL ?? '',
    password: LOCAL_USER_PASSWORD ?? '',
  },
  staging: {
    email: STAGING_USER_EMAIL ?? '',
    password: STAGING_USER_PASSWORD ?? '',
  },
};

/**
 * The names `.env` uses for each environment's pair, for the error message
 * only. Keep in step with the destructuring above when you rename them.
 */
const userCredentialVarNames: Record<Environment, { email: string, password: string }> = {
  local: { email: 'LOCAL_USER_EMAIL', password: 'LOCAL_USER_PASSWORD' },
  staging: { email: 'STAGING_USER_EMAIL', password: 'STAGING_USER_PASSWORD' },
};

const secondUserCredentialsMap: Record<Environment, { email: string, password: string }> = {
  local: { email: LOCAL_USER_B_EMAIL ?? '', password: LOCAL_USER_B_PASSWORD ?? '' },
  staging: { email: STAGING_USER_B_EMAIL ?? '', password: STAGING_USER_B_PASSWORD ?? '' },
};

const secondUserCredentialVarNames: Record<Environment, { email: string, password: string }> = {
  local: { email: 'LOCAL_USER_B_EMAIL', password: 'LOCAL_USER_B_PASSWORD' },
  staging: { email: 'STAGING_USER_B_EMAIL', password: 'STAGING_USER_B_PASSWORD' },
};

// ============================================
// Environment Detection
// ============================================

export const env = {
  ...CORE_ENV,
  current: CORE_ENV.current as Environment,
  isLocal: CORE_ENV.current === 'local',
  isStaging: CORE_ENV.current === 'staging',
} as const;

// ============================================
// ENV DATA Mapping (hardcoded - not secrets because these are not sensitive data like credentials)
// ============================================

const { STAGING_BASE_URL, STAGING_API_URL } = process.env;

const envDataMap: Record<
  Environment,
  { base: string, api: string, user: { email: string, password: string } }
> = {
  local: {
    base: 'http://localhost:3000',
    api: 'http://localhost:3000/api',
    user: userCredentialsMap.local,
  },
  staging: {
    base: STAGING_BASE_URL || 'https://staging-upexsoloq.vercel.app',
    api: STAGING_API_URL || 'https://staging-upexsoloq.vercel.app/api',
    user: userCredentialsMap.staging,
  },
};
// The point of use for TEST_ENV. A value this file does not declare used to
// crash on `undefined.base` a few lines down; now it says which variable, which
// value, and which names this project accepts.
function resolveEnvData(): (typeof envDataMap)[Environment] {
  const data: (typeof envDataMap)[Environment] | undefined = envDataMap[env.current];
  if (data === undefined) {
    throw new Error(
      `TEST_ENV=${String(env.current)} names an environment this project does not declare. `
      + `Valid values (config/variables.ts envDataMap): ${Object.keys(envDataMap).join(', ')}. `
      + 'Add the environment there (and to the Environment type) or fix TEST_ENV in .env.',
    );
  }
  return data;
}
const envData = resolveEnvData();

/**
 * The active environment's test user, read at the point of use.
 *
 * Throws a NAMED error when either half is empty, so an unset credential fails
 * on the first read (the `ui-setup` / `api-setup` projects, or `bun run
 * api:login`) with the variable names, instead of surfacing later as a login
 * rejected by the app under test. A project whose app has no login never reads
 * this and never sees the error: remove the setup projects from
 * `playwright.config.ts` and `testUser` is simply never touched.
 */
function readTestUser(): { email: string, password: string } {
  const user = envData.user;
  if (user.email !== '' && user.password !== '') { return user; }
  const names = userCredentialVarNames[env.current];
  const missing = [user.email === '' ? names.email : null, user.password === '' ? names.password : null]
    .filter((n): n is string => n !== null);
  throw new Error(
    `Test user for TEST_ENV=${env.current} is not set: ${missing.join(', ')} `
    + '(declared in config/variables.ts, values in .env). '
    + 'No login in your app? Remove the ui-setup / api-setup projects from playwright.config.ts.',
  );
}

function readTestUserB(): { email: string, password: string } {
  const user = secondUserCredentialsMap[env.current];
  if (user.email !== '' && user.password !== '') { return user; }
  const names = secondUserCredentialVarNames[env.current];
  const missing = [user.email === '' ? names.email : null, user.password === '' ? names.password : null]
    .filter((n): n is string => n !== null);
  throw new Error(
    `Second test user for TEST_ENV=${env.current} is not set: ${missing.join(', ')} `
    + '(declared in .env.schema, values in .env). Only cross-user isolation tests read it.',
  );
}

// ============================================
// Main Configuration Object
// ============================================

export const config = {
  // URLs - selected by TEST_ENV from urlMap
  baseUrl: envData.base,
  apiUrl: envData.api,

  // Authentication config (Supabase Auth, called directly by the browser)
  auth: {
    supabaseUrl: SUPABASE_URL ?? '',
    supabaseAnonKey: SUPABASE_ANON_KEY ?? '',
    loginEndpoint: '/auth/v1/token?grant_type=password',
    tokenEndpoint: '/auth/v1/token', // Endpoint to intercept for token (used by page.waitForResponse)
    meEndpoint: '/auth/v1/user',
    tokenLifetimeSeconds: 604800, // 7 days (observed expires_in on staging)
    // Storage paths for authenticated sessions
    storageStatePath: '.auth/user.json',
    apiStatePath: '.auth/api-state.json',
  },

  // Test User (configure in .env). A getter: validated on first read, by name.
  get testUser(): { email: string, password: string } {
    return readTestUser();
  },

  get testUserB(): { email: string, password: string } {
    return readTestUserB();
  },

  // TMS / Browser / Reporting — synced (config/variables.core.ts)
  tms: TMS_CONFIG,
  browser: BROWSER_CONFIG,
  reporting: REPORTING_CONFIG,
} as const;
