import { appointments, enpProfiles } from "@repo/db/schema"

import { AppointmentsService } from "./appointments.service"
import { assertEnpCanNotarize, ENP_CANNOT_NOTARIZE_MESSAGE } from "./lib/assert-enp-can-notarize"

/**
 * A certified lawyer who is not an ENP (commission certificate 'none') keeps full consultation
 * access on the appointments page: they see their consultations in the list and can accept one.
 * Only the notarization path refuses them.
 *
 * The database is a stub that answers by table. The commission check
 * (`assertEnpCommissionAllowsNotarialActs`) and the notarization guard (`assertEnpCanNotarize`) are
 * the REAL functions reading the lawyer's row from it; only KYC and the government ID check, which
 * are not what this is about, are stubbed to pass.
 */

type Row = Record<string, unknown>

const LAWYER_ID = "lawyer-1"
const CLIENT_ID = "client-1"

/** A course-certified lawyer: certified, roll and NPN entered, but no approved commission certificate. */
const LAWYER_PROFILE: Row = {
	userId: LAWYER_ID,
	certificateStatus: "certified",
	commissionCertificateStatus: "none",
	rollNo: "ROLL-123",
	npnCommissionNo: "NPN-123",
	commissionValidUntil: new Date("2099-01-01T00:00:00.000Z"),
	scCommissionStatus: "active",
	// What `buildDirectoryKindSelect` evaluates to for this row (the stub can not run SQL).
	kind: "lawyer",
}

const consultation: Row = {
	id: "apt-consult",
	status: "pending",
	enpUserId: LAWYER_ID,
	clientUserId: CLIENT_ID,
	appointmentPurpose: "consultation",
	sessionMode: "remote",
	scheduledAt: new Date("2099-01-02T02:00:00.000Z"),
	durationMinutes: 30,
	kind: "booking",
}
const notarization: Row = { ...consultation, id: "apt-notary", appointmentPurpose: "notarization" }

const state: {
	selectByTable: Map<unknown, Row[]>
	updates: Array<{ table: unknown; values: Row }>
} = { selectByTable: new Map(), updates: [] }

function chain(result: () => unknown, onFrom?: (table: unknown) => void) {
	const node: Record<string, unknown> = {}
	for (const key of [
		"where",
		"limit",
		"offset",
		"set",
		"returning",
		"orderBy",
		"innerJoin",
		"leftJoin",
		"values",
		"groupBy",
		"onConflictDoNothing",
	]) {
		node[key] = jest.fn(() => node)
	}
	node.from = jest.fn((table: unknown) => {
		onFrom?.(table)
		return node
	})
	node.then = (resolve: (value: unknown) => unknown, reject: (error: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => {
	const db: Record<string, unknown> = {
		select: jest.fn(() => {
			let table: unknown
			return chain(
				() => state.selectByTable.get(table) ?? [],
				next => {
					table = next
				}
			)
		}),
		update: jest.fn((table: unknown) => {
			let values: Row = {}
			const node = chain(() => {
				state.updates.push({ table, values })
				return [{ ...(state.selectByTable.get(appointments)?.[0] ?? {}), ...values }]
			})
			node.set = jest.fn((next: Row) => {
				values = next
				return node
			})
			return node
		}),
		insert: jest.fn(() => chain(() => [])),
	}
	// A transaction runs against the same stub.
	db.transaction = jest.fn(async (callback: (tx: unknown) => unknown) => callback(db))
	return { db }
})

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn(async () => ({ ok: true })),
}))
jest.mock("../auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: jest.fn(async () => ({ ok: true })),
}))

function service() {
	const instance = new AppointmentsService(
		...(Array.from({ length: AppointmentsService.length }, () => ({})) as ConstructorParameters<
			typeof AppointmentsService
		>)
	)
	// The list's presentation layer is not under test; the scope and the gates are.
	const internals = instance as unknown as Record<string, unknown>
	internals.shapeMany = jest.fn(async (rows: Row[]) => rows)
	internals.syncPendingOnlineBookingQuotePaymentsForClient = jest.fn(async () => undefined)
	internals.countAppointmentsByStatus = jest.fn(async () => ({}))
	internals.buildDocumentTypeOverview = jest.fn(async () => undefined)
	internals.hasBookingAttachments = jest.fn(async () => false)
	return instance
}

const lawyerCtx = { userId: LAWYER_ID, role: "enp", activeContext: "personal" } as never

async function failure(promise: Promise<unknown>) {
	try {
		await promise
		return null
	} catch (error) {
		return error as { code?: string; message?: string }
	}
}

/** Exactly the refusals the commission and ENP gates can raise; nothing looser. */
const COMMISSION_REFUSAL = new RegExp(
	`^(?:${[
		"Upload your ENP Commission Certificate and wait for Superadmin approval before notarizing.",
		"Your notarial commission is not active.",
		"ENP profile is required.",
		ENP_CANNOT_NOTARIZE_MESSAGE,
	]
		.map(message => message.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
		.join("|")})$`
)

beforeEach(() => {
	state.selectByTable = new Map<unknown, Row[]>([[enpProfiles, [LAWYER_PROFILE]]])
	state.updates = []
})

describe("a certified non-ENP lawyer keeps consultation access", () => {
	it("lists their consultations on the appointments page", async () => {
		state.selectByTable.set(appointments, [consultation])
		const result = await service().list(lawyerCtx, { page: 1, limit: 10 })
		expect(result.items.map(item => item.id)).toEqual(["apt-consult"])
	})

	it("accepts (confirms) a pending consultation: no commission check is in the way", async () => {
		state.selectByTable.set(appointments, [consultation])
		const error = await failure(service().updateStatus(lawyerCtx, "apt-consult", "confirmed"))
		// Whatever happens after the write (notifications etc. are stubbed out), the gate let it
		// through and the status was written.
		expect(error?.message ?? "").not.toMatch(COMMISSION_REFUSAL)
		expect(error?.code).not.toBe("FORBIDDEN")
		expect(state.updates).toEqual(
			expect.arrayContaining([
				expect.objectContaining({
					table: appointments,
					values: expect.objectContaining({ status: "confirmed" }),
				}),
			])
		)
	})

	it("is refused on the notarization path only: confirming a notarization", async () => {
		state.selectByTable.set(appointments, [notarization])
		const error = await failure(service().updateStatus(lawyerCtx, "apt-notary", "confirmed"))
		expect(error).toMatchObject({
			code: "FORBIDDEN",
			message:
				"Upload your ENP Commission Certificate and wait for Superadmin approval before notarizing.",
		})
		expect(state.updates.filter(update => update.table === appointments)).toEqual([])
	})

	it("is refused as the notary of a new notarization booking (the create-path guard)", async () => {
		await expect(assertEnpCanNotarize(LAWYER_ID)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})
})
