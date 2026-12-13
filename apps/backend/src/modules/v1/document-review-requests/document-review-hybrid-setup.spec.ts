import {
	appointments,
	documentReviewRequestFiles,
	documentReviewRequests,
	paymentIntents,
	users,
} from "@repo/db/schema"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

type Row = Record<string, unknown>

const state: {
	selectByTable: Map<unknown, Row[]>
	updates: Array<{ table: unknown; values: Row }>
	inserts: Array<{ table: unknown; values: unknown }>
	insertReturning: Map<unknown, Row[]>
	updateReturning: Map<unknown, Row[]>
} = {
	selectByTable: new Map(),
	updates: [],
	inserts: [],
	insertReturning: new Map(),
	updateReturning: new Map(),
}

function chain(result: () => unknown, onFrom?: (table: unknown) => void) {
	const node: Record<string, unknown> = {}
	for (const key of ["where", "limit", "set", "returning", "orderBy", "innerJoin", "values"]) {
		node[key] = jest.fn(() => node)
	}
	node.from = jest.fn((table: unknown) => {
		onFrom?.(table)
		return node
	})
	node.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
		Promise.resolve().then(result).then(resolve, reject)
	return node
}

jest.mock("@/config/env.config", () => {
	const exports = { __esModule: true, env: new Proxy({}, { get: () => undefined }) }
	return new Proxy(exports, {
		get: (target, key) => (key in target ? target[key as keyof typeof target] : jest.fn(() => "")),
	})
})

jest.mock("@/common/database/database.client", () => ({
	db: {
		select: jest.fn(() => {
			let table: unknown
			return chain(
				() => state.selectByTable.get(table) ?? [],
				t => {
					table = t
				}
			)
		}),
		update: jest.fn((table: unknown) => {
			let values: Row = {}
			const node = chain(() => {
				state.updates.push({ table, values })
				return state.updateReturning.get(table) ?? []
			})
			node.set = jest.fn((v: Row) => {
				values = v
				return node
			})
			return node
		}),
		insert: jest.fn((table: unknown) => {
			let values: unknown
			const node = chain(() => {
				state.inserts.push({ table, values })
				return state.insertReturning.get(table) ?? []
			})
			node.values = jest.fn((v: unknown) => {
				values = v
				return node
			})
			return node
		}),
	},
}))

jest.mock("../platform-modules/lib/payments-module", () => ({
	isPaymentsModuleEnabled: jest.fn(async () => true),
	assertPaymentsModuleEnabled: jest.fn(async () => undefined),
}))

// T-007: acceptQuote re-checks the assigned ENP; these fixtures don't model certificates
// (covered in accept-quote-notarization-freeze.spec.ts).
jest.mock("../auth-profile/lib/assert-notarization-not-frozen", () => ({
	...jest.requireActual("../auth-profile/lib/assert-notarization-not-frozen"),
	assertAppointmentNotarizationNotFrozen: jest.fn(async () => undefined),
}))
jest.mock("../appointments/lib/assert-enp-can-notarize", () => ({
	...jest.requireActual("../appointments/lib/assert-enp-can-notarize"),
	assertEnpCanNotarize: jest.fn(async () => undefined),
}))

const mockSecretaryCanAct = jest.fn()
jest.mock("../secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: (...args: unknown[]) => mockSecretaryCanAct(...args),
	secretaryCanViewForEnp: jest.fn(async () => false),
}))

const participant = {
	role: "witness" as const,
	email: "witness@example.com",
	appearanceMode: "remote" as const,
	modeEdited: false,
}

const hybridRow = {
	id: "rev-1",
	clientUserId: "client-1",
	enpUserId: "enp-1",
	status: "quote_sent",
	sessionMode: "hybrid",
	appointmentPurpose: "notarization",
	clientAppearanceMode: "in_person",
	hybridParticipants: [participant],
	hybridSetupConfirmedAt: null as Date | null,
	hybridSetupLockedAt: null as Date | null,
	quoteAppointmentId: "appt-1",
	quoteFeePhp: null,
	quoteScheduledAt: new Date("2026-11-01T02:00:00Z"),
	sessionSignerSlots: [
		{ role: "enp", scheduledAt: "2026-11-01T02:00:00.000Z" },
		{ role: "principal", scheduledAt: "2026-11-01T02:00:00.000Z" },
	],
}

function makeService() {
	const events = {
		emitToUser: jest.fn(),
		connectedUserIds: jest.fn(async () => new Set<string>()),
		onUserSocketConnected: jest.fn(),
	}
	const quoteEinvoice = {
		isEnabled: jest.fn(() => true),
		supersedeOpen: jest.fn(async () => 0),
		issueForAppointment: jest.fn(async () => null),
	}
	const quoteExternalPayment = {
		supersedeOpen: jest.fn(async () => 0),
		issueForAppointment: jest.fn(async () => null),
	}
	const quotePaymongo = {
		isEnabled: jest.fn(() => false),
		supersedeOpen: jest.fn(async () => undefined),
		issueForAppointment: jest.fn(async () => null),
		assertCanIssue: jest.fn(async () => undefined),
	}
	const quicksign = { sendHybridClientIenSigningLink: jest.fn(async () => undefined) }
	const hybridSignerSetup = { provisionFromReview: jest.fn(async () => undefined) }
	const service = new DocumentReviewRequestsService(
		{} as never,
		events as never,
		{} as never,
		{} as never,
		{} as never,
		quicksign as never,
		{} as never,
		{} as never,
		quoteEinvoice as never,
		quoteExternalPayment as never,
		quotePaymongo as never,
		{} as never,
		hybridSignerSetup as never,
		{} as never,
		{} as never
	)
	const internals = service as unknown as Record<
		| "getOne"
		| "notifySecretaryUsersForEnp"
		| "shapeMany"
		| "loadOrderedReviewFiles"
		| "ensureQuoteAppointmentForRow"
		| "applyMarketplaceOfferForAccept"
		| "syncHybridQuotePayment"
		| "buildEnpSessionContext"
		| "bootstrapRenMeetingQuicksignForAppointment",
		jest.Mock
	>
	internals.getOne = jest.fn(async () => ({ id: "rev-1" }))
	internals.notifySecretaryUsersForEnp = jest.fn()
	internals.shapeMany = jest.fn(async (rows: unknown[]) => rows)
	internals.loadOrderedReviewFiles = jest.fn(async () => [{ feePhp: 500 }])
	internals.ensureQuoteAppointmentForRow = jest.fn(async () => "appt-1")
	internals.applyMarketplaceOfferForAccept = jest.fn()
	internals.buildEnpSessionContext = jest.fn(async () => ({ userId: "enp-1" }))
	internals.bootstrapRenMeetingQuicksignForAppointment = jest.fn(async () => null)
	return {
		service,
		internals,
		events,
		quoteEinvoice,
		quoteExternalPayment,
		quicksign,
		quotePaymongo,
		hybridSignerSetup,
	}
}

function reviewUpdates() {
	return state.updates.filter(u => u.table === documentReviewRequests).map(u => u.values)
}

beforeEach(() => {
	state.selectByTable = new Map()
	state.updates = []
	state.inserts = []
	state.insertReturning = new Map()
	state.updateReturning = new Map()
	mockSecretaryCanAct.mockResolvedValue(false)
})

describe("saveHybridParticipants", () => {
	const save = (service: DocumentReviewRequestsService, userId: string, extra: Row = {}) =>
		service.saveHybridParticipants(
			{ userId } as never,
			{
				id: "rev-1",
				participants: [participant],
				...extra,
			} as never
		)

	it("rejects users who are not a party to the request", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		const { service } = makeService()
		await expect(save(service, "stranger")).rejects.toThrow("You are not a party to this request")
		expect(state.updates).toHaveLength(0)
	})

	it("refuses every save from the client, who only reviews and confirms", async () => {
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()
		for (const row of [
			hybridRow,
			{ ...hybridRow, status: "pending" },
			{ ...hybridRow, hybridParticipants: [] },
		]) {
			state.selectByTable.set(documentReviewRequests, [row])
			await expect(
				save(service, "client-1", { clientAppearanceMode: "remote" })
			).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: "Your notary sets the signing setup. Review it and confirm to continue.",
			})
		}
		await expect(save(service, "client-1", { confirm: true })).rejects.toMatchObject({
			code: "FORBIDDEN",
		})
		expect(state.updates).toHaveLength(0)
		expect(mockSecretaryCanAct).not.toHaveBeenCalledWith("client-1", expect.anything())
		expect(quoteEinvoice.supersedeOpen).not.toHaveBeenCalled()
		expect(quoteExternalPayment.supersedeOpen).not.toHaveBeenCalled()
	})

	it("lets the ENP's secretary edit", async () => {
		state.selectByTable.set(documentReviewRequests, [{ ...hybridRow, status: "pending" }])
		mockSecretaryCanAct.mockResolvedValue(true)
		const { service } = makeService()
		await expect(save(service, "secretary-1")).resolves.toMatchObject({ id: "rev-1" })
		expect(mockSecretaryCanAct).toHaveBeenCalledWith("secretary-1", "enp-1")
	})

	it("rejects edits once the setup is locked (paid)", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...hybridRow, hybridSetupLockedAt: new Date() },
		])
		const { service } = makeService()
		await expect(save(service, "enp-1")).rejects.toThrow(/locked/)
		expect(state.updates).toHaveLength(0)
	})

	it("rejects edits while a checkout for the quote is in progress", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...hybridRow, hybridSetupConfirmedAt: new Date() },
		])
		state.selectByTable.set(paymentIntents, [{ id: "pi-1" }])
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()

		await expect(save(service, "enp-1")).rejects.toThrow(/payment .*in progress/i)
		expect(state.updates).toHaveLength(0)
		expect(quoteEinvoice.supersedeOpen).not.toHaveBeenCalled()
		expect(quoteExternalPayment.supersedeOpen).not.toHaveBeenCalled()
	})

	it("rejects non-hybrid requests", async () => {
		state.selectByTable.set(documentReviewRequests, [{ ...hybridRow, sessionMode: "remote" }])
		const { service } = makeService()
		await expect(save(service, "enp-1")).rejects.toThrow(/hybrid/)
	})

	it("keeps the confirmation and the payment link when the ENP saves an unchanged setup", async () => {
		const confirmed = { ...hybridRow, hybridSetupConfirmedAt: new Date("2026-10-01T00:00:00Z") }
		state.selectByTable.set(documentReviewRequests, [confirmed])
		state.selectByTable.set(appointments, [{ quotePaymentChannel: "altpaynet" }])
		const { service, quoteEinvoice } = makeService()

		await save(service, "enp-1")

		expect(reviewUpdates()[0]).toMatchObject({
			hybridSetupConfirmedAt: confirmed.hybridSetupConfirmedAt,
		})
		expect(quoteEinvoice.issueForAppointment).toHaveBeenCalledWith("appt-1")
	})

	it("clears the confirmation when the ENP changes the setup, and voids the payment link", async () => {
		const confirmed = { ...hybridRow, hybridSetupConfirmedAt: new Date(), hybridParticipants: [] }
		state.selectByTable.set(documentReviewRequests, [confirmed])
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()
		const select = jest.requireMock("@/common/database/database.client").db.select as jest.Mock
		// Before the save: confirmed with no participants. After: one participant, unconfirmed.
		select.mockImplementationOnce(() => chain(() => [confirmed]))
		state.selectByTable.set(documentReviewRequests, [hybridRow])

		await save(service, "enp-1")

		expect(reviewUpdates()[0]).toMatchObject({ hybridSetupConfirmedAt: null })
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			expect.stringMatching(/confirm the signing setup/)
		)
		expect(quoteExternalPayment.supersedeOpen).toHaveBeenCalledWith(
			"appt-1",
			expect.stringMatching(/confirm the signing setup/)
		)
		expect(quoteEinvoice.issueForAppointment).not.toHaveBeenCalled()
	})

	it("re-seats the session quote and the unpaid payment shell without rewriting each document", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		state.selectByTable.set(documentReviewRequestFiles, [
			{ fileObjectId: "file-1", signingMode: "live", slots: hybridRow.sessionSignerSlots },
		])
		const { service } = makeService()

		await save(service, "enp-1")

		const expectedRoles = ["enp", "principal", "witness"]
		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeUndefined()
		const reviewSeatUpdate = state.updates.find(
			u => u.table === documentReviewRequests && Array.isArray(u.values.sessionSignerRoles)
		)
		expect(reviewSeatUpdate?.values).toMatchObject({
			sessionSignerRoles: expectedRoles,
			expectedSessionSignerCount: 3,
		})
		const shellUpdate = state.updates.find(u => u.table === appointments)
		expect(shellUpdate?.values).toMatchObject({
			sessionSignerRoles: expectedRoles,
			expectedSessionSignerCount: 3,
		})
		expect((shellUpdate?.values.sessionSignerSlots as unknown[]).length).toBe(3)
	})

	it("accepts removing an extra hybrid guest when the documents already seat 3 and 2", async () => {
		const at = "2026-11-01T02:00:00.000Z"
		const doc1 = [
			{ role: "enp", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
		]
		const doc2 = [
			{ role: "enp", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
		]
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		state.selectByTable.set(documentReviewRequestFiles, [
			{
				fileObjectId: "file-1",
				signingMode: "live",
				slots: doc1,
				roles: ["enp", "principal", "principal"],
			},
			{
				fileObjectId: "file-2",
				signingMode: "live",
				slots: doc2,
				roles: ["enp", "principal"],
			},
		])
		const { service } = makeService()

		await expect(save(service, "enp-1", { participants: [] })).resolves.toMatchObject({
			id: "rev-1",
		})

		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeUndefined()
		const reviewSeatUpdate = state.updates.find(
			u => u.table === documentReviewRequests && Array.isArray(u.values.sessionSignerRoles)
		)
		expect(reviewSeatUpdate?.values).toMatchObject({
			sessionSignerRoles: ["enp", "principal", "principal"],
			expectedSessionSignerCount: 3,
		})
	})

	it("rejects removing participants when the document aggregate is below 3 signers", async () => {
		const at = "2026-11-01T02:00:00.000Z"
		const two = [
			{ role: "enp", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
		]
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		state.selectByTable.set(documentReviewRequestFiles, [
			{ fileObjectId: "file-1", signingMode: "live", slots: two, roles: ["enp", "principal"] },
			{ fileObjectId: "file-2", signingMode: "live", slots: two, roles: ["enp", "principal"] },
		])
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()

		await expect(save(service, "enp-1", { participants: [] })).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringMatching(/at least 3 signers.*keep at least one participant/),
		})
		expect(state.updates).toHaveLength(0)
		expect(quoteEinvoice.supersedeOpen).not.toHaveBeenCalled()
		expect(quoteExternalPayment.supersedeOpen).not.toHaveBeenCalled()
	})

	it("appends a distinct witness without dropping a document's second principal", async () => {
		const at = "2026-11-01T02:00:00.000Z"
		const doc1 = [
			{ role: "enp", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
		]
		const doc2 = [
			{ role: "enp", scheduledAt: at },
			{ role: "principal", scheduledAt: at },
		]
		const extraWitness = {
			role: "witness" as const,
			email: "guest@example.com",
			appearanceMode: "remote" as const,
			modeEdited: false,
		}
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		state.selectByTable.set(documentReviewRequestFiles, [
			{
				fileObjectId: "file-1",
				signingMode: "live",
				slots: doc1,
				roles: ["enp", "principal", "principal"],
			},
			{
				fileObjectId: "file-2",
				signingMode: "live",
				slots: doc2,
				roles: ["enp", "principal"],
			},
		])
		const { service } = makeService()

		await expect(
			save(service, "enp-1", { participants: [participant, extraWitness] })
		).resolves.toMatchObject({ id: "rev-1" })

		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeUndefined()
		const reviewSeatUpdate = state.updates.find(
			u => u.table === documentReviewRequests && Array.isArray(u.values.sessionSignerRoles)
		)
		expect(reviewSeatUpdate?.values).toMatchObject({
			sessionSignerRoles: ["enp", "principal", "principal", "witness"],
			expectedSessionSignerCount: 4,
		})
	})

	it("still lets participants be cleared before the quote is sent", async () => {
		state.selectByTable.set(documentReviewRequests, [{ ...hybridRow, status: "pending" }])
		const { service } = makeService()

		await expect(save(service, "enp-1", { participants: [] })).resolves.toMatchObject({
			id: "rev-1",
		})
		expect(reviewUpdates()[0]).toMatchObject({ hybridParticipants: [] })
	})

	it("keeps the quoted seats and issues the payment link on a sent quote without participants", async () => {
		const noParticipants = { ...hybridRow, hybridParticipants: [] }
		state.selectByTable.set(documentReviewRequests, [noParticipants])
		state.selectByTable.set(documentReviewRequestFiles, [
			{ fileObjectId: "file-1", signingMode: "live", slots: hybridRow.sessionSignerSlots },
		])
		state.selectByTable.set(appointments, [{ quotePaymentChannel: "altpaynet" }])
		const { service, quoteEinvoice } = makeService()

		await save(service, "enp-1", { participants: [], clientAppearanceMode: "remote" })

		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeUndefined()
		expect(state.updates.find(u => u.table === appointments)).toBeUndefined()
		expect(quoteEinvoice.issueForAppointment).toHaveBeenCalledWith("appt-1")
	})

	it("does not re-seat consultation quotes", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...hybridRow, appointmentPurpose: "consultation" },
		])
		state.selectByTable.set(documentReviewRequestFiles, [
			{ fileObjectId: "file-1", signingMode: "live", slots: hybridRow.sessionSignerSlots },
		])
		const { service } = makeService()

		await save(service, "enp-1")

		expect(state.updates.find(u => u.table === documentReviewRequestFiles)).toBeUndefined()
		expect(state.updates.find(u => u.table === appointments)).toBeUndefined()
	})
})

describe("acceptQuote hybrid setup gate", () => {
	it("rejects an unconfirmed hybrid setup before anything changes", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		const { service, internals } = makeService()

		await expect(
			service.acceptQuote(
				{ userId: "client-1" } as never,
				{ id: "rev-1", offerId: "offer-1" } as never
			)
		).rejects.toThrow(/confirm your signing setup/i)
		expect(internals.applyMarketplaceOfferForAccept).not.toHaveBeenCalled()
		expect(state.updates).toHaveLength(0)
	})

	it("stamps the confirmation and issues the payment link when the client confirms", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		const { service, internals } = makeService()
		internals.syncHybridQuotePayment = jest.fn(async () => undefined)
		internals.loadOrderedReviewFiles.mockRejectedValue(new Error("stop after gate"))

		await expect(
			service.acceptQuote(
				{ userId: "client-1" } as never,
				{
					id: "rev-1",
					confirmHybridSetup: true,
				} as never
			)
		).rejects.toThrow("stop after gate")
		expect(reviewUpdates()).toEqual([{ hybridSetupConfirmedAt: expect.any(Date) }])
		expect(internals.syncHybridQuotePayment).toHaveBeenCalledWith("rev-1")
	})
})

describe("acceptQuote approving a hybrid review directly", () => {
	const confirmedRow = {
		...hybridRow,
		hybridSetupConfirmedAt: new Date("2026-10-01T00:00:00Z"),
		quoteProposedSlots: null,
		title: "Affidavit",
		note: null,
		quoteNotes: null,
	}

	function prepareAccept(made: ReturnType<typeof makeService>) {
		const internals = made.service as unknown as Record<string, jest.Mock>
		internals.enqueueCalendarSync = jest.fn()
		internals.ensureConsultationDocumentsLinkedToAppointment = jest.fn(async () => undefined)
		internals.findSucceededMeetingPaymentIntent = jest.fn(async () => ({ id: "pi-1" }))
		internals.buildAcceptQuoteResponseForApproved = jest.fn(async () => ({ ok: true }))
		internals.resolveEnpSubOrgId = jest.fn(async () => null)
		internals.bootstrapRenMeetingQuicksignProjects = jest.fn(async () => null)
		internals.loadDisplayName = jest.fn(async () => "Name")
		return internals
	}

	it("locks the setup and invites participants when a paid quote is approved by the accept fallback", async () => {
		state.selectByTable.set(documentReviewRequests, [confirmedRow])
		state.selectByTable.set(appointments, [
			{
				id: "appt-1",
				status: "confirmed",
				bookingPaymentMethod: "online",
				scheduledAt: new Date("2020-01-01T00:00:00Z"),
			},
		])
		const made = makeService()
		prepareAccept(made)

		await service_accept(made.service)

		const approve = reviewUpdates().find(v => v.status === "approved")
		expect(approve).toMatchObject({
			approvedAppointmentId: "appt-1",
			hybridSetupLockedAt: expect.any(Date),
		})
		expect(made.hybridSignerSetup.provisionFromReview).toHaveBeenCalledWith({
			reviewId: "rev-1",
			appointmentId: "appt-1",
		})
	})

	it("promotes the quote shell, locks the setup and invites participants when a free quote is accepted", async () => {
		state.selectByTable.set(documentReviewRequests, [confirmedRow])
		const shell = {
			id: "appt-1",
			clientUserId: "client-1",
			enpUserId: "enp-1",
			title: "Affidavit",
			status: "pending_quote",
			kind: "standard",
			sessionMode: "hybrid",
			scheduledAt: new Date("2026-11-01T02:00:00Z"),
			createdAt: new Date("2026-10-17T00:00:00Z"),
			updatedAt: new Date("2026-10-17T00:00:00Z"),
			confirmedAt: null,
			durationMinutes: 60,
		}
		// The ₱0 accept confirms the send-quote shell in place instead of creating a new meeting.
		state.selectByTable.set(appointments, [shell])
		state.updateReturning.set(appointments, [
			{ ...shell, status: "confirmed", confirmedAt: new Date("2026-10-17T00:00:00Z") },
		])
		state.updateReturning.set(documentReviewRequests, [{ ...confirmedRow, status: "approved" }])
		const made = makeService()
		prepareAccept(made)
		made.internals.loadOrderedReviewFiles.mockResolvedValue([])

		await expect(service_accept(made.service)).resolves.toMatchObject({ ok: true })

		expect(
			state.updates.find(u => u.table === appointments && u.values.status === "confirmed")?.values
		).toMatchObject({ bookingPaymentMethod: "waived", quotePaymentChannel: "waived" })
		expect(state.inserts.filter(i => i.table === appointments)).toHaveLength(0)
		const approve = reviewUpdates().find(v => v.status === "approved")
		expect(approve).toMatchObject({
			approvedAppointmentId: "appt-1",
			hybridSetupLockedAt: expect.any(Date),
		})
		expect(made.hybridSignerSetup.provisionFromReview).toHaveBeenCalledWith({
			reviewId: "rev-1",
			appointmentId: "appt-1",
		})
	})

	it("does not lock or provision remote reviews", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...confirmedRow, sessionMode: "remote", hybridParticipants: [] },
		])
		state.selectByTable.set(appointments, [
			{
				id: "appt-1",
				status: "confirmed",
				bookingPaymentMethod: "online",
				scheduledAt: new Date("2020-01-01T00:00:00Z"),
			},
		])
		const made = makeService()
		prepareAccept(made)

		await service_accept(made.service)

		const approve = reviewUpdates().find(v => v.status === "approved")
		expect(approve).toBeDefined()
		expect(approve).not.toHaveProperty("hybridSetupLockedAt")
		expect(made.hybridSignerSetup.provisionFromReview).not.toHaveBeenCalled()
	})

	function service_accept(service: DocumentReviewRequestsService) {
		return service.acceptQuote({ userId: "client-1" } as never, { id: "rev-1" } as never)
	}
})

describe("ensureQuoteAppointment hybrid setup gate", () => {
	it("rejects an unconfirmed hybrid setup without preparing payment", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		const { service, internals, quoteEinvoice } = makeService()

		await expect(
			service.ensureQuoteAppointment({ userId: "client-1" } as never, { id: "rev-1" })
		).rejects.toThrow(/confirm your signing setup/i)
		expect(internals.ensureQuoteAppointmentForRow).not.toHaveBeenCalled()
		expect(quoteEinvoice.issueForAppointment).not.toHaveBeenCalled()
		expect(state.updates).toHaveLength(0)
	})

	it("leaves no confirmation stamp when preparing the shell fails", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		const { service, internals } = makeService()
		internals.ensureQuoteAppointmentForRow.mockRejectedValue(new Error("shell failed"))

		await expect(
			service.ensureQuoteAppointment({ userId: "client-1" } as never, {
				id: "rev-1",
				confirmHybridSetup: true,
			})
		).rejects.toThrow("shell failed")
		expect(state.updates).toHaveLength(0)
	})

	it("stamps after the shell exists, then issues the held-back payment link", async () => {
		state.selectByTable.set(documentReviewRequests, [hybridRow])
		state.selectByTable.set(appointments, [{ quotePaymentChannel: "external" }])
		const { service, internals, quoteExternalPayment } = makeService()
		const select = jest.requireMock("@/common/database/database.client").db.select as jest.Mock
		// Initial read is unconfirmed; later reads see the stamp.
		select.mockImplementationOnce(() => chain(() => [hybridRow]))
		state.selectByTable.set(documentReviewRequests, [
			{ ...hybridRow, hybridSetupConfirmedAt: new Date() },
		])

		const result = await service.ensureQuoteAppointment({ userId: "client-1" } as never, {
			id: "rev-1",
			confirmHybridSetup: true,
		})

		expect(internals.ensureQuoteAppointmentForRow).toHaveBeenCalled()
		expect(reviewUpdates()).toEqual([{ hybridSetupConfirmedAt: expect.any(Date) }])
		expect(quoteExternalPayment.issueForAppointment).toHaveBeenCalledWith("appt-1")
		expect(result.appointmentId).toBe("appt-1")
	})
})

describe("sendQuote payment hold-back (prepareQuotePaymentAfterSend)", () => {
	type Prepare = (row: Row, useExternalPayment: boolean) => Promise<void>
	const prepare = (service: DocumentReviewRequestsService) =>
		(
			service as unknown as { prepareQuotePaymentAfterSend: Prepare }
		).prepareQuotePaymentAfterSend.bind(service)

	it("holds back the payment link for an unconfirmed hybrid setup with participants", async () => {
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()

		await prepare(service)(
			{ ...hybridRow, hybridSetupConfirmedAt: null, quotePaymentChannel: "altpaynet" },
			false
		)

		expect(quoteEinvoice.issueForAppointment).not.toHaveBeenCalled()
		expect(quoteExternalPayment.issueForAppointment).not.toHaveBeenCalled()
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			expect.stringMatching(/confirm the signing setup/)
		)
	})

	it("issues the payment link once the hybrid setup is confirmed", async () => {
		const { service, quoteEinvoice } = makeService()

		await prepare(service)(
			{ ...hybridRow, hybridSetupConfirmedAt: new Date(), quotePaymentChannel: "altpaynet" },
			false
		)

		expect(quoteEinvoice.issueForAppointment).toHaveBeenCalledWith("appt-1")
	})

	it("issues the payment link for hybrid quotes without participants", async () => {
		const { service, quoteExternalPayment } = makeService()

		await prepare(service)(
			{ ...hybridRow, hybridParticipants: [], quotePaymentChannel: "external" },
			true
		)

		expect(quoteExternalPayment.issueForAppointment).toHaveBeenCalledWith("appt-1")
	})

	it("issues the payment link for remote quotes", async () => {
		const { service, quoteEinvoice } = makeService()

		await prepare(service)(
			{ ...hybridRow, sessionMode: "remote", quotePaymentChannel: "altpaynet" },
			false
		)

		expect(quoteEinvoice.issueForAppointment).toHaveBeenCalledWith("appt-1")
	})

	it("issues the PayMongo checkout without the AltPayNet payments-module flag", async () => {
		const { assertPaymentsModuleEnabled } = jest.requireMock(
			"../platform-modules/lib/payments-module"
		) as { assertPaymentsModuleEnabled: jest.Mock }
		assertPaymentsModuleEnabled.mockClear()
		assertPaymentsModuleEnabled.mockRejectedValueOnce(new Error("AltPayNet checkout is turned off"))
		const { service, quoteEinvoice, quoteExternalPayment, quotePaymongo } = makeService()
		quotePaymongo.isEnabled.mockReturnValue(true)

		await prepare(service)(
			{ ...hybridRow, sessionMode: "remote", quotePaymentChannel: "paymongo" },
			false
		)

		expect(assertPaymentsModuleEnabled).not.toHaveBeenCalled()
		expect(quoteExternalPayment.supersedeOpen).toHaveBeenCalledWith("appt-1", "Switched to PayMongo")
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			"Switched to PayMongo payment link"
		)
		expect(quotePaymongo.issueForAppointment).toHaveBeenCalledWith("appt-1")
		expect(quoteEinvoice.issueForAppointment).not.toHaveBeenCalled()
	})

	it("does not require AltPayNet for a one-transaction billing arrangement with document fees", async () => {
		const { assertPaymentsModuleEnabled } = jest.requireMock(
			"../platform-modules/lib/payments-module"
		) as { assertPaymentsModuleEnabled: jest.Mock }
		assertPaymentsModuleEnabled.mockClear()
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()

		await prepare(service)(
			{
				...hybridRow,
				sessionMode: "remote",
				quotePaymentChannel: "billing_arrangement",
				quoteExternalPaidFeePhp: 500,
			},
			false
		)

		expect(assertPaymentsModuleEnabled).not.toHaveBeenCalled()
		expect(quoteEinvoice.issueForAppointment).not.toHaveBeenCalled()
		expect(quoteExternalPayment.issueForAppointment).not.toHaveBeenCalled()
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			"Billing arrangement quote"
		)
		expect(quoteExternalPayment.supersedeOpen).toHaveBeenCalledWith(
			"appt-1",
			"Billing arrangement quote"
		)
		const shellUpdate = state.updates.find(u => u.table === appointments)
		expect(shellUpdate?.values).toMatchObject({ quotePaymentChannel: "billing_arrangement" })
	})

	it("does not require AltPayNet when a waived quote somehow has a positive fee total", async () => {
		const { assertPaymentsModuleEnabled } = jest.requireMock(
			"../platform-modules/lib/payments-module"
		) as { assertPaymentsModuleEnabled: jest.Mock }
		assertPaymentsModuleEnabled.mockClear()
		const { service, quoteEinvoice, quoteExternalPayment } = makeService()

		await prepare(service)(
			{ ...hybridRow, sessionMode: "remote", quotePaymentChannel: "waived" },
			false
		)

		expect(assertPaymentsModuleEnabled).not.toHaveBeenCalled()
		expect(quoteEinvoice.issueForAppointment).not.toHaveBeenCalled()
		expect(quoteExternalPayment.issueForAppointment).not.toHaveBeenCalled()
		expect(quoteEinvoice.supersedeOpen).toHaveBeenCalledWith(
			{ appointmentId: "appt-1" },
			"Waived quote"
		)
	})
})

describe("sendQuote while a checkout is in progress", () => {
	function prepareSend(row: Row) {
		state.selectByTable.set(documentReviewRequests, [row])
		state.selectByTable.set(paymentIntents, [{ id: "pi-1" }])
		const made = makeService()
		const internals = made.service as unknown as Record<string, jest.Mock>
		internals.assertEnpCanRespondToReview = jest.fn(async () => row)
		made.internals.loadOrderedReviewFiles.mockRejectedValue(new Error("stop after guard"))
		return made
	}
	const send = (service: DocumentReviewRequestsService) =>
		service.sendQuote({ userId: "enp-1" } as never, { id: "rev-1", lineItems: [] } as never)

	it("refuses to re-send a hybrid quote under an in-flight checkout", async () => {
		const { service, internals, quoteEinvoice, quoteExternalPayment } = prepareSend(hybridRow)

		await expect(send(service)).rejects.toThrow(/payment .*in progress/i)
		expect(internals.loadOrderedReviewFiles).not.toHaveBeenCalled()
		expect(state.updates).toHaveLength(0)
		expect(quoteEinvoice.supersedeOpen).not.toHaveBeenCalled()
		expect(quoteExternalPayment.supersedeOpen).not.toHaveBeenCalled()
	})

	it("rejects a hybrid quote whose assigned ENP is also a participant", async () => {
		const { service, internals } = prepareSend(hybridRow)
		state.selectByTable.set(paymentIntents, [])
		state.selectByTable.set(users, [{ email: "Witness@Example.com" }])

		await expect(send(service)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: expect.stringMatching(/witness@example\.com is listed as a participant/),
		})
		expect(internals.loadOrderedReviewFiles).not.toHaveBeenCalled()
		expect(state.updates).toHaveLength(0)
	})

	it("lets a hybrid quote through when the ENP is not a participant", async () => {
		const { service } = prepareSend(hybridRow)
		state.selectByTable.set(paymentIntents, [])
		state.selectByTable.set(users, [{ email: "enp@example.com" }])

		await expect(send(service)).rejects.toThrow("stop after guard")
	})

	it("does not apply the guard to remote quotes", async () => {
		const { service, internals } = prepareSend({ ...hybridRow, sessionMode: "remote" })

		await expect(send(service)).rejects.toThrow("stop after guard")
		expect(internals.loadOrderedReviewFiles).toHaveBeenCalled()
	})
})

describe("bootstrapQuicksignAfterQuoteFinalize", () => {
	const paidRow = { ...hybridRow, status: "approved", activeQuicksignProjectId: "qs-1" }

	it("invites the hybrid participants after payment", async () => {
		state.selectByTable.set(documentReviewRequests, [paidRow])
		const { service, hybridSignerSetup } = makeService()

		await service.bootstrapQuicksignAfterQuoteFinalize({
			reviewId: "rev-1",
			parentAppointmentId: "appt-1",
		})

		expect(hybridSignerSetup.provisionFromReview).toHaveBeenCalledWith({
			reviewId: "rev-1",
			appointmentId: "appt-1",
		})
	})

	it("does not fail the payment finalize when inviting fails", async () => {
		state.selectByTable.set(documentReviewRequests, [paidRow])
		const { service, hybridSignerSetup } = makeService()
		hybridSignerSetup.provisionFromReview.mockRejectedValueOnce(new Error("room unavailable"))

		await expect(
			service.bootstrapQuicksignAfterQuoteFinalize({
				reviewId: "rev-1",
				parentAppointmentId: "appt-1",
			})
		).resolves.toBeUndefined()
	})

	it("still invites the participants when the QuickSign bootstrap throws, and rethrows that error", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...paidRow, activeQuicksignProjectId: null },
		])
		const { service, internals, hybridSignerSetup } = makeService()
		;(service as unknown as { enqueueCalendarSync: jest.Mock }).enqueueCalendarSync = jest.fn()
		const quicksignError = new Error("quicksign down")
		internals.bootstrapRenMeetingQuicksignForAppointment.mockRejectedValueOnce(quicksignError)

		await expect(
			service.bootstrapQuicksignAfterQuoteFinalize({
				reviewId: "rev-1",
				parentAppointmentId: "appt-1",
			})
		).rejects.toBe(quicksignError)
		expect(hybridSignerSetup.provisionFromReview).toHaveBeenCalledWith({
			reviewId: "rev-1",
			appointmentId: "appt-1",
		})
	})

	it("keeps the QuickSign error when inviting also fails", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...paidRow, activeQuicksignProjectId: null },
		])
		const { service, internals, hybridSignerSetup } = makeService()
		;(service as unknown as { enqueueCalendarSync: jest.Mock }).enqueueCalendarSync = jest.fn()
		const quicksignError = new Error("quicksign down")
		internals.bootstrapRenMeetingQuicksignForAppointment.mockRejectedValueOnce(quicksignError)
		hybridSignerSetup.provisionFromReview.mockRejectedValueOnce(new Error("room unavailable"))

		await expect(
			service.bootstrapQuicksignAfterQuoteFinalize({
				reviewId: "rev-1",
				parentAppointmentId: "appt-1",
			})
		).rejects.toBe(quicksignError)
	})
})

describe("finalizeInPersonQuoteAfterOnlinePayment", () => {
	const ienRow = {
		...hybridRow,
		sessionMode: "in_person" as const,
		notarizationType: "acknowledgment",
		quoteProposedSlots: [] as string[],
	}
	const confirmedApt = {
		status: "confirmed" as const,
		scheduledAt: new Date("2026-11-01T02:00:00Z"),
	}

	function prepareIenFinalize() {
		state.selectByTable.set(documentReviewRequests, [ienRow])
		state.selectByTable.set(appointments, [confirmedApt])
		const { service, internals, events } = makeService()
		internals.loadOrderedReviewFiles = jest.fn(async () => [
			{ notarizationType: "acknowledgment", feePhp: 500 },
		])
		const approveForQuicksign = jest.fn(async () => ({
			reviewRequest: { id: "rev-1", status: "approved" },
			appointment: null,
			quicksign: { quicksignProjectId: "qs-ien-1" },
		}))
		const provisionWitness = jest.fn(async () => undefined)
		;(service as unknown as { approveForQuicksign: jest.Mock }).approveForQuicksign =
			approveForQuicksign
		;(
			service as unknown as { provisionWitnessInvitesFromSigningDetails: jest.Mock }
		).provisionWitnessInvitesFromSigningDetails = provisionWitness
		return { service, approveForQuicksign, provisionWitness, internals, events }
	}

	it("approves the IEN quote and bootstraps QuickSign after paid confirmation", async () => {
		const { service, approveForQuicksign, provisionWitness, internals, events } =
			prepareIenFinalize()

		await expect(service.finalizeInPersonQuoteAfterOnlinePayment("appt-1")).resolves.toBe(true)

		expect(internals.buildEnpSessionContext).toHaveBeenCalledWith("enp-1")
		expect(approveForQuicksign).toHaveBeenCalledWith(
			{ userId: "enp-1" },
			{
				id: "rev-1",
				approvalPath: "quicksign",
				notarizationType: "acknowledgment",
			}
		)
		expect(provisionWitness).toHaveBeenCalledWith({
			reviewId: "rev-1",
			appointmentId: "appt-1",
		})
		expect(reviewUpdates().some(u => u.approvedAppointmentId === "appt-1")).toBe(true)
		expect(events.emitToUser).toHaveBeenCalledWith("enp-1", "appointments:updated", {
			appointmentId: "appt-1",
			status: "confirmed",
		})
	})

	it("returns false when there is no quote_sent in-person review for the appointment", async () => {
		state.selectByTable.set(documentReviewRequests, [])
		const { service } = makeService()

		await expect(service.finalizeInPersonQuoteAfterOnlinePayment("appt-1")).resolves.toBe(false)
	})

	it("returns false when the staging appointment is not confirmed yet", async () => {
		state.selectByTable.set(documentReviewRequests, [ienRow])
		state.selectByTable.set(appointments, [{ status: "quote_sent", scheduledAt: new Date() }])
		const { service } = makeService()

		await expect(service.finalizeInPersonQuoteAfterOnlinePayment("appt-1")).resolves.toBe(false)
	})

	it("returns false for consultation IEN quotes", async () => {
		state.selectByTable.set(documentReviewRequests, [
			{ ...ienRow, appointmentPurpose: "consultation" },
		])
		state.selectByTable.set(appointments, [confirmedApt])
		const { service } = makeService()

		await expect(service.finalizeInPersonQuoteAfterOnlinePayment("appt-1")).resolves.toBe(false)
	})
})
