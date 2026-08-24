import {
	canonicalizeCreatedDoconchainOrg,
	credentialMatchesOrgKeys,
	credentialNeedsIdentityRepair,
	doconchainOrgLookupKeys,
	findCredentialForLiveOrg,
	findLiveOrgForCreated,
} from "@/modules/v1/admin/lib/doconchain-sub-org-identity"

describe("doconchain-sub-org-identity", () => {
	it("collects distinct uuid and id keys", () => {
		expect(doconchainOrgLookupKeys({ uuid: "abc", id: "26" })).toEqual(["abc", "26"])
		expect(doconchainOrgLookupKeys({ uuid: "26", id: "26" })).toEqual(["26"])
	})

	it("matches credentials by either stored uuid or numeric org id", () => {
		expect(
			credentialMatchesOrgKeys(
				{ subOrganizationUuid: "old-uuid", doconchainOrganizationId: "26", name: "Salmon" },
				["f1db-uuid", "26"]
			)
		).toBe(true)
	})

	it("finds credentials by numeric id when list uuid changed", () => {
		const match = findCredentialForLiveOrg(
			{ id: "26", uuid: "f1db-uuid", name: "Salmon" },
			[
				{
					subOrganizationUuid: "26",
					doconchainOrganizationId: "26",
					name: "Salmon",
				},
			],
			new Set()
		)
		expect(match?.subOrganizationUuid).toBe("26")
	})

	it("falls back to unique name match", () => {
		const match = findCredentialForLiveOrg(
			{ id: "99", uuid: "new-uuid", name: "Salmon" },
			[
				{
					subOrganizationUuid: "stale-key",
					doconchainOrganizationId: "1",
					name: "Salmon",
				},
			],
			new Set()
		)
		expect(match?.subOrganizationUuid).toBe("stale-key")
	})

	it("does not use ambiguous name matches", () => {
		const match = findCredentialForLiveOrg(
			{ id: "99", uuid: "new-uuid", name: "Salmon" },
			[
				{ subOrganizationUuid: "a", doconchainOrganizationId: "1", name: "Salmon" },
				{ subOrganizationUuid: "b", doconchainOrganizationId: "2", name: "Salmon" },
			],
			new Set()
		)
		expect(match).toBeNull()
	})

	it("detects identity repair when live uuid drifts", () => {
		expect(
			credentialNeedsIdentityRepair(
				{ subOrganizationUuid: "26", doconchainOrganizationId: "26", name: "Salmon" },
				{ id: "26", uuid: "f1db-uuid", name: "Salmon" }
			)
		).toBe(true)
	})

	it("canonicalizes create response using live list uuid", () => {
		const created = {
			id: "26",
			uuid: "26",
			name: "Salmon",
			clientSecret: "secret",
		}
		const live = { id: "26", uuid: "f1db-uuid", name: "Salmon" }
		expect(canonicalizeCreatedDoconchainOrg(created, live)).toMatchObject({
			id: "26",
			uuid: "f1db-uuid",
			name: "Salmon",
			clientSecret: "secret",
		})
	})

	it("finds live org by name when create omitted uuid", () => {
		expect(
			findLiveOrgForCreated({ id: "26", uuid: "", name: "Salmon" }, [
				{ id: "26", uuid: "f1db-uuid", name: "Salmon" },
			])?.uuid
		).toBe("f1db-uuid")
	})
})
