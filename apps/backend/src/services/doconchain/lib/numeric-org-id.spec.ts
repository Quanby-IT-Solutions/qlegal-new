import {
	isNumericDoconchainId,
	matchLiveSubOrganization,
	pickNumericDoconchainId,
	pickDoconchainMemberId,
	preferNumericDoconchainIds,
	resolveNumericOrganizationId,
	firstMemberRowArray,
	collectMemberListCandidates,
	collectMemberRows,
	paginatorLastPage,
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

	it("picks organization member id and ignores generate-token user ids", () => {
		expect(pickDoconchainMemberId({ memberId: "36", id: "99", userId: "99" })).toBe("36")
		expect(pickDoconchainMemberId({ id: "36", userId: "99" })).toBe("36")
		expect(pickDoconchainMemberId({ userId: "99" })).toBeNull()
		expect(pickDoconchainMemberId({ id: "a1b2c3d4-e5f6-7890-abcd-ef1234567890" })).toBe(
			"a1b2c3d4-e5f6-7890-abcd-ef1234567890"
		)
	})

	it("prefers a populated members array over an empty data wrapper", () => {
		expect(firstMemberRowArray([[], [{ id: 36, email: "a@b.c" }]])).toEqual([
			{ id: 36, email: "a@b.c" },
		])
		expect(firstMemberRowArray([[]])).toEqual([])
	})

	it("keeps joined and pending member buckets instead of stopping at empty data", () => {
		const pending = { id: 36, email: "a@b.c" }
		const json = { data: [], joined: [], pending: [pending] }
		expect(collectMemberRows(collectMemberListCandidates(json))).toEqual([pending])
	})

	it("reads Laravel paginator last_page from nested data", () => {
		expect(paginatorLastPage({ data: { current_page: 1, last_page: 8, data: [] } })).toBe(8)
		expect(paginatorLastPage({ data: { total: 40, per_page: 15, data: [] } })).toBe(3)
		expect(paginatorLastPage({ members: [] })).toBe(1)
	})

	it("reads nested paginator member rows", () => {
		const row = { id: 36, email: "a@b.c" }
		expect(
			collectMemberRows(
				collectMemberListCandidates({ data: { current_page: 1, last_page: 2, data: [row] } })
			)
		).toEqual([row])
	})
})
