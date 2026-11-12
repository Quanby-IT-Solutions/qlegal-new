import { secretaryCanActForEnp } from "@/modules/v1/secretary/lib/secretary-can-act-for-enp"

import type { QlegalSessionContext } from "@/common/session/qlegal-session.types"

import { resolveEnpBillingActor } from "./resolve-enp-billing-actor"

jest.mock("@orpc/server", () => ({
	ORPCError: class ORPCError extends Error {
		constructor(
			readonly code: string,
			options: { message?: string } = {}
		) {
			super(options.message)
			this.name = "ORPCError"
		}
	},
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(),
}))

const mockSecretaryCanActForEnp = secretaryCanActForEnp as jest.MockedFunction<
	typeof secretaryCanActForEnp
>

function ctx(
	partial: Partial<QlegalSessionContext> & { userId: string; role: QlegalSessionContext["role"] }
): QlegalSessionContext {
	return {
		sessionId: "sess-1",
		subOrgIds: [],
		complianceAuditAccess: false,
		activeContext: "personal",
		activeSubOrgId: null,
		availableContexts: { personal: true, firm: null },
		...partial,
	}
}

describe("resolveEnpBillingActor", () => {
	beforeEach(() => {
		jest.clearAllMocks()
	})

	it("lets an ENP default to themselves", async () => {
		await expect(resolveEnpBillingActor(ctx({ userId: "enp-1", role: "enp" }))).resolves.toBe(
			"enp-1"
		)
		expect(mockSecretaryCanActForEnp).not.toHaveBeenCalled()
	})

	it("lets an ENP act for an explicit self id", async () => {
		await expect(
			resolveEnpBillingActor(ctx({ userId: "enp-1", role: "enp" }), "enp-1")
		).resolves.toBe("enp-1")
	})

	it("rejects a secretary with no enpUserId (never treats secretary as ENP)", async () => {
		await expect(
			resolveEnpBillingActor(ctx({ userId: "sec-1", role: "secretary" }))
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "Select the notary you are acting for to use billing arrangements.",
		})
		expect(mockSecretaryCanActForEnp).not.toHaveBeenCalled()
	})

	it("rejects a secretary who cannot act for the given ENP", async () => {
		mockSecretaryCanActForEnp.mockResolvedValue(false)
		await expect(
			resolveEnpBillingActor(ctx({ userId: "sec-1", role: "secretary" }), "enp-1")
		).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "You can't manage billing for this notary",
		})
		expect(mockSecretaryCanActForEnp).toHaveBeenCalledWith("sec-1", "enp-1")
	})

	it("resolves a secretary to the firm ENP they can act for", async () => {
		mockSecretaryCanActForEnp.mockResolvedValue(true)
		await expect(
			resolveEnpBillingActor(ctx({ userId: "sec-1", role: "secretary" }), "enp-firm-1")
		).resolves.toBe("enp-firm-1")
	})
})
