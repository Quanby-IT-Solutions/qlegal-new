import { decideAttachEnpToFirm } from "./attach-enp-to-firm"

describe("decideAttachEnpToFirm", () => {
	it("does nothing when the user has no ENP profile yet", () => {
		expect(
			decideAttachEnpToFirm({
				enp: null,
				currentSub: null,
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "noop" })
	})

	it("treats an ENP already on the firm as a member", () => {
		expect(
			decideAttachEnpToFirm({
				enp: { subOrgId: "firm-1" },
				currentSub: {
					id: "firm-1",
					kind: "firm",
					ownerId: "admin-1",
					deletedAt: null,
				},
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "already-member" })
	})

	it("moves a certified independent ENP onto the firm and retires their personal org", () => {
		expect(
			decideAttachEnpToFirm({
				enp: { subOrgId: "personal-1" },
				currentSub: {
					id: "personal-1",
					kind: "personal",
					ownerId: "u1",
					deletedAt: null,
				},
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "move", softDeletePersonalId: "personal-1" })
	})

	it("moves an ENP from another firm without deleting that firm", () => {
		expect(
			decideAttachEnpToFirm({
				enp: { subOrgId: "other-firm" },
				currentSub: {
					id: "other-firm",
					kind: "firm",
					ownerId: "other-admin",
					deletedAt: null,
				},
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "move", softDeletePersonalId: null })
	})
})
