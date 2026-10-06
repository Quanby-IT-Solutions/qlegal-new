import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	formatGlobalCapabilitiesAuditReport,
	globalCapabilitiesAuditChecks,
	summarizeGlobalCapabilitiesAuditFindings,
} from "./global-capabilities-audit.js"
import {
	globalProfileEnpStatuses,
	globalProfileIdentityStatuses,
	globalProfileQreditLedger,
	globalProfileQreditWallets,
	schema,
} from "./schema.js"

describe("global capabilities audit", () => {
	it("exports the global profile capability tables", () => {
		assert.equal(globalProfileIdentityStatuses.globalProfileId.name, "global_profile_id")
		assert.equal(globalProfileEnpStatuses.globalProfileId.name, "global_profile_id")
		assert.equal(globalProfileQreditWallets.globalProfileId.name, "global_profile_id")
		assert.equal(globalProfileQreditLedger.globalProfileId.name, "global_profile_id")
		assert.equal(Object.hasOwn(schema, "globalProfileIdentityStatuses"), true)
		assert.equal(Object.hasOwn(schema, "globalProfileEnpStatuses"), true)
		assert.equal(Object.hasOwn(schema, "globalProfileQreditWallets"), true)
		assert.equal(Object.hasOwn(schema, "globalProfileQreditLedger"), true)
	})

	it("covers the global capability consistency checks required by the plan", () => {
		const checkIds = new Set(globalCapabilitiesAuditChecks.map(check => check.id))

		for (const id of [
			"active_users_missing_global_profile_row",
			"provider_accounts_split_across_global_profiles",
			"global_profiles_with_duplicate_qredit_wallets",
			"verified_platform_identity_missing_global_projection",
			"active_platform_enp_missing_global_projection",
		]) {
			assert.equal(checkIds.has(id), true, `missing audit check ${id}`)
		}
	})

	it("marks non-zero error findings as failures", () => {
		const summary = summarizeGlobalCapabilitiesAuditFindings([
			{
				id: "verified_platform_identity_missing_global_projection",
				label: "verified platform identities without global projection",
				severity: "error",
				count: 2,
			},
			{
				id: "active_platform_enp_missing_global_projection",
				label: "active platform ENP rows without global projection",
				severity: "warning",
				count: 1,
			},
		])

		assert.equal(summary.hasFailures, true)
		assert.equal(summary.failureCount, 2)
		assert.equal(summary.warningCount, 1)
	})

	it("formats a passing report with zero findings", () => {
		const report = formatGlobalCapabilitiesAuditReport([
			{
				id: "provider_accounts_split_across_global_profiles",
				label: "provider accounts linked to multiple global profiles",
				severity: "error",
				count: 0,
			},
		])

		assert.match(report, /Global capabilities audit passed/)
		assert.match(report, /provider_accounts_split_across_global_profiles/)
	})
})
