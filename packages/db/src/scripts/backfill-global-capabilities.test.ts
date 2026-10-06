import assert from "node:assert/strict"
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
			identityProfilesToProject: 1,
			enpProfilesToProject: 2,
			walletRowsToMerge: 3,
			walletGlobalProfilesToMerge: 4,
			conflictingProviderIdentities: 5,
			conflictingSamePlatformUsers: 6,
		},
		"dry-run"
	)
	assert.match(report, /identity_profiles_to_project=1/)
	assert.match(report, /wallet_global_profiles_to_merge=4/)
	assert.match(report, /conflicting_same_platform_users=6/)
})
