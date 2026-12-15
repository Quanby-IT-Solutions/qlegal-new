import "reflect-metadata"

import { getAuditActingEnp } from "@/shared/audit/audit-acting-enp"

import { ENP_ONLY_MESSAGE, SECRETARY_READ_ONLY_MESSAGE } from "./lib/resolve-registry-enp-user-id"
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

/** Every registry route that changes the notarial book. Secretaries are read-only on all of them. */
const WRITE_ROUTES = [
	"create",
	"finalizeSessionDraft",
	"bulkScSync",
	"refreshNotarizedDocument",
	"upgradeStorage",
	"recordIncompleteAct",
	"voidAct",
	"createEnbAccessRequest",
	"decideEnbAccessRequest",
	"sendCtcQuote",
	"upsertProtestProceedings",
	"emailMonthlyNotarialBook",
	"submitMonthlyNotarialBook",
] as const

/** Read routes a covered secretary keeps (and the service method each one reads through). */
const READ_ROUTES: Array<[string, string | null]> = [
	["list", "findAllForEnp"],
	["stats", "getStatsForEnp"],
	["get", "findOneForEnp"],
	["getLedgerSignature", "getLedgerSignature"],
	["exportContext", null],
	["listEnbAccessRequests", "listEnbAccessRequests"],
	["getProtestProceedings", "getProtestProceedings"],
]

/** Controller methods that only take the session (no @Req()). */
const SESSION_ONLY = new Set(["getLedgerSignature", "exportContext"])

function makeController() {
	const calls: string[] = []
	const service = new Proxy({} as Record<string, jest.Mock>, {
		get(target, prop: string) {
			if (!target[prop]) {
				target[prop] = jest.fn(async () => {
					if (prop !== "userHasEnpProfile") calls.push(prop)
					if (prop === "userHasEnpProfile") return false
					if (prop === "findAllForEnp") return []
					return {}
				})
			}
			return target[prop]
		},
	})
	const controller = new RegistryController(
		service as never,
		{ repairCompletedIenQuicksignAppointmentsForEnp: jest.fn(async () => undefined) } as never,
		{ check: jest.fn(async () => undefined) } as never,
		{ syncPendingOnlinePaymentsForEnp: jest.fn(async () => undefined) } as never
	)
	return { controller, service, calls }
}

const session = (id: string) => ({ user: { id } }) as never

const INPUT = {
	actingEnpUserId: "enp-1",
	id: "act-1",
	actIds: ["act-1"],
	bookYearKey: "2026-11",
	reason: "test",
	imageData: null,
}

/** Builds the route's oRPC procedure and runs its handler directly (skips input schema parsing). */
async function runRoute(
	controller: RegistryController,
	route: string,
	req: unknown,
	context: unknown,
	userId: string
) {
	const method = (controller as unknown as Record<string, (...args: unknown[]) => unknown>)[route]
	const procedure = (await (SESSION_ONLY.has(route)
		? method.call(controller, session(userId))
		: method.call(controller, req, session(userId)))) as {
		"~orpc": { handler: (opts: unknown) => Promise<unknown> }
	}
	return procedure["~orpc"].handler({ input: INPUT, context, path: [route], errors: {} })
}

describe("registry: secretaries have read-only access to a covered ENP's notarial book", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		secretaryCanViewForEnp.mockResolvedValue(true)
	})

	describe.each([
		[
			"session role on the oRPC context",
			() => {
				const req = {
					headers: {},
					query: {},
					qlegalSessionContext: { role: "secretary", userId: "sec-1" },
				}
				return { req, context: { request: req, qlegal: { role: "secretary", userId: "sec-1" } } }
			},
		],
		[
			"live server (role only on the real request)",
			() => {
				const req = {
					headers: {},
					query: {},
					qlegalSessionContext: { role: "secretary", userId: "sec-1" },
				}
				return { req, context: { request: undefined, qlegal: null } }
			},
		],
	])("%s", (_label, makeCtx) => {
		it.each(WRITE_ROUTES)("%s returns 403 and never writes", async route => {
			const { controller, calls } = makeController()
			const { req, context } = makeCtx()
			await expect(runRoute(controller, route, req, context, "sec-1")).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: SECRETARY_READ_ONLY_MESSAGE,
			})
			expect(calls).toEqual([])
			expect(secretaryCanViewForEnp).not.toHaveBeenCalled()
		})

		it("the register signature stays ENP-only (its own 403 message)", async () => {
			const { controller, calls } = makeController()
			const { req, context } = makeCtx()
			await expect(
				runRoute(controller, "saveLedgerSignature", req, context, "sec-1")
			).rejects.toMatchObject({ code: "FORBIDDEN", message: ENP_ONLY_MESSAGE })
			expect(calls).toEqual([])
		})
	})

	it.each(READ_ROUTES)("%s still works for a covered secretary", async (route, serviceMethod) => {
		const { controller, service } = makeController()
		const req = {
			headers: {},
			query: {},
			qlegalSessionContext: { role: "secretary", userId: "sec-1" },
		}
		const context = { request: req, qlegal: { role: "secretary", userId: "sec-1" } }
		await expect(runRoute(controller, route, req, context, "sec-1")).resolves.toBeDefined()
		expect(secretaryCanViewForEnp).toHaveBeenCalledWith("sec-1", "enp-1")
		if (serviceMethod) {
			expect(service[serviceMethod].mock.calls[0]?.[0]).toBe("enp-1")
		}
		expect(getAuditActingEnp(req as never)).toBe("enp-1")
	})

	it("a secretary who does not cover the ENP still gets 403 on reads", async () => {
		secretaryCanViewForEnp.mockResolvedValue(false)
		const { controller } = makeController()
		const req = {
			headers: {},
			query: {},
			qlegalSessionContext: { role: "secretary", userId: "sec-1" },
		}
		const context = { request: req, qlegal: { role: "secretary", userId: "sec-1" } }
		await expect(runRoute(controller, "list", req, context, "sec-1")).rejects.toMatchObject({
			code: "FORBIDDEN",
			message: "You do not cover this ENP",
		})
	})

	it.each(WRITE_ROUTES)("%s still runs for the ENP on their own book", async route => {
		const { controller, calls } = makeController()
		const req = { headers: {}, query: {}, qlegalSessionContext: { role: "enp", userId: "enp-1" } }
		const context = { request: req, qlegal: { role: "enp", userId: "enp-1" } }
		await runRoute(controller, route, req, context, "enp-1")
		expect(calls.length).toBeGreaterThan(0)
	})
})
