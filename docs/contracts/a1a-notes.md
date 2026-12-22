# A1a notes: access gate and settings (migration 20261223000200)

Decisions
- Own-row read on profiles needs is_active. The contract says "any authenticated user", but the existing test and the brief say a deactivated user reads nothing. get_my_session() still works for that user and returns is_active=false, so the UI should use it, not the profiles table.
- get_my_session() returns SQL null when the token has no profile. record_login() raises 42501 in that case.
- set_setting returns 22023 for an unknown key and for a wrong value. The rules are a CHECK constraint on app_settings, so a new setting key needs a migration that extends app_settings_value_valid.
- Photo counts: whole number 1 to 100 (0 refused, because it would switch the QC photo rule off). Retention: 0 to 100, decimals allowed.
- upsert_*: an id that does not exist gives P0002, a blank name 23514, a missing value 23502, a duplicate name or partner order 23505.
- partner_share_versions rows cannot be updated or deleted, partners cannot be deleted, login_events is append-only. These triggers bind the service role too.
- split_by_shares stays callable by a user who must change the password: it is pure arithmetic and reads no data.

The lead must know
- AUDIT ACTOR GAP: the actor in audit_logs is auth.uid(). Edge Functions write with the service role, which has no uid, so user administration (create, deactivate, capabilities, temporary password) is audited with an empty actor unless A1b or the lead solves it. SPEC section 7 requires an actor. Suggested fix: a service-role-only RPC that takes the actor id and does the change in one transaction (it also makes set_capabilities atomic). Not built: it is outside this contract.
- A share version typed wrong for a date cannot be corrected for that same date (unique per partner and date, no edit RPC). Owner question: is a correction path wanted?
- add_partner_share_version accepts a date inside a closed month. Phase 8 must decide what that means for distributions.
- Partner sort_order is unique, so swapping two partners takes three saves through a temporary number.
- record_login() can be called more than once per session; repeated calls add rows.
- 01_access.test.sql allow-list now has my 7 functions. Every other migration that adds a browser-callable public function must be added there too, or that test fails.
