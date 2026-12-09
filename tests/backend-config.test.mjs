import test from 'node:test';
import assert from 'node:assert/strict';
import {backendConfig,productionOrigin} from '../lib/backend-config.mjs';
test('local and preview environments never fall back to live records',()=>{
  assert.equal(backendConfig({NODE_ENV:'development'}),null);
  assert.equal(backendConfig({NODE_ENV:'production',VERCEL_ENV:'preview'}),null);
  assert.equal(backendConfig({NODE_ENV:'production',VERCEL_ENV:'preview',WORKSPACE_DATA_MODE:'production'}),null);
  const pilot={VERCEL_ENV:'preview',WORKSPACE_DATA_MODE:'synthetic',WORKSPACE_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_fixture',WORKSPACE_SUPABASE_URL:productionOrigin};
  assert.equal(backendConfig(pilot),null);
  assert.equal(backendConfig({...pilot,WORKSPACE_SUPABASE_URL:'https://isolated-project.supabase.co'}).mode,'synthetic');
  assert.equal(backendConfig({...pilot,WORKSPACE_SUPABASE_URL:'http://127.0.0.1:54321'}).mode,'synthetic');
  assert.equal(backendConfig({...pilot,WORKSPACE_SUPABASE_URL:'https://test.example/another-path'}),null);
  assert.equal(backendConfig({...pilot,WORKSPACE_SUPABASE_URL:'https://isolated-project.supabase.co',WORKSPACE_SUPABASE_PUBLISHABLE_KEY:'sb_secret_example'}),null);
  assert.equal(backendConfig({...pilot,WORKSPACE_SUPABASE_URL:'https://isolated-project.supabase.co',VERCEL_ENV:'production'}),null);
  assert.equal(backendConfig({VERCEL_ENV:'production'}).endpoint,productionOrigin);
  assert.equal(backendConfig({VERCEL_ENV:'production',WORKSPACE_SUPABASE_URL:'https://isolated-project.supabase.co'}),null);
});
