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
				enp: { subOrgId: "personal-1", firmSubOrgId: "firm-1" },
				currentSub: {
					id: "personal-1",
					kind: "personal",
					ownerId: "u1",
					deletedAt: null,
				},
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "already-member" })
	})

	it("attaches a certified independent ENP without retiring their personal org", () => {
		expect(
			decideAttachEnpToFirm({
				enp: { subOrgId: "personal-1", firmSubOrgId: null },
				currentSub: {
					id: "personal-1",
					kind: "personal",
					ownerId: "u1",
					deletedAt: null,
				},
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "attach" })
	})

	it("attaches an ENP from another firm membership", () => {
		expect(
			decideAttachEnpToFirm({
				enp: { subOrgId: "personal-1", firmSubOrgId: "other-firm" },
				currentSub: {
					id: "personal-1",
					kind: "personal",
					ownerId: "u1",
					deletedAt: null,
				},
				userId: "u1",
				firmSubOrgId: "firm-1",
			})
		).toEqual({ action: "attach" })
	})
})
