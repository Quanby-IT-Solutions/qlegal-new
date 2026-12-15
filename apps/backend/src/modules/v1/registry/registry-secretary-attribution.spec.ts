import "reflect-metadata"

import { call } from "@orpc/server"

import { getAuditActingEnp } from "@/shared/audit/audit-acting-enp"
import { AUDIT_EVENT_KEY, type AuditEventConfig } from "@/shared/decorators/audit-event.decorator"

import { ENP_ONLY_MESSAGE } from "./lib/resolve-registry-enp-user-id"
import { RegistryController } from "./registry.controller"

jest.mock("./registry.service", () => ({
	RegistryService: class RegistryService {},
	buildLastSixMonthsActCounts: jest.fn(),
}))
jest.mock("../enb-access/enb-access-payment.service", () => ({
	EnbAccessPaymentService: class EnbAccessPaymentService {},
}))
jest.mock("../appointments/appointments.service", () => ({
	AppointmentsService: class AppointmentsService {},
}))
jest.mock("../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanViewForEnp: jest.fn(),
}))

const { secretaryCanViewForEnp } = jest.requireMock(
	"../secretary/lib/secretary-can-act-for-enp"
) as { secretaryCanViewForEnp: jest.Mock }

const IMAGE = `data:image/png;base64,${"A".repeat(64)}`

function makeController() {
	const service = {
		userHasEnpProfile: jest.fn().mockResolvedValue(false),
		saveLedgerSignature: jest.fn().mockResolvedValue({
			imageData: IMAGE,
			updatedAt: "2026-12-15T00:00:00.000Z",
			profileImageData: null,
			resolvedImageData: IMAGE,
			resolvedSource: "ledger",
		}),
		getLedgerSignature: jest.fn().mockResolvedValue({
			imageData: IMAGE,
			updatedAt: "2026-12-15T00:00:00.000Z",
			profileImageData: null,
			resolvedImageData: IMAGE,
			resolvedSource: "ledger",
		}),
	}
	const controller = new RegistryController(
		service as never,
		{} as never,
		{ check: jest.fn() } as never,
		{} as never
	)
	return { controller, service }
}

function ctx(role: "enp" | "secretary", userId: string) {
	const request = {} as never
	return { request, context: { request, qlegal: { role, userId } } }
}

const session = (id: string) => ({ user: { id } }) as never

describe("registry ledger signature: ENP only", () => {
	beforeEach(() => jest.clearAllMocks())

	it.each([
		["enterprise-kind or ENP-kind secretary covering the ENP", "sec-1"],
		["secretary naming no ENP", "sec-2"],
	])("returns 403 for a %s, with a clear message and no write", async (_label, secId) => {
		secretaryCanViewForEnp.mockResolvedValue(true)
		const { controller, service } = makeController()
		const { request, context } = ctx("secretary", secId)
		const procedure = await controller.saveLedgerSignature(request as never, session(secId))
		await expect(
			call(procedure as never, { imageData: IMAGE, actingEnpUserId: "enp-1" } as never, {
				context,
			})
		).rejects.toMatchObject({ code: "FORBIDDEN", message: ENP_ONLY_MESSAGE })
		expect(service.saveLedgerSignature).not.toHaveBeenCalled()
		expect(secretaryCanViewForEnp).not.toHaveBeenCalled()
	})

	it("saves for the ENP on their own register and records the ENP for the audit row", async () => {
		const { controller, service } = makeController()
		const { request, context } = ctx("enp", "enp-1")
		const procedure = await controller.saveLedgerSignature(request as never, session("enp-1"))
		const out = await call(procedure as never, { imageData: IMAGE } as never, { context })
		expect(service.saveLedgerSignature).toHaveBeenCalledWith("enp-1", IMAGE)
		expect((out as { imageData: string }).imageData).toBe(IMAGE)
		expect(getAuditActingEnp(request)).toBe("enp-1")
	})

	it("lets the ENP clear their own signature", async () => {
		const { controller, service } = makeController()
		service.saveLedgerSignature.mockResolvedValueOnce({
			imageData: null,
			updatedAt: null,
			profileImageData: null,
			resolvedImageData: null,
			resolvedSource: null,
		})
		const { request, context } = ctx("enp", "enp-1")
		const procedure = await controller.saveLedgerSignature(request as never, session("enp-1"))
		await call(procedure as never, { imageData: null } as never, { context })
		expect(service.saveLedgerSignature).toHaveBeenCalledWith("enp-1", null)
	})

	describe("as on a live server (oRPC context has no request and no qlegal)", () => {
		const liveCtx = () => ({ request: undefined, response: undefined, qlegal: null })
		const reqWithRole = (role: "enp" | "secretary", userId: string) =>
			({ qlegalSessionContext: { role, userId } }) as never

		it("still returns the clear ENP-only 403 for a secretary", async () => {
			const { controller, service } = makeController()
			const req = reqWithRole("secretary", "sec-1")
			const procedure = await controller.saveLedgerSignature(req, session("sec-1"))
			await expect(
				call(procedure as never, { imageData: IMAGE, actingEnpUserId: "enp-1" } as never, {
					context: liveCtx(),
				})
			).rejects.toMatchObject({ code: "FORBIDDEN", message: ENP_ONLY_MESSAGE })
			expect(service.saveLedgerSignature).not.toHaveBeenCalled()
		})

		it("records the ENP on the audit row for the ENP's own save", async () => {
			const { controller, service } = makeController()
			service.userHasEnpProfile.mockResolvedValue(true)
			const req = reqWithRole("enp", "enp-1")
			const procedure = await controller.saveLedgerSignature(req, session("enp-1"))
			await call(procedure as never, { imageData: IMAGE } as never, { context: liveCtx() })
			expect(service.saveLedgerSignature).toHaveBeenCalledWith("enp-1", IMAGE)
			expect(getAuditActingEnp(req)).toBe("enp-1")
		})
	})

	it("keeps viewing working for a covered secretary", async () => {
		secretaryCanViewForEnp.mockResolvedValue(true)
		const { controller, service } = makeController()
		const { request, context } = ctx("secretary", "sec-1")
		const procedure = await controller.getLedgerSignature(session("sec-1"))
		await call(procedure as never, { actingEnpUserId: "enp-1" } as never, { context })
		expect(service.getLedgerSignature).toHaveBeenCalledWith("enp-1")
		expect(getAuditActingEnp(request)).toBe("enp-1")
	})
})

describe("registry routes carry the audit decorator", () => {
	const meta = (name: keyof RegistryController): AuditEventConfig | undefined =>
		Reflect.getMetadata(AUDIT_EVENT_KEY, RegistryController.prototype[name] as object)

	it("audits every ledger signature change (save and clear share the route)", () => {
		expect(meta("saveLedgerSignature")).toMatchObject({
			eventType: "registry.ledger_signature_changed",
			targetTable: "enp_profiles",
			targetIdSource: "audit.actingEnpUserId",
		})
	})

	it("audits refreshing a notarized document", () => {
		expect(meta("refreshNotarizedDocument")).toMatchObject({
			eventType: "registry.notarized_document_refreshed",
			targetTable: "registry_acts",
		})
	})

	it("gives SC bulk sync and the monthly book a target (ENP, and the book month)", () => {
		expect(meta("bulkScSync")?.targetIdParts).toEqual([
			{ label: "enp", source: "audit.actingEnpUserId" },
		])
		for (const name of ["emailMonthlyNotarialBook", "submitMonthlyNotarialBook"] as const) {
			expect(meta(name)?.targetIdParts).toEqual([
				{ label: "enp", source: "audit.actingEnpUserId" },
				{ label: "book", source: "body.bookYearKey" },
			])
		}
	})
})
