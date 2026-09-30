import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { getTableColumns } from "drizzle-orm"

import {
	clientProfiles,
	enpProfiles,
	platformModuleFlags,
	platforms,
	platformTokenLedger,
	platformTokenSupplyRequests,
	platformTokenWallets,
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

	for (const [label, table] of [
		["users", users],
		["sessions", sessions],
		["sub_orgs", subOrgs],
		["client_profiles", clientProfiles],
		["enp_profiles", enpProfiles],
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
