-- Shared global capabilities foundation.
-- Additive only: this migration does not rewrite or delete existing platform wallet/profile rows.

create table if not exists global_profile_identity_statuses (
	global_profile_id text primary key references global_profiles(id) on delete cascade,
	identity_status text not null default 'unverified',
	identity_verified_at timestamp,
	identity_last_expired_at timestamp,
	government_id_valid_until timestamp,
	government_id_type text,
	government_id_expiry_kind text not null default 'unknown',
	kyc_bypass boolean not null default false,
	liveness_bypass boolean not null default false,
	latest_hyperverge_txn_id text references hyperverge_transactions(id) on delete set null,
	hyperverge_dedupe_uid text,
	source_platform_id text references platforms(id) on delete set null,
	source_user_id text references users(id) on delete set null,
	created_at timestamp not null default now(),
	updated_at timestamp not null default now(),
	constraint global_profile_identity_statuses_status_chk
		check (identity_status in ('unverified', 'pending', 'verified', 'failed')),
	constraint global_profile_identity_statuses_expiry_kind_chk
		check (government_id_expiry_kind in ('dated', 'none', 'unknown'))
);

create index if not exists global_profile_identity_statuses_status_idx
	on global_profile_identity_statuses(identity_status);
create index if not exists global_profile_identity_statuses_source_platform_idx
	on global_profile_identity_statuses(source_platform_id);
create index if not exists global_profile_identity_statuses_source_user_idx
	on global_profile_identity_statuses(source_user_id);

create table if not exists global_profile_enp_statuses (
	global_profile_id text primary key references global_profiles(id) on delete cascade,
	status text not null default 'none',
	certified_at timestamp,
	certificate_status text not null default 'none',
	certificate_id text,
	commission_valid_until timestamp,
	sc_commission_status text,
	source_platform_id text references platforms(id) on delete set null,
	source_user_id text references users(id) on delete set null,
	created_at timestamp not null default now(),
	updated_at timestamp not null default now(),
	constraint global_profile_enp_statuses_status_chk
		check (status in ('none', 'active', 'pending', 'suspended', 'revoked')),
	constraint global_profile_enp_statuses_certificate_status_chk
		check (certificate_status in ('none', 'certified', 'revoked'))
);

create index if not exists global_profile_enp_statuses_status_idx
	on global_profile_enp_statuses(status);
create index if not exists global_profile_enp_statuses_source_platform_idx
	on global_profile_enp_statuses(source_platform_id);
create index if not exists global_profile_enp_statuses_source_user_idx
	on global_profile_enp_statuses(source_user_id);

create table if not exists global_profile_qredit_wallets (
	global_profile_id text primary key references global_profiles(id) on delete cascade,
	available_tokens integer not null default 0,
	token_debt integer not null default 0,
	created_at timestamp not null default now(),
	updated_at timestamp not null default now()
);

create index if not exists global_profile_qredit_wallets_updated_at_idx
	on global_profile_qredit_wallets(updated_at);

create table if not exists global_profile_qredit_ledger (
	id text primary key default gen_random_uuid()::text,
	global_profile_id text not null references global_profiles(id) on delete cascade,
	source_platform_id text references platforms(id) on delete set null,
	actor_user_id text references users(id) on delete set null,
	amount integer not null,
	entry_type text not null,
	metadata jsonb not null default '{}'::jsonb,
	created_at timestamp not null default now()
);

create index if not exists global_profile_qredit_ledger_profile_created_idx
	on global_profile_qredit_ledger(global_profile_id, created_at);
create index if not exists global_profile_qredit_ledger_source_platform_idx
	on global_profile_qredit_ledger(source_platform_id);
create index if not exists global_profile_qredit_ledger_actor_user_idx
	on global_profile_qredit_ledger(actor_user_id);

-- Backfill outline for staged review only:
-- 1. Insert one global_profile_identity_statuses row per global_profile_id with any verified
--    client_profiles/enp_profiles row or users.kyc_bypass=true, choosing the freshest verified timestamp.
-- 2. Insert one global_profile_enp_statuses row per global_profile_id with any certified ENP row
--    whose SC commission status is not inactive/cancelled/revoked/disqualified.
-- 3. Insert one global_profile_qredit_wallets row per global_profile_id by summing existing
--    client_token_wallets for all active users attached to that global profile.
-- 4. Preserve old wallet row keys in global_profile_qredit_ledger.metadata during the apply script.
-- Do not run these as part of schema migration; use the guarded staged backfill plan.
