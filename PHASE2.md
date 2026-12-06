# Smart Dnevnik — Phase 2 implementation

Status: implementation awaiting authenticated end-to-end verification. Do not deploy the frontend until the API and UI acceptance checks pass.

## Storage

The existing nested application document is stored per authenticated user in user_workspaces.data. This preserves all Phase 1 fields and identifiers, including multiple companies, investors, sites, independent journals and page drafts. The earlier normalized business tables remain protected but are not the frontend's authoritative store.

save_workspace is an invoker RPC that uses RLS and an expected revision. A stale revision returns no rows, preventing silent concurrent overwrites. The client retains a user-scoped dirty copy and presents conflict recovery with JSON export. Polling occurs every five seconds while the page is visible. New remote data is not applied over an open form. Offline changes are retained locally, but a new login requires internet.

Legacy kst-gradjevinski-dnevnik-v4 data is not deleted. Only the administrator sees the guided transfer action. It exports a backup before transfer and refuses replacement when the cloud workspace already has sites. Other browsers/devices keep their own original local data.

## Authentication and administration

account-login resolves usernames on the server and uses Supabase password authentication. account-admin validates the JWT through Auth, checks the live profile and current session, and restricts administration to administrators. Neither endpoint exposes the service-role key. Account metadata is separate from business data. Administrators have no RLS ownership bypass.

New users require a password change. Password changes require the current password and a new password of at least 12 characters. Reset/deactivation advances access_after; RLS validates the session creation date, so refreshing an old token does not restore access. Expiration is checked server-side. Public signup must remain disabled in Supabase.

Remember me uses persistent browser storage; unchecked sessions use session storage. Sign-out retains per-user unsynchronized drafts.

## Deployment

Apply migrations in supabase/migrations in order. Deploy both edge functions with verify_jwt=false because they implement authentication themselves (account-login is the login endpoint; account-admin validates every JWT and session).

Frontend: static files at repository root, using the existing GitHub Pages workflow. No paid services, SDK in the browser, AI or additional modules.

## Verification

node --check app.js; node --check cloud.js; node --check sw.js.

test-api.mjs requires a temporary qa_phase2_admin Auth user with matching active administrator profile, supplied QA_PASSWORD via environment. Test users qa_phase2_b and qa_phase2_c and all their data must be removed afterwards by the operator. No test passwords or service keys belong in the repository.

Outstanding: authenticated API suite; browser login, administration, autosave/offline recovery and two-device conflict tests; publication after successful verification.
