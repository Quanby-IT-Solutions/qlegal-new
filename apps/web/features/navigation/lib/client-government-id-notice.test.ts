import { describe, expect, it } from "vitest"

import { enpIsRelatedToClientGovernmentId } from "./client-government-id-notice"

describe("enpIsRelatedToClientGovernmentId", () => {
	it("includes the assigned ENP and an ENP with an active offer", () => {
		expect(enpIsRelatedToClientGovernmentId({ viewerUserId: "enp-1", enpId: "enp-1" })).toBe(true)
		expect(
			enpIsRelatedToClientGovernmentId({
				viewerUserId: "enp-2",
				enpId: null,
				offers: [{ enpId: "enp-2", status: "active" }],
			})
		).toBe(true)
	})

	it("excludes an unrelated open-pool ENP", () => {
		expect(
			enpIsRelatedToClientGovernmentId({
				viewerUserId: "enp-other",
				enpId: null,
				offers: [{ enpId: "enp-2", status: "active" }],
			})
		).toBe(false)
	})
})
