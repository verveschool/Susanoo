# Portfolio preview

Use only an isolated synthetic Supabase project. This fixture does not run as an automatic migration. Leave production and the production Auth templates alone.

Run `npm ci` and `node --test tests/member-access.test.mjs tests/portfolio-auth.test.mjs`. The tests use a disposable database and simulated HTTP responses.

The preview uses the existing workspace settings and session cookie. The portfolio route requires WORKSPACE_DATA_MODE=synthetic, WORKSPACE_SUPABASE_URL and WORKSPACE_SUPABASE_PUBLISHABLE_KEY. Configure the isolated database with the workspace schema and tests/portfolio/member.sql. The SQL assumes a fresh fixture and creates private tables. The candidate assigned to the test Scout needs a unique email.

Email is disabled by default. For an approved test, set PORTFOLIO_TEST_OTP=enabled and PORTFOLIO_TEST_INBOXES to a comma-separated list of tester addresses in the preview environment only. Configure both Supabase signup confirmation and magic link templates to display {{ .Token }}. Use a captured mail service for synthetic testing. Do not use real candidate addresses. Restrict signup and mail at the Auth provider too. The application allowlist only governs requests through this page.

Use /portfolio to request a code for an existing account. The Scout can invite a new test account by selecting its assigned candidate. Only that action requests account creation. If delivery fails, renew the invitation on the same profile. Verify the confirmation code, accept the invitation and ask for a single role. Confirm an unrelated role remains locked. Cancelling a pending invite permits another invite. Withdrawing a linked account requires review before restoration.


On the feat/scout-member-portfolio Vercel preview, the existing Susanoo integration provides SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY when no explicit workspace settings exist. This binding is limited to the isolated project and this branch. Production does not use it. Email codes remain off by default.
