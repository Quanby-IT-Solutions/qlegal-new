import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import test from "node:test"

import {
	assertSafeGlobalCapabilitiesBackfillTarget,
	formatGlobalCapabilitiesBackfillCounts,
	parseBackfillArgs,
} from "./backfill-global-capabilities.js"

test("parseBackfillArgs defaults to dry-run", () => {
	assert.deepEqual(parseBackfillArgs([]), { mode: "dry-run" })
	assert.deepEqual(parseBackfillArgs(["--apply"]), { mode: "apply" })
})

test("assertSafeGlobalCapabilitiesBackfillTarget refuses source databases", () => {
	assert.throws(
		() =>
			assertSafeGlobalCapabilitiesBackfillTarget({
				mode: "dry-run",
				connectionString: "postgres://source-qlegal",
				sourceQlegalConnectionString: "postgres://source-qlegal",
			}),
		/Refusing to run/
	)
})

test("assertSafeGlobalCapabilitiesBackfillTarget requires merged target for apply", () => {
	assert.throws(
		() =>
			assertSafeGlobalCapabilitiesBackfillTarget({
				mode: "apply",
				connectionString: "postgres://mt",
				mergedConnectionString: "postgres://other",
			}),
		/DATABASE_URL must equal QLEGAL_MERGED_DATABASE_URL/
	)
	assert.equal(
		assertSafeGlobalCapabilitiesBackfillTarget({
			mode: "apply",
			connectionString: "postgres://merged",
			mergedConnectionString: "postgres://merged",
		}),
		"postgres://merged"
	)
})

test("formatGlobalCapabilitiesBackfillCounts reports review counts", () => {
	const report = formatGlobalCapabilitiesBackfillCounts(
		{
			siblingUsersToAttach: 7,
			identityProfilesToProject: 1,
			enpProfilesToProject: 2,
			enpCredentialProfilesToSync: 3,
			esnappedAccountsToProject: 4,
			walletRowsToMerge: 5,
			walletGlobalProfilesToMerge: 6,
			conflictingProviderIdentities: 7,
			conflictingSamePlatformUsers: 8,
		},
		"dry-run"
	)
	assert.match(report, /sibling_users_to_attach=7/)
	assert.match(report, /identity_profiles_to_project=1/)
	assert.match(report, /enp_credential_profiles_to_sync=3/)
	assert.match(report, /esnapped_accounts_to_project=4/)
	assert.match(report, /wallet_global_profiles_to_merge=6/)
	assert.match(report, /conflicting_same_platform_users=8/)
})

test("identity backfill prefers real KYC records before bypass-only projections", () => {
	const source = readFileSync(join(import.meta.dirname, "backfill-global-capabilities.ts"), "utf8")
	assert.match(source, /case when coalesce\(kyc_bypass, false\) then 1 else 0 end/)
	assert.match(source, /identity_verified_at desc nulls last/)
	assert.match(source, /liveness_bypass = .*excluded\.liveness_bypass/)
})

test("old-account repair links siblings to certified global profiles without preferring admin certificates", () => {
	const source = readFileSync(join(import.meta.dirname, "backfill-global-capabilities.ts"), "utf8")
	assert.match(source, /sibling_users_to_attach/)
	assert.match(source, /ep\.certificate_status = 'certified'/)
	assert.match(source, /ep\.certificate_id not ilike 'ADMIN-ENP-%'/)
	assert.match(source, /partition by provider_id, account_id/)
	assert.match(source, /update global_profile_accounts gpa/)
	assert.match(source, /having count\(\*\) = 1/)
})

test("old-account repair projects shared notarial and e-Snapped credentials to sibling ENPs", () => {
	const source = readFileSync(join(import.meta.dirname, "backfill-global-capabilities.ts"), "utf8")
	assert.match(source, /enp_credential_profiles_to_sync/)
	assert.match(source, /certificate_file_object_id/)
	assert.match(source, /open_availability_json/)
	assert.match(source, /weekly_availability_json/)
	assert.match(source, /insert into esnapped_accounts/)
	assert.match(source, /password_encrypted/)
	assert.match(source, /hmac_secret_encrypted/)
	assert.doesNotMatch(source, /client_join_token = targets/)
	assert.doesNotMatch(source, /billeroo_company_code = targets/)
})

test("wallet backfill retains only one local bonus while merging paid spendable Qredits", () => {
	const source = readFileSync(join(import.meta.dirname, "backfill-global-capabilities.ts"), "utf8")
	assert.match(source, /greatest\(w\.available_tokens - w\.bonus_tokens, 0\) as paid_available_tokens/)
	assert.match(source, /partition by u\.global_profile_id/)
	assert.match(source, /retained_bonus_tokens/)
	assert.match(source, /sum\(paid_available_tokens \+ retained_bonus_tokens\)::int/)
	assert.match(source, /'retainedBonusTokens', retained_bonus_tokens/)
})
