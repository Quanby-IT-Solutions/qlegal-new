import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	planAdoptFirmEnpBillingRenames,
	renamedCompanyName,
	type AdoptBillingAccountInput,
} from "./adopt-firm-enp-billing.ts"

function account(
	overrides: Partial<AdoptBillingAccountInput> & Pick<AdoptBillingAccountInput, "id" | "enpUserId">
): AdoptBillingAccountInput {
	return {
		companyName: "Acme Holdings",
		enpDisplayName: "Atty. Cruz",
		status: "active",
		updatedAt: new Date("2026-01-02T00:00:00.000Z"),
		createdAt: new Date("2026-01-01T00:00:00.000Z"),
		firmId: "firm-1",
		...overrides,
	}
}

describe("renamedCompanyName", () => {
	it("appends the ENP display name", () => {
		assert.equal(
			renamedCompanyName({
				companyName: "Acme Holdings",
				enpDisplayName: "Atty. Cruz",
				enpUserId: "enp-1",
				accountId: "acct-aaaa-bbbb",
				takenKeys: new Set(),
			}),
			"Acme Holdings (Atty. Cruz)"
		)
	})

	it("falls back to a short enp id when the display name is blank", () => {
		assert.equal(
			renamedCompanyName({
				companyName: "Acme",
				enpDisplayName: "  ",
				enpUserId: "enpuser12",
				accountId: "acct-aaaa-bbbb",
				takenKeys: new Set(),
			}),
			"Acme (enpuser1)"
		)
	})

	it("appends an account-id suffix when the ENP-qualified name is taken", () => {
		assert.equal(
			renamedCompanyName({
				companyName: "Acme",
				enpDisplayName: "Atty. Cruz",
				enpUserId: "enp-1",
				accountId: "abcdef12-xxxx",
				takenKeys: new Set(["acme (atty. cruz)"]),
			}),
			"Acme (Atty. Cruz) - abcdef12"
		)
	})
})

describe("planAdoptFirmEnpBillingRenames", () => {
	it("keeps unique company names", () => {
		const plan = planAdoptFirmEnpBillingRenames([
			account({ id: "a1", enpUserId: "enp-1", companyName: "Acme" }),
			account({ id: "a2", enpUserId: "enp-2", companyName: "Beta" }),
		])
		assert.deepEqual(plan.keepNameAccountIds, ["a1", "a2"])
		assert.deepEqual(plan.renames, [])
	})

	it("keeps the preferred canonical and renames the rest", () => {
		const plan = planAdoptFirmEnpBillingRenames([
			account({
				id: "old",
				enpUserId: "enp-1",
				enpDisplayName: "Atty. Cruz",
				status: "suspended",
				updatedAt: new Date("2026-01-01T00:00:00.000Z"),
			}),
			account({
				id: "new",
				enpUserId: "enp-2",
				enpDisplayName: "Atty. Santos",
				status: "active",
				updatedAt: new Date("2026-02-01T00:00:00.000Z"),
			}),
		])
		assert.deepEqual(plan.keepNameAccountIds, ["new"])
		assert.deepEqual(plan.renames, [
			{
				accountId: "old",
				fromName: "Acme Holdings",
				toName: "Acme Holdings (Atty. Cruz)",
			},
		])
	})

	it("renames all migrating accounts when a firm-shared name already exists", () => {
		const plan = planAdoptFirmEnpBillingRenames(
			[
				account({
					id: "a1",
					enpUserId: "enp-1",
					enpDisplayName: "Atty. Cruz",
					companyName: "Acme",
				}),
			],
			[{ firmId: "firm-1", companyName: "Acme" }]
		)
		assert.deepEqual(plan.keepNameAccountIds, [])
		assert.deepEqual(plan.renames, [
			{ accountId: "a1", fromName: "Acme", toName: "Acme (Atty. Cruz)" },
		])
	})

	it("scopes uniqueness per firm", () => {
		const plan = planAdoptFirmEnpBillingRenames([
			account({ id: "a1", enpUserId: "enp-1", firmId: "firm-1", companyName: "Acme" }),
			account({ id: "a2", enpUserId: "enp-2", firmId: "firm-2", companyName: "Acme" }),
		])
		assert.deepEqual(plan.keepNameAccountIds, ["a1", "a2"])
		assert.deepEqual(plan.renames, [])
	})

	it("covers every migrating account exactly once as keep or rename", () => {
		const accounts = [
			account({ id: "a1", enpUserId: "enp-1", enpDisplayName: "A", companyName: "Acme" }),
			account({ id: "a2", enpUserId: "enp-2", enpDisplayName: "B", companyName: "Acme" }),
			account({ id: "a3", enpUserId: "enp-3", enpDisplayName: "C", companyName: "Beta" }),
		]
		const plan = planAdoptFirmEnpBillingRenames(accounts)
		const covered = new Set([...plan.keepNameAccountIds, ...plan.renames.map(r => r.accountId)])
		assert.equal(covered.size, accounts.length)
		for (const account of accounts) assert.ok(covered.has(account.id))
	})
})
