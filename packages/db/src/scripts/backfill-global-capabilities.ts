import { pathToFileURL } from "node:url"

import pg from "pg"

type BackfillMode = "dry-run" | "apply"

export type GlobalCapabilitiesBackfillOptions = {
	mode: BackfillMode
	connectionString?: string
	mergedConnectionString?: string
	sourceQlegalConnectionString?: string
	sourceNotarioConnectionString?: string
}

export type GlobalCapabilitiesBackfillCounts = {
	siblingUsersToAttach: number
	identityProfilesToProject: number
	enpProfilesToProject: number
	enpCredentialProfilesToSync: number
	esnappedAccountsToProject: number
	walletRowsToMerge: number
	walletGlobalProfilesToMerge: number
	conflictingProviderIdentities: number
	conflictingSamePlatformUsers: number
}

type CountRow = { count: number | string }

function parseCount(row: CountRow | undefined): number {
	const raw = row?.count ?? 0
	const count = typeof raw === "number" ? raw : Number.parseInt(raw, 10)
	return Number.isFinite(count) ? count : 0
}

function redactUrl(connectionString: string | undefined): string {
	if (!connectionString) return "(missing)"
	try {
		const url = new URL(connectionString)
		if (url.password) url.password = "REDACTED"
		return url.toString()
	} catch {
		return "(unparseable)"
	}
}

export function parseBackfillArgs(argv = process.argv.slice(2)): Pick<
	GlobalCapabilitiesBackfillOptions,
	"mode"
> {
	return { mode: argv.includes("--apply") ? "apply" : "dry-run" }
}

export function assertSafeGlobalCapabilitiesBackfillTarget(
	options: GlobalCapabilitiesBackfillOptions
): string {
	const connectionString = options.connectionString
	if (!connectionString) {
		throw new Error("DATABASE_URL is required")
	}

	const sourceUrls = [
		options.sourceQlegalConnectionString,
		options.sourceNotarioConnectionString,
	].filter(Boolean)
	if (sourceUrls.includes(connectionString)) {
		throw new Error("Refusing to run global capability backfill against a source/original DB")
	}

	if (options.mode === "apply") {
		if (!options.mergedConnectionString) {
			throw new Error("QLEGAL_MERGED_DATABASE_URL is required for --apply")
		}
		if (connectionString !== options.mergedConnectionString) {
			throw new Error(
				`Refusing --apply: DATABASE_URL must equal QLEGAL_MERGED_DATABASE_URL (DATABASE_URL=${redactUrl(
					connectionString
				)})`
			)
		}
	}

	return connectionString
}

async function countOne(client: pg.Client, sql: string): Promise<number> {
	const result = await client.query<CountRow>(sql)
	return parseCount(result.rows.at(0))
}

export async function collectGlobalCapabilitiesBackfillCounts(
	client: pg.Client
): Promise<GlobalCapabilitiesBackfillCounts> {
	const [
		siblingUsersToAttach,
		identityProfilesToProject,
		enpProfilesToProject,
		enpCredentialProfilesToSync,
		esnappedAccountsToProject,
		walletRowsToMerge,
		walletGlobalProfilesToMerge,
		conflictingProviderIdentities,
		conflictingSamePlatformUsers,
	] = await Promise.all([
		countOne(
			client,
			`
				with certified_profiles as (
					select
						u.global_profile_id,
						u.email,
						a.provider_id,
						a.account_id,
						case
							when ep.certificate_id is not null
								and ep.certificate_id not ilike 'ADMIN-ENP-%'
							then 1
							else 0
						end as real_certificate_rank,
						ep.updated_at
					from users u
					join enp_profiles ep on ep.user_id = u.id
					left join accounts a on a.user_id = u.id
					where u.deleted_at is null
						and u.global_profile_id is not null
						and ep.certificate_status = 'certified'
						and coalesce(ep.sc_commission_status, 'active') not in (
							'inactive',
							'cancelled',
							'revoked',
							'disqualified'
						)
				),
				provider_canonical as (
					select provider_id, account_id, global_profile_id
					from (
						select
							provider_id,
							account_id,
							global_profile_id,
							row_number() over (
								partition by provider_id, account_id
								order by real_certificate_rank desc, updated_at desc nulls last
							) as rn
						from certified_profiles
						where provider_id is not null and account_id is not null
					) ranked
					where rn = 1
				),
				provider_targets as (
					select distinct u.id, pc.global_profile_id
					from provider_canonical pc
					join accounts a
						on a.provider_id = pc.provider_id
						and a.account_id = pc.account_id
					join users u on u.id = a.user_id
					where u.deleted_at is null
						and u.global_profile_id is distinct from pc.global_profile_id
						and not exists (
							select 1
							from users existing
							where existing.deleted_at is null
								and existing.id <> u.id
								and existing.platform_id is not distinct from u.platform_id
								and existing.global_profile_id = pc.global_profile_id
						)
				),
				email_canonical as (
					select email_key, max(global_profile_id) as global_profile_id
					from (
						select lower(email) as email_key, global_profile_id
						from certified_profiles
						where email is not null and trim(email) <> ''
						group by lower(email), global_profile_id
					) grouped
					group by email_key
					having count(*) = 1
				),
				email_targets as (
					select distinct u.id, ec.global_profile_id
					from email_canonical ec
					join users u on lower(u.email) = ec.email_key
					where u.deleted_at is null
						and u.global_profile_id is distinct from ec.global_profile_id
						and not exists (
							select 1
							from users existing
							where existing.deleted_at is null
								and existing.id <> u.id
								and existing.platform_id is not distinct from u.platform_id
								and existing.global_profile_id = ec.global_profile_id
						)
						and not exists (
							select 1 from provider_targets pt where pt.id = u.id
						)
				),
				targets as (
					select id from provider_targets
					union
					select id from email_targets
				)
				select count(*)::int as count from targets
			`
		),
		countOne(
			client,
			`
				with identity_candidates as (
					select distinct u.global_profile_id
					from users u
					join client_profiles cp on cp.user_id = u.id
					where u.deleted_at is null
						and u.global_profile_id is not null
						and cp.identity_status = 'verified'
					union
					select distinct u.global_profile_id
					from users u
					join enp_profiles ep on ep.user_id = u.id
					where u.deleted_at is null
						and u.global_profile_id is not null
						and ep.identity_status = 'verified'
					union
					select distinct u.global_profile_id
					from users u
					where u.deleted_at is null
						and u.global_profile_id is not null
						and u.kyc_bypass = true
				)
				select count(*)::int as count
				from identity_candidates c
				left join global_profile_identity_statuses gis
					on gis.global_profile_id = c.global_profile_id
					and (gis.identity_status = 'verified' or gis.kyc_bypass = true)
				where gis.global_profile_id is null
			`
		),
		countOne(
			client,
			`
				with enp_candidates as (
					select distinct u.global_profile_id
					from users u
					join enp_profiles ep on ep.user_id = u.id
					where u.deleted_at is null
						and u.global_profile_id is not null
						and ep.certificate_status = 'certified'
						and coalesce(ep.sc_commission_status, 'active') not in (
							'inactive',
							'cancelled',
							'revoked',
							'disqualified'
						)
				)
				select count(*)::int as count
				from enp_candidates c
				left join global_profile_enp_statuses ges
					on ges.global_profile_id = c.global_profile_id
					and ges.status = 'active'
				where ges.global_profile_id is null
			`
		),
		countOne(
			client,
			`
				with source_enps as (
					select distinct on (u.global_profile_id)
						u.global_profile_id,
						u.id as source_user_id,
						ep.roll_no,
						ep.roll_date,
						ep.npn_commission_no,
						ep.commission_valid_until,
						ep.sc_commission_status,
						ep.sc_commission_status_synced_at,
						ep.sc_commission_status_admin_override,
						ep.ptr_no,
						ep.ptr_location,
						ep.ptr_date,
						ep.ibp_no,
						ep.ibp_date,
						ep.mcle_no,
						ep.mcle_period,
						ep.mcle_date,
						ep.notary_address,
						ep.home_street,
						ep.barangay,
						ep.city_province,
						ep.certificate_status,
						ep.certificate_id,
						ep.certificate_file_object_id,
						ep.retake_count,
						ep.directory_base_fee_php,
						ep.directory_specializations,
						ep.legal_specializations,
						ep.notarial_act_rates,
						ep.directory_offered_modes,
						ep.course_completed_at,
						ep.token_purchase_supplement_acknowledged_at,
						ep.open_availability_json,
						ep.weekly_availability_json,
						case
							when ep.certificate_id is not null
								and ep.certificate_id not ilike 'ADMIN-ENP-%'
							then 1
							else 0
						end as real_certificate_rank,
						ep.updated_at
					from users u
					join enp_profiles ep on ep.user_id = u.id
					where u.deleted_at is null
						and u.global_profile_id is not null
						and ep.certificate_status = 'certified'
						and coalesce(ep.sc_commission_status, 'active') not in (
							'inactive',
							'cancelled',
							'revoked',
							'disqualified'
						)
					order by
						u.global_profile_id,
						real_certificate_rank desc,
						ep.updated_at desc nulls last
				)
				select count(*)::int as count
				from source_enps src
				join users u on u.global_profile_id = src.global_profile_id
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.id <> src.source_user_id
					and (
						ep.roll_no is distinct from src.roll_no
						or ep.roll_date is distinct from src.roll_date
						or ep.npn_commission_no is distinct from src.npn_commission_no
						or ep.commission_valid_until is distinct from src.commission_valid_until
						or ep.sc_commission_status is distinct from src.sc_commission_status
						or ep.sc_commission_status_synced_at is distinct from src.sc_commission_status_synced_at
						or ep.sc_commission_status_admin_override is distinct from src.sc_commission_status_admin_override
						or ep.ptr_no is distinct from src.ptr_no
						or ep.ptr_location is distinct from src.ptr_location
						or ep.ptr_date is distinct from src.ptr_date
						or ep.ibp_no is distinct from src.ibp_no
						or ep.ibp_date is distinct from src.ibp_date
						or ep.mcle_no is distinct from src.mcle_no
						or ep.mcle_period is distinct from src.mcle_period
						or ep.mcle_date is distinct from src.mcle_date
						or ep.notary_address is distinct from src.notary_address
						or ep.home_street is distinct from src.home_street
						or ep.barangay is distinct from src.barangay
						or ep.city_province is distinct from src.city_province
						or ep.certificate_status is distinct from src.certificate_status
						or ep.certificate_id is distinct from src.certificate_id
						or ep.certificate_file_object_id is distinct from src.certificate_file_object_id
						or ep.retake_count is distinct from src.retake_count
						or ep.directory_base_fee_php is distinct from src.directory_base_fee_php
						or ep.directory_specializations is distinct from src.directory_specializations
						or ep.legal_specializations is distinct from src.legal_specializations
						or ep.notarial_act_rates is distinct from src.notarial_act_rates
						or ep.directory_offered_modes is distinct from src.directory_offered_modes
						or ep.course_completed_at is distinct from src.course_completed_at
						or ep.token_purchase_supplement_acknowledged_at is distinct from src.token_purchase_supplement_acknowledged_at
						or ep.open_availability_json is distinct from src.open_availability_json
						or ep.weekly_availability_json is distinct from src.weekly_availability_json
					)
			`
		),
		countOne(
			client,
			`
				with source_accounts as (
					select distinct on (u.global_profile_id)
						u.global_profile_id,
						u.id as source_user_id
					from users u
					join enp_profiles ep on ep.user_id = u.id
					join esnapped_accounts ea on ea.enp_user_id = u.id and ea.deleted_at is null
					where u.deleted_at is null
						and u.global_profile_id is not null
						and ep.certificate_status = 'certified'
					order by
						u.global_profile_id,
						case when ea.status = 'connected' then 0 else 1 end,
						ea.updated_at desc nulls last
				)
				select count(*)::int as count
				from source_accounts src
				join users u on u.global_profile_id = src.global_profile_id
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.id <> src.source_user_id
					and not exists (
						select 1
						from esnapped_accounts existing
						where existing.enp_user_id = u.id
							and existing.deleted_at is null
					)
			`
		),
		countOne(
			client,
			`
				select count(*)::int as count
				from client_token_wallets w
				join users u on u.id = w.user_id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and not exists (
						select 1
						from global_profile_qredit_ledger gl
						where gl.global_profile_id = u.global_profile_id
							and gl.entry_type = 'wallet_migration'
							and gl.metadata->>'sourceTable' = 'client_token_wallets'
							and gl.metadata->>'sourceUserId' = w.user_id
							and gl.metadata->>'sourceWorkspaceSubOrgId' = w.workspace_sub_org_id
					)
			`
		),
		countOne(
			client,
			`
				select count(distinct u.global_profile_id)::int as count
				from client_token_wallets w
				join users u on u.id = w.user_id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and not exists (
						select 1
						from global_profile_qredit_ledger gl
						where gl.global_profile_id = u.global_profile_id
							and gl.entry_type = 'wallet_migration'
							and gl.metadata->>'sourceTable' = 'client_token_wallets'
							and gl.metadata->>'sourceUserId' = w.user_id
							and gl.metadata->>'sourceWorkspaceSubOrgId' = w.workspace_sub_org_id
					)
			`
		),
		countOne(
			client,
			`
				select count(*)::int as count
				from (
					select provider_id, account_id
					from global_profile_accounts
					group by provider_id, account_id
					having count(distinct global_profile_id) > 1
				) conflicts
			`
		),
		countOne(
			client,
			`
				select count(*)::int as count
				from (
					select platform_id, lower(email) as email
					from users
					where deleted_at is null
					group by platform_id, lower(email)
					having count(*) > 1
				) conflicts
			`
		),
	])

	return {
		siblingUsersToAttach,
		identityProfilesToProject,
		enpProfilesToProject,
		enpCredentialProfilesToSync,
		esnappedAccountsToProject,
		walletRowsToMerge,
		walletGlobalProfilesToMerge,
		conflictingProviderIdentities,
		conflictingSamePlatformUsers,
	}
}

export function formatGlobalCapabilitiesBackfillCounts(
	counts: GlobalCapabilitiesBackfillCounts,
	mode: BackfillMode
): string {
	return [
		`Global capabilities backfill ${mode === "apply" ? "apply" : "dry-run"}`,
		`sibling_users_to_attach=${counts.siblingUsersToAttach}`,
		`identity_profiles_to_project=${counts.identityProfilesToProject}`,
		`enp_profiles_to_project=${counts.enpProfilesToProject}`,
		`enp_credential_profiles_to_sync=${counts.enpCredentialProfilesToSync}`,
		`esnapped_accounts_to_project=${counts.esnappedAccountsToProject}`,
		`wallet_rows_to_merge=${counts.walletRowsToMerge}`,
		`wallet_global_profiles_to_merge=${counts.walletGlobalProfilesToMerge}`,
		`conflicting_provider_identities=${counts.conflictingProviderIdentities}`,
		`conflicting_same_platform_users=${counts.conflictingSamePlatformUsers}`,
	].join("\n")
}

async function applyGlobalCapabilitiesBackfill(client: pg.Client): Promise<void> {
	await client.query("begin")
	try {
		await client.query(`
			with certified_profiles as (
				select
					u.global_profile_id,
					u.email,
					a.provider_id,
					a.account_id,
					case
						when ep.certificate_id is not null
							and ep.certificate_id not ilike 'ADMIN-ENP-%'
						then 1
						else 0
					end as real_certificate_rank,
					ep.updated_at
				from users u
				join enp_profiles ep on ep.user_id = u.id
				left join accounts a on a.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.certificate_status = 'certified'
					and coalesce(ep.sc_commission_status, 'active') not in (
						'inactive',
						'cancelled',
						'revoked',
						'disqualified'
					)
			),
			provider_canonical as (
				select provider_id, account_id, global_profile_id
				from (
					select
						provider_id,
						account_id,
						global_profile_id,
						row_number() over (
							partition by provider_id, account_id
							order by real_certificate_rank desc, updated_at desc nulls last
						) as rn
					from certified_profiles
					where provider_id is not null and account_id is not null
				) ranked
				where rn = 1
			),
			provider_targets as (
				select distinct u.id, pc.global_profile_id
				from provider_canonical pc
				join accounts a
					on a.provider_id = pc.provider_id
					and a.account_id = pc.account_id
				join users u on u.id = a.user_id
					where u.deleted_at is null
						and u.global_profile_id is distinct from pc.global_profile_id
						and not exists (
							select 1
							from users existing
							where existing.deleted_at is null
								and existing.id <> u.id
								and existing.platform_id is not distinct from u.platform_id
								and existing.global_profile_id = pc.global_profile_id
						)
				),
			email_canonical as (
				select email_key, max(global_profile_id) as global_profile_id
				from (
					select lower(email) as email_key, global_profile_id
					from certified_profiles
					where email is not null and trim(email) <> ''
					group by lower(email), global_profile_id
				) grouped
				group by email_key
				having count(*) = 1
			),
			email_targets as (
				select distinct u.id, ec.global_profile_id
				from email_canonical ec
				join users u on lower(u.email) = ec.email_key
				where u.deleted_at is null
					and u.global_profile_id is distinct from ec.global_profile_id
					and not exists (
						select 1
						from users existing
						where existing.deleted_at is null
							and existing.id <> u.id
							and existing.platform_id is not distinct from u.platform_id
							and existing.global_profile_id = ec.global_profile_id
					)
					and not exists (
						select 1 from provider_targets pt where pt.id = u.id
					)
			),
			targets as (
				select id, global_profile_id from provider_targets
				union
				select id, global_profile_id from email_targets
			)
			update users u
			set
				global_profile_id = targets.global_profile_id,
				updated_at = now()
			from targets
			where u.id = targets.id
				and u.deleted_at is null
				and u.global_profile_id is distinct from targets.global_profile_id
		`)

		await client.query(`
			with certified_profiles as (
				select
					u.global_profile_id,
					a.provider_id,
					a.account_id,
					case
						when ep.certificate_id is not null
							and ep.certificate_id not ilike 'ADMIN-ENP-%'
						then 1
						else 0
					end as real_certificate_rank,
					ep.updated_at
				from users u
				join enp_profiles ep on ep.user_id = u.id
				join accounts a on a.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.certificate_status = 'certified'
					and coalesce(ep.sc_commission_status, 'active') not in (
						'inactive',
						'cancelled',
						'revoked',
						'disqualified'
					)
			),
			provider_canonical as (
				select provider_id, account_id, global_profile_id
				from (
					select
						provider_id,
						account_id,
						global_profile_id,
						row_number() over (
							partition by provider_id, account_id
							order by real_certificate_rank desc, updated_at desc nulls last
						) as rn
					from certified_profiles
				) ranked
				where rn = 1
			)
			update global_profile_accounts gpa
			set
				global_profile_id = pc.global_profile_id,
				updated_at = now()
			from provider_canonical pc
			where gpa.provider_id = pc.provider_id
				and gpa.account_id = pc.account_id
				and gpa.global_profile_id is distinct from pc.global_profile_id
		`)

		await client.query(`
			with identity_sources as (
				select
					u.global_profile_id,
					u.platform_id,
					u.id as user_id,
					cp.identity_status,
					cp.identity_verified_at,
					cp.identity_last_expired_at,
					cp.government_id_valid_until,
					cp.government_id_type,
					cp.government_id_expiry_kind,
					u.kyc_bypass,
					cp.latest_hyperverge_txn_id,
					cp.hyperverge_dedupe_uid,
					cp.updated_at,
					1 as priority
				from users u
				join client_profiles cp on cp.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and (cp.identity_status = 'verified' or u.kyc_bypass = true)
				union all
				select
					u.global_profile_id,
					u.platform_id,
					u.id as user_id,
					ep.identity_status,
					ep.identity_verified_at,
					ep.identity_last_expired_at,
					ep.government_id_valid_until,
					ep.government_id_type,
					ep.government_id_expiry_kind,
					u.kyc_bypass,
					ep.latest_hyperverge_txn_id,
					ep.hyperverge_dedupe_uid,
					ep.updated_at,
					2 as priority
				from users u
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and (ep.identity_status = 'verified' or u.kyc_bypass = true)
			),
			ranked as (
				select distinct on (global_profile_id) *
				from identity_sources
				order by
					global_profile_id,
					case when identity_status = 'verified' then 0 else 1 end,
					case when coalesce(kyc_bypass, false) then 1 else 0 end,
					identity_verified_at desc nulls last,
					updated_at desc nulls last
			)
			insert into global_profile_identity_statuses (
				global_profile_id,
				identity_status,
				identity_verified_at,
				identity_last_expired_at,
				government_id_valid_until,
				government_id_type,
				government_id_expiry_kind,
				kyc_bypass,
				liveness_bypass,
				latest_hyperverge_txn_id,
				hyperverge_dedupe_uid,
				source_platform_id,
				source_user_id,
				created_at,
				updated_at
			)
			select
				global_profile_id,
				case when identity_status = 'verified' then 'verified' else 'unverified' end,
				identity_verified_at,
				identity_last_expired_at,
				government_id_valid_until,
				government_id_type,
				coalesce(government_id_expiry_kind, 'unknown'),
				coalesce(kyc_bypass, false),
				coalesce(kyc_bypass, false),
				latest_hyperverge_txn_id,
				hyperverge_dedupe_uid,
				platform_id,
				user_id,
				now(),
				now()
			from ranked
			on conflict (global_profile_id) do update set
				identity_status = excluded.identity_status,
				identity_verified_at = coalesce(excluded.identity_verified_at, global_profile_identity_statuses.identity_verified_at),
				identity_last_expired_at = coalesce(excluded.identity_last_expired_at, global_profile_identity_statuses.identity_last_expired_at),
				government_id_valid_until = coalesce(excluded.government_id_valid_until, global_profile_identity_statuses.government_id_valid_until),
				government_id_type = coalesce(excluded.government_id_type, global_profile_identity_statuses.government_id_type),
				government_id_expiry_kind = excluded.government_id_expiry_kind,
				kyc_bypass = global_profile_identity_statuses.kyc_bypass or excluded.kyc_bypass,
				liveness_bypass = global_profile_identity_statuses.liveness_bypass or excluded.liveness_bypass,
				latest_hyperverge_txn_id = coalesce(excluded.latest_hyperverge_txn_id, global_profile_identity_statuses.latest_hyperverge_txn_id),
				hyperverge_dedupe_uid = coalesce(excluded.hyperverge_dedupe_uid, global_profile_identity_statuses.hyperverge_dedupe_uid),
				source_platform_id = coalesce(excluded.source_platform_id, global_profile_identity_statuses.source_platform_id),
				source_user_id = coalesce(excluded.source_user_id, global_profile_identity_statuses.source_user_id),
				updated_at = now()
		`)

		await client.query(`
			with enp_sources as (
				select
					u.global_profile_id,
					u.platform_id,
					u.id as user_id,
					ep.identity_verified_at,
					ep.certificate_status,
					ep.certificate_id,
					ep.commission_valid_until,
					ep.sc_commission_status,
					ep.updated_at
				from users u
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.certificate_status = 'certified'
					and coalesce(ep.sc_commission_status, 'active') not in (
						'inactive',
						'cancelled',
						'revoked',
						'disqualified'
					)
			),
			ranked as (
				select distinct on (global_profile_id) *
				from enp_sources
				order by global_profile_id, updated_at desc nulls last
			)
			insert into global_profile_enp_statuses (
				global_profile_id,
				status,
				certified_at,
				certificate_status,
				certificate_id,
				commission_valid_until,
				sc_commission_status,
				source_platform_id,
				source_user_id,
				created_at,
				updated_at
			)
			select
				global_profile_id,
				'active',
				identity_verified_at,
				certificate_status,
				certificate_id,
				commission_valid_until,
				sc_commission_status,
				platform_id,
				user_id,
				now(),
				now()
			from ranked
			on conflict (global_profile_id) do update set
				status = 'active',
				certified_at = coalesce(excluded.certified_at, global_profile_enp_statuses.certified_at),
				certificate_status = excluded.certificate_status,
				certificate_id = coalesce(excluded.certificate_id, global_profile_enp_statuses.certificate_id),
				commission_valid_until = coalesce(excluded.commission_valid_until, global_profile_enp_statuses.commission_valid_until),
				sc_commission_status = coalesce(excluded.sc_commission_status, global_profile_enp_statuses.sc_commission_status),
				source_platform_id = coalesce(excluded.source_platform_id, global_profile_enp_statuses.source_platform_id),
				source_user_id = coalesce(excluded.source_user_id, global_profile_enp_statuses.source_user_id),
				updated_at = now()
		`)

		await client.query(`
			with source_enps as (
				select distinct on (u.global_profile_id)
					u.global_profile_id,
					u.id as source_user_id,
					ep.roll_no,
					ep.roll_date,
					ep.npn_commission_no,
					ep.commission_valid_until,
					ep.sc_commission_status,
					ep.sc_commission_status_synced_at,
					ep.sc_commission_status_admin_override,
					ep.ptr_no,
					ep.ptr_location,
					ep.ptr_date,
					ep.ibp_no,
					ep.ibp_date,
					ep.mcle_no,
					ep.mcle_period,
					ep.mcle_date,
					ep.notary_address,
					ep.home_street,
					ep.barangay,
					ep.city_province,
					ep.certificate_status,
					ep.certificate_id,
					ep.certificate_file_object_id,
					ep.retake_count,
					ep.directory_base_fee_php,
					ep.directory_specializations,
					ep.legal_specializations,
					ep.notarial_act_rates,
					ep.directory_offered_modes,
					ep.course_completed_at,
					ep.token_purchase_supplement_acknowledged_at,
					ep.open_availability_json,
					ep.weekly_availability_json,
					case
						when ep.certificate_id is not null
							and ep.certificate_id not ilike 'ADMIN-ENP-%'
						then 1
						else 0
					end as real_certificate_rank,
					ep.updated_at
				from users u
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.certificate_status = 'certified'
					and coalesce(ep.sc_commission_status, 'active') not in (
						'inactive',
						'cancelled',
						'revoked',
						'disqualified'
					)
				order by
					u.global_profile_id,
					real_certificate_rank desc,
					ep.updated_at desc nulls last
			),
			targets as (
				select ep.user_id, src.*
				from source_enps src
				join users u on u.global_profile_id = src.global_profile_id
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.id <> src.source_user_id
					and (
						ep.roll_no is distinct from src.roll_no
						or ep.roll_date is distinct from src.roll_date
						or ep.npn_commission_no is distinct from src.npn_commission_no
						or ep.commission_valid_until is distinct from src.commission_valid_until
						or ep.sc_commission_status is distinct from src.sc_commission_status
						or ep.sc_commission_status_synced_at is distinct from src.sc_commission_status_synced_at
						or ep.sc_commission_status_admin_override is distinct from src.sc_commission_status_admin_override
						or ep.ptr_no is distinct from src.ptr_no
						or ep.ptr_location is distinct from src.ptr_location
						or ep.ptr_date is distinct from src.ptr_date
						or ep.ibp_no is distinct from src.ibp_no
						or ep.ibp_date is distinct from src.ibp_date
						or ep.mcle_no is distinct from src.mcle_no
						or ep.mcle_period is distinct from src.mcle_period
						or ep.mcle_date is distinct from src.mcle_date
						or ep.notary_address is distinct from src.notary_address
						or ep.home_street is distinct from src.home_street
						or ep.barangay is distinct from src.barangay
						or ep.city_province is distinct from src.city_province
						or ep.certificate_status is distinct from src.certificate_status
						or ep.certificate_id is distinct from src.certificate_id
						or ep.certificate_file_object_id is distinct from src.certificate_file_object_id
						or ep.retake_count is distinct from src.retake_count
						or ep.directory_base_fee_php is distinct from src.directory_base_fee_php
						or ep.directory_specializations is distinct from src.directory_specializations
						or ep.legal_specializations is distinct from src.legal_specializations
						or ep.notarial_act_rates is distinct from src.notarial_act_rates
						or ep.directory_offered_modes is distinct from src.directory_offered_modes
						or ep.course_completed_at is distinct from src.course_completed_at
						or ep.token_purchase_supplement_acknowledged_at is distinct from src.token_purchase_supplement_acknowledged_at
						or ep.open_availability_json is distinct from src.open_availability_json
						or ep.weekly_availability_json is distinct from src.weekly_availability_json
					)
			)
			update enp_profiles ep
			set
				roll_no = targets.roll_no,
				roll_date = targets.roll_date,
				npn_commission_no = targets.npn_commission_no,
				commission_valid_until = targets.commission_valid_until,
				sc_commission_status = targets.sc_commission_status,
				sc_commission_status_synced_at = targets.sc_commission_status_synced_at,
				sc_commission_status_admin_override = coalesce(
					targets.sc_commission_status_admin_override,
					false
				),
				ptr_no = targets.ptr_no,
				ptr_location = targets.ptr_location,
				ptr_date = targets.ptr_date,
				ibp_no = targets.ibp_no,
				ibp_date = targets.ibp_date,
				mcle_no = targets.mcle_no,
				mcle_period = targets.mcle_period,
				mcle_date = targets.mcle_date,
				notary_address = targets.notary_address,
				home_street = targets.home_street,
				barangay = targets.barangay,
				city_province = targets.city_province,
				certificate_status = targets.certificate_status,
				certificate_id = targets.certificate_id,
				certificate_file_object_id = targets.certificate_file_object_id,
				retake_count = coalesce(targets.retake_count, 0),
				directory_base_fee_php = coalesce(targets.directory_base_fee_php, 500),
				directory_specializations = targets.directory_specializations,
				legal_specializations = targets.legal_specializations,
				notarial_act_rates = targets.notarial_act_rates,
				directory_offered_modes = targets.directory_offered_modes,
				course_completed_at = targets.course_completed_at,
				token_purchase_supplement_acknowledged_at =
					targets.token_purchase_supplement_acknowledged_at,
				open_availability_json = targets.open_availability_json,
				weekly_availability_json = targets.weekly_availability_json,
				updated_at = now()
			from targets
			where ep.user_id = targets.user_id
		`)

		await client.query(`
			with source_accounts as (
				select distinct on (u.global_profile_id)
					u.global_profile_id,
					u.id as source_user_id,
					ea.username,
					ea.password_encrypted,
					ea.hmac_secret_encrypted,
					ea.status,
					ea.verified_at,
					ea.last_error
				from users u
				join enp_profiles ep on ep.user_id = u.id
				join esnapped_accounts ea on ea.enp_user_id = u.id and ea.deleted_at is null
				where u.deleted_at is null
					and u.global_profile_id is not null
					and ep.certificate_status = 'certified'
				order by
					u.global_profile_id,
					case when ea.status = 'connected' then 0 else 1 end,
					ea.updated_at desc nulls last
			),
			targets as (
				select
					u.id as target_user_id,
					src.username,
					src.password_encrypted,
					src.hmac_secret_encrypted,
					src.status,
					src.verified_at,
					src.last_error
				from source_accounts src
				join users u on u.global_profile_id = src.global_profile_id
				join enp_profiles ep on ep.user_id = u.id
				where u.deleted_at is null
					and u.id <> src.source_user_id
					and not exists (
						select 1
						from esnapped_accounts existing
						where existing.enp_user_id = u.id
							and existing.deleted_at is null
					)
			)
			insert into esnapped_accounts (
				enp_user_id,
				username,
				password_encrypted,
				hmac_secret_encrypted,
				status,
				verified_at,
				last_error,
				created_at,
				updated_at
			)
			select
				target_user_id,
				username,
				password_encrypted,
				hmac_secret_encrypted,
				status,
				verified_at,
				last_error,
				now(),
				now()
			from targets
		`)

		await client.query(`
			with wallet_candidates as (
				select
					u.global_profile_id,
					u.platform_id,
					w.user_id,
					w.workspace_sub_org_id,
					w.available_tokens,
					w.token_debt,
					w.bonus_tokens,
					w.purchased_tokens,
					greatest(w.available_tokens - w.bonus_tokens, 0) as paid_available_tokens,
					case
						when row_number() over (
							partition by u.global_profile_id
							order by w.bonus_tokens desc, w.updated_at desc nulls last
						) = 1
						then greatest(w.bonus_tokens, 0)
						else 0
					end as retained_bonus_tokens,
					w.updated_at
				from client_token_wallets w
				join users u on u.id = w.user_id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and not exists (
						select 1
						from global_profile_qredit_ledger gl
						where gl.global_profile_id = u.global_profile_id
							and gl.entry_type = 'wallet_migration'
							and gl.metadata->>'sourceTable' = 'client_token_wallets'
							and gl.metadata->>'sourceUserId' = w.user_id
							and gl.metadata->>'sourceWorkspaceSubOrgId' = w.workspace_sub_org_id
					)
			),
			wallet_sums as (
				select
					global_profile_id,
					sum(paid_available_tokens + retained_bonus_tokens)::int as available_tokens,
					sum(token_debt)::int as token_debt
				from wallet_candidates
				group by global_profile_id
			)
			insert into global_profile_qredit_wallets (
				global_profile_id,
				available_tokens,
				token_debt,
				created_at,
				updated_at
			)
			select global_profile_id, available_tokens, token_debt, now(), now()
			from wallet_sums
			on conflict (global_profile_id) do update set
				available_tokens = global_profile_qredit_wallets.available_tokens + excluded.available_tokens,
				token_debt = global_profile_qredit_wallets.token_debt + excluded.token_debt,
				updated_at = now()
		`)

		await client.query(`
			with wallet_candidates as (
				select
					u.global_profile_id,
					u.platform_id,
					w.user_id,
					w.workspace_sub_org_id,
					w.available_tokens,
					w.token_debt,
					w.bonus_tokens,
					w.purchased_tokens,
					greatest(w.available_tokens - w.bonus_tokens, 0) as paid_available_tokens,
					case
						when row_number() over (
							partition by u.global_profile_id
							order by w.bonus_tokens desc, w.updated_at desc nulls last
						) = 1
						then greatest(w.bonus_tokens, 0)
						else 0
					end as retained_bonus_tokens,
					w.updated_at
				from client_token_wallets w
				join users u on u.id = w.user_id
				where u.deleted_at is null
					and u.global_profile_id is not null
					and not exists (
						select 1
						from global_profile_qredit_ledger gl
						where gl.global_profile_id = u.global_profile_id
							and gl.entry_type = 'wallet_migration'
							and gl.metadata->>'sourceTable' = 'client_token_wallets'
							and gl.metadata->>'sourceUserId' = w.user_id
							and gl.metadata->>'sourceWorkspaceSubOrgId' = w.workspace_sub_org_id
					)
			)
			insert into global_profile_qredit_ledger (
				global_profile_id,
				source_platform_id,
				actor_user_id,
				amount,
				entry_type,
				metadata,
				created_at
			)
			select
				global_profile_id,
				platform_id,
				user_id,
				paid_available_tokens + retained_bonus_tokens,
				'wallet_migration',
				jsonb_build_object(
					'sourceTable', 'client_token_wallets',
					'sourceUserId', user_id,
					'sourceWorkspaceSubOrgId', workspace_sub_org_id,
					'availableTokens', available_tokens,
					'tokenDebt', token_debt,
					'bonusTokens', bonus_tokens,
					'purchasedTokens', purchased_tokens,
					'paidAvailableTokens', paid_available_tokens,
					'retainedBonusTokens', retained_bonus_tokens
				),
				coalesce(updated_at, now())
			from wallet_candidates
		`)

		await client.query("commit")
	} catch (error) {
		await client.query("rollback").catch(() => undefined)
		throw error
	}
}

export async function runGlobalCapabilitiesBackfill(
	options: GlobalCapabilitiesBackfillOptions = {
		mode: parseBackfillArgs().mode,
		connectionString: process.env.DATABASE_URL,
		mergedConnectionString: process.env.QLEGAL_MERGED_DATABASE_URL,
		sourceQlegalConnectionString: process.env.SOURCE_QLEGAL_DB_URL,
		sourceNotarioConnectionString: process.env.SOURCE_NOTARIO_DB_URL,
	}
): Promise<GlobalCapabilitiesBackfillCounts> {
	const connectionString = assertSafeGlobalCapabilitiesBackfillTarget(options)
	const client = new pg.Client({ connectionString })
	await client.connect()

	try {
		const before = await collectGlobalCapabilitiesBackfillCounts(client)
		if (options.mode === "apply") {
			if (
				before.conflictingProviderIdentities > 0 ||
				before.conflictingSamePlatformUsers > 0
			) {
				throw new Error("Refusing --apply while duplicate identity conflicts remain")
			}
			await applyGlobalCapabilitiesBackfill(client)
			return collectGlobalCapabilitiesBackfillCounts(client)
		}
		return before
	} finally {
		await client.end()
	}
}

async function main() {
	const parsed = parseBackfillArgs()
	const options: GlobalCapabilitiesBackfillOptions = {
		mode: parsed.mode,
		connectionString: process.env.DATABASE_URL,
		mergedConnectionString: process.env.QLEGAL_MERGED_DATABASE_URL,
		sourceQlegalConnectionString: process.env.SOURCE_QLEGAL_DB_URL,
		sourceNotarioConnectionString: process.env.SOURCE_NOTARIO_DB_URL,
	}
	const counts = await runGlobalCapabilitiesBackfill(options)
	console.log(formatGlobalCapabilitiesBackfillCounts(counts, options.mode))
	if (options.mode === "dry-run") {
		console.log("")
		console.log("No writes performed. Re-run with --apply only after reviewing these counts.")
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exitCode = 1
	})
}
