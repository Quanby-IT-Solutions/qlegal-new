import { decideDetachEnpFromFirm } from "./detach-enp-from-firm"

describe("decideDetachEnpFromFirm", () => {
	it("does nothing when the user has no ENP profile", () => {
		expect(
			decideDetachEnpFromFirm({
				enp: null,
				firm: { id: "firm-1", ownerId: "admin-1" },
				personalSub: null,
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "noop" })
	})

	it("does nothing when the ENP belongs to a different firm", () => {
		expect(
			decideDetachEnpFromFirm({
				enp: { subOrgId: "other-firm" },
				firm: { id: "firm-1", ownerId: "admin-1" },
				personalSub: { id: "personal-1" },
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "noop" })
	})

	it("detaches the firm owner ENP onto a personal workspace (ownership stays on the firm)", () => {
		expect(
			decideDetachEnpFromFirm({
				enp: { subOrgId: "firm-1" },
				firm: { id: "firm-1", ownerId: "admin-1" },
				personalSub: null,
				userId: "admin-1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "detach", restorePersonalId: null })
	})

	it("restores a retired personal workspace when detaching a member ENP", () => {
		expect(
			decideDetachEnpFromFirm({
				enp: { subOrgId: "firm-1" },
				firm: { id: "firm-1", ownerId: "admin-1" },
				personalSub: { id: "personal-1" },
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "detach", restorePersonalId: "personal-1" })
	})

	it("creates a new personal workspace when none exists", () => {
		expect(
			decideDetachEnpFromFirm({
				enp: { subOrgId: "firm-1" },
				firm: { id: "firm-1", ownerId: "admin-1" },
				personalSub: null,
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "detach", restorePersonalId: null })
	})
})
