import { test } from 'node:test'
import assert from 'node:assert/strict'
import { backendConfig, productionOrigin } from '../lib/backend-config.mjs'

const preview = {
  VERCEL_ENV: 'preview',
  VERCEL_GIT_COMMIT_REF: 'feat/scout-member-portfolio',
  SUPABASE_URL: 'https://zblpnjxorsfdzowbuboy.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
}

test('only the portfolio preview can use the integrated Susanoo project', () => {
  assert.deepEqual(backendConfig(preview), {
    mode: 'synthetic', endpoint: preview.SUPABASE_URL,
    publishableKey: preview.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  })
  for (const change of [
    { SUPABASE_URL: productionOrigin },
    { SUPABASE_URL: 'https://another.supabase.co' },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: undefined },
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_invalid' },
    { VERCEL_GIT_COMMIT_REF: 'another' },
    { VERCEL_ENV: 'development' },
    { WORKSPACE_DATA_MODE: 'production' },
    { WORKSPACE_SUPABASE_URL: productionOrigin },
  ]) assert.equal(backendConfig({...preview, ...change}), null)
  const live = backendConfig({...preview, VERCEL_ENV:'production'})
  assert.equal(live.mode, 'production')
  assert.equal(live.endpoint, productionOrigin)
})
