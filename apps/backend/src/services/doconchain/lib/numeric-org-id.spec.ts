import {
	isNumericDoconchainId,
	matchLiveSubOrganization,
	pickNumericDoconchainId,
	preferNumericDoconchainIds,
	resolveNumericOrganizationId,
} from "./numeric-org-id"

describe("numeric DocOnChain organization ids", () => {
	it("accepts positive integer strings only", () => {
		expect(isNumericDoconchainId("26")).toBe(true)
		expect(isNumericDoconchainId(" 36 ")).toBe(true)
		expect(isNumericDoconchainId("0")).toBe(false)
		expect(isNumericDoconchainId("26.0")).toBe(false)
		expect(isNumericDoconchainId("a1b2c3d4-e5f6-7890-abcd-ef1234567890")).toBe(false)
		expect(isNumericDoconchainId("")).toBe(false)
		expect(isNumericDoconchainId(null)).toBe(false)
	})

	it("picks the first positive integer among mixed ids and uuids", () => {
		expect(
			pickNumericDoconchainId(
				"a1b2c3d4-e5f6-7890-abcd-ef1234567890",
				"26",
				36
			)
		).toBe("26")
		expect(pickNumericDoconchainId(26, "uuid-here")).toBe("26")
		expect(pickNumericDoconchainId("uuid-here", 0, -1)).toBeNull()
	})

	it("orders numeric member ids ahead of uuids", () => {
		expect(
			preferNumericDoconchainIds([
				"a1b2c3d4-e5f6-7890-abcd-ef1234567890",
				"36",
				"36",
				"user-uuid",
				"12",
			])
		).toEqual(["36", "12", "a1b2c3d4-e5f6-7890-abcd-ef1234567890", "user-uuid"])
	})

	it("matches a live sub-org by numeric id or uuid", () => {
		const orgs = [
			{ id: "26", uuid: "armando-uuid", name: "Armando" },
			{ id: "other-uuid", uuid: "other-uuid", name: "Other" },
		]
		expect(matchLiveSubOrganization(orgs, "armando-uuid")?.id).toBe("26")
		expect(matchLiveSubOrganization(orgs, "26")?.uuid).toBe("armando-uuid")
		expect(matchLiveSubOrganization(orgs, "missing")).toBeNull()
	})

	it("resolves move organization_id from live numeric id, not uuid", () => {
		expect(
			resolveNumericOrganizationId({
				liveId: "26",
				storedId: "armando-uuid",
				storedUuid: "armando-uuid",
			})
		).toBe("26")
		expect(
			resolveNumericOrganizationId({
				liveId: "armando-uuid",
				storedId: "armando-uuid",
				storedUuid: "armando-uuid",
			})
		).toBeNull()
	})
})
