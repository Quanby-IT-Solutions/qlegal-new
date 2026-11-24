import {
	FEE_OTHER_REMARKS_REQUIRED_MESSAGE,
	FEE_REMARKS_REQUIRED_MESSAGE,
} from "@repo/contracts"
import { appointmentDocuments, appointments } from "@repo/db/schema"

import { AppointmentsService } from "./appointments.service"

type Row = Record<string, unknown>

const state: {
	selectByTable: Map<unknown, Row[]>
	updates: Array<{ table: unknown; values: Row }>
	updateReturning: Map<unknown, Row[]>
} = {
	selectByTable: new Map(),
	updates: [],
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

jest.mock("@/common/database/database.client", () => ({
	db: {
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
				return state.updateReturning.get(table) ?? []
			})
			node.set = jest.fn((next: Row) => {
				values = next
				return node
			})
			return node
		}),
		insert: jest.fn(() => chain(() => [])),
	},
}))

jest.mock("../auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn(async () => ({ ok: true })),
}))

jest.mock("../auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: jest.fn(async () => ({ ok: true })),
}))

jest.mock("../auth-profile/lib/assert-enp-commission-active", () => ({
	assertEnpCommissionAllowsNotarialActs: jest.fn(async () => ({ ok: true })),
}))

const appointment = {
	id: "apt-1",
	status: "pending",
	enpUserId: "enp-1",
	clientUserId: "client-1",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	bookingPaymentMethod: "cash",
}

function service() {
	return new AppointmentsService(
		...(Array.from({ length: 23 }, () => ({})) as ConstructorParameters<typeof AppointmentsService>)
	)
}

function send(
	lineItems: Array<{
		fileObjectId: string
		feePhp: number
		feeRemarks?: string
	}>
) {
	state.selectByTable.set(appointments, [appointment])
	state.selectByTable.set(
		appointmentDocuments,
		lineItems.map(line => ({ fileObjectId: line.fileObjectId }))
	)
	return service().sendBookingQuote(
		{ userId: "enp-1" } as never,
		{
			id: "apt-1",
			secretaryName: "",
			secretaryPhone: "",
			paymentChannel: "cash",
			lineItems: lineItems.map(line => ({
				fileObjectId: line.fileObjectId,
				notarizationType: "oath_affirmation",
				feePhp: line.feePhp,
				...(line.feeRemarks !== undefined ? { feeRemarks: line.feeRemarks } : {}),
				edstCount: 0,
			})),
		} as never
	)
}

function documentUpdates() {
	return state.updates.filter(update => update.table === appointmentDocuments)
}

beforeEach(() => {
	state.selectByTable = new Map()
	state.updates = []
	state.updateReturning = new Map()
})

describe("sendBookingQuote fee remarks", () => {
	it("requires remarks on a ₱0 line and does not write the quote", async () => {
		await expect(send([{ fileObjectId: "file-a", feePhp: 0 }])).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FEE_REMARKS_REQUIRED_MESSAGE,
		})
		expect(documentUpdates()).toHaveLength(0)
	})

	it("saves a trimmed remark on a ₱0 line", async () => {
		await expect(
			send([{ fileObjectId: "file-a", feePhp: 0, feeRemarks: "  Pro bono or legal aid  " }])
		).rejects.toThrow("Quote update failed")

		expect(documentUpdates()).toEqual([
			expect.objectContaining({
				values: expect.objectContaining({
					feePhp: 0,
					feeRemarks: "Pro bono or legal aid",
				}),
			}),
		])
	})

	it("requires a rate or reason on a charged line and remarks when Other is selected", async () => {
		await expect(send([{ fileObjectId: "file-a", feePhp: 100 }])).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FEE_REMARKS_REQUIRED_MESSAGE,
		})
		expect(documentUpdates()).toHaveLength(0)

		await expect(
			send([{ fileObjectId: "file-a", feePhp: 250, feeRemarks: "Other" }])
		).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: FEE_OTHER_REMARKS_REQUIRED_MESSAGE,
		})
		expect(documentUpdates()).toHaveLength(0)

		await expect(
			send([{ fileObjectId: "file-a", feePhp: 250, feeRemarks: "Standard Rate" }])
		).rejects.toThrow("Quote update failed")
		expect(documentUpdates()).toEqual([
			expect.objectContaining({
				values: expect.objectContaining({
					feePhp: 250,
					feeRemarks: "Standard Rate",
				}),
			}),
		])
	})

	it("stores a trimmed charged remark alongside a ₱0 remark", async () => {
		await expect(
			send([
				{ fileObjectId: "file-a", feePhp: 100, feeRemarks: "  Collected at the office  " },
				{ fileObjectId: "file-b", feePhp: 0, feeRemarks: "Professional or family courtesy" },
			])
		).rejects.toThrow("Quote update failed")

		expect(documentUpdates().map(update => update.values)).toEqual([
			expect.objectContaining({ feePhp: 100, feeRemarks: "Collected at the office" }),
			expect.objectContaining({ feePhp: 0, feeRemarks: "Professional or family courtesy" }),
		])
	})
})
