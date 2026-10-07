import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { getTableColumns } from "drizzle-orm"

import {
	clientProfiles,
	appointments,
	documentReviewRequests,
	enpProfiles,
	globalProfileAccounts,
	globalProfiles,
	platformModuleFlags,
	platforms,
	platformTokenLedger,
	platformTokenSupplyRequests,
	platformTokenWallets,
	quicksignProjects,
	sessions,
	subOrgs,
	users,
} from "./schema.ts"

describe("platform tenancy schema foundation", () => {
	it("defines the platforms lookup table", () => {
		const columns = getTableColumns(platforms)

		assert.equal(columns.id.name, "id")
		assert.equal(columns.slug.name, "slug")
		assert.equal(columns.name.name, "name")
		assert.equal(columns.brandName.name, "brand_name")
		assert.equal(columns.publicOrigin.name, "public_origin")
		assert.equal(columns.status.name, "status")
	})

	it("defines global identity profiles shared across platform users", () => {
		const profileColumns = getTableColumns(globalProfiles)
		const accountColumns = getTableColumns(globalProfileAccounts)
		const userColumns = getTableColumns(users)

		assert.equal(profileColumns.id.name, "id")
		assert.equal(profileColumns.normalizedEmail.name, "normalized_email")
		assert.equal(profileColumns.email.name, "email")
		assert.equal(accountColumns.globalProfileId.name, "global_profile_id")
		assert.equal(accountColumns.providerId.name, "provider_id")
		assert.equal(accountColumns.accountId.name, "account_id")
		assert.equal(userColumns.globalProfileId.name, "global_profile_id")
	})

	for (const [label, table] of [
		["users", users],
		["sessions", sessions],
		["sub_orgs", subOrgs],
		["client_profiles", clientProfiles],
		["enp_profiles", enpProfiles],
		["appointments", appointments],
		["document_review_requests", documentReviewRequests],
		["quicksign_projects", quicksignProjects],
		["platform_module_flags", platformModuleFlags],
		["platform_token_wallets", platformTokenWallets],
		["platform_token_supply_requests", platformTokenSupplyRequests],
		["platform_token_ledger", platformTokenLedger],
	] as const) {
		it(`adds nullable platform_id to ${label}`, () => {
			assert.equal(getTableColumns(table).platformId.name, "platform_id")
		})
	}
})
