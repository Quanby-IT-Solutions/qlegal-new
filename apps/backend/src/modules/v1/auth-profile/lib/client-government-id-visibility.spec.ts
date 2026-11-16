import { viewerMaySeeClientGovernmentId } from "./client-government-id-visibility"

const base = {
	clientUserId: "client-1",
	enpUserId: null as string | null,
	activeOfferEnpIds: [] as string[],
}

describe("viewerMaySeeClientGovernmentId", () => {
	it("shows the fields to the client, the assigned ENP, an ENP with an active offer, and an admin", () => {
		expect(viewerMaySeeClientGovernmentId({ ...base, viewerUserId: "client-1" })).toBe(true)
		expect(
			viewerMaySeeClientGovernmentId({
				...base,
				viewerUserId: "enp-1",
				enpUserId: "enp-1",
			})
		).toBe(true)
		expect(
			viewerMaySeeClientGovernmentId({
				...base,
				viewerUserId: "enp-2",
				activeOfferEnpIds: ["enp-2"],
			})
		).toBe(true)
		expect(
			viewerMaySeeClientGovernmentId({
				...base,
				viewerUserId: "admin-1",
				viewerRole: "super_admin",
			})
		).toBe(true)
	})

	it("hides the fields from an unrelated open-pool ENP and from a guest", () => {
		expect(viewerMaySeeClientGovernmentId({ ...base, viewerUserId: "enp-other" })).toBe(false)
		expect(
			viewerMaySeeClientGovernmentId({
				...base,
				viewerUserId: "guest-1",
				enpUserId: "enp-1",
			})
		).toBe(false)
	})

	it("keeps the fields for internal shaping when there is no viewer", () => {
		expect(viewerMaySeeClientGovernmentId({ ...base, viewerUserId: undefined })).toBe(true)
	})
})
