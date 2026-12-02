import { ORPCError } from "@orpc/server"

import { FIRM_PAIRING_MESSAGE } from "@/modules/v1/sub-orgs/lib/firm-scope"

import { DocumentReviewRequestsService } from "../../document-review-requests/document-review-requests.service"
import { AppointmentsService } from "../appointments.service"
import { ENP_CANNOT_NOTARIZE_MESSAGE } from "./assert-enp-can-notarize"

/**
 * Behavioral cover for the three create paths that can book a notarization.
 * The helper unit tests decide ENP vs lawyer. These tests call the real methods and the real
 * helper, and stop at the first step after the gate, so a lawyer is refused and an ENP is let
 * through.
 */

const PAST_GATE = "PAST_GATE"

const state: { selects: unknown[][] } = { selects: [] }

function selectChain() {
	const node: Record<string, unknown> = {}
	node.from = jest.fn(() => node)
	node.innerJoin = jest.fn(() => node)
	node.leftJoin = jest.fn(() => node)
	node.where = jest.fn(() => node)
	node.orderBy = jest.fn(() => node)
	node.limit = jest.fn(async () => state.selects.shift() ?? [])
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
		select: jest.fn(() => selectChain()),
		insert: jest.fn(() => {
			throw new Error(PAST_GATE)
		}),
		update: jest.fn(),
		delete: jest.fn(),
	},
}))

jest.mock("@/modules/v1/platform-modules/lib/notarize-module", () => ({
	assertNotarizeModuleEnabled: jest.fn(async () => undefined),
}))

jest.mock("@/modules/v1/auth-profile/lib/assert-profile-kyc-verified", () => ({
	assertProfileKycVerified: jest.fn(async () => ({ ok: true })),
}))

jest.mock("@/modules/v1/auth-profile/lib/assert-government-id-allows-notarial-acts", () => ({
	assertGovernmentIdAllowsNotarialActs: jest.fn(async () => ({ ok: true })),
}))

const mockFirmPairing = jest.fn(async (..._args: unknown[]) => undefined)
/**
 * T-014 stamps each new job with the ENP's firm (`jobPairingStamp`), which reads the ENP row
 * before the gate. Stub it so the select queue below holds only the reads these tests are about
 * (the ENP row, then the gate row); the stamp has its own cover in firm-scope specs.
 */
const mockPairingStamp = jest.fn(async (_enpUserId: unknown, basis: unknown) => ({
	enpFirmSubOrgId: null,
	pairingBasis: basis ?? null,
}))
jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => {
	const actual = jest.requireActual("@/modules/v1/sub-orgs/lib/firm-scope")
	return {
		...actual,
		assertSameFirmOrIndependent: (...args: unknown[]) => mockFirmPairing(...args),
		jobPairingStamp: (enpUserId: unknown, basis: unknown) => mockPairingStamp(enpUserId, basis),
	}
})

jest.mock("@/modules/v1/sessions/lib/upload-location-guard", () => ({
	assertUploadLocationVerified: jest.fn(async () => undefined),
}))

jest.mock("@/modules/v1/secretary/lib/secretary-can-act-for-enp", () => ({
	secretaryCanActForEnp: jest.fn(async () => true),
	secretaryCanViewForEnp: jest.fn(async () => true),
}))

jest.mock("./consultation-slot-holds", () => {
	const actual = jest.requireActual("./consultation-slot-holds")
	return {
		...actual,
		assertNotarizationSlotsOpen: jest.fn(async () => {
			throw new Error(PAST_GATE)
		}),
	}
})

const clientCtx = {
	userId: "client-1",
	role: "client",
	activeContext: "personal",
} as never

const secretaryCtx = {
	userId: "secretary-1",
	role: "secretary",
	activeContext: "firm",
} as never

function certifiedRow() {
	return [{ userId: "pro-1", certificateStatus: "certified", courseCompletedAt: new Date() }]
}

function appointments() {
	const instance = Object.create(AppointmentsService.prototype) as AppointmentsService
	const self = instance as unknown as {
		enpDocTypes: { resolveAndValidateSelection: jest.Mock }
		assertAppointmentFiles: jest.Mock
	}
	self.enpDocTypes = { resolveAndValidateSelection: jest.fn(async () => []) }
	self.assertAppointmentFiles = jest.fn(async () => undefined)
	return instance
}

function reviews() {
	const instance = Object.create(
		DocumentReviewRequestsService.prototype
	) as DocumentReviewRequestsService
	const self = instance as unknown as {
		enpDocTypes: { resolveAndValidateSelection: jest.Mock }
		loadClientUploadPhone: jest.Mock
		assertClientUploadFiles: jest.Mock
		getOne: jest.Mock
	}
	self.enpDocTypes = { resolveAndValidateSelection: jest.fn(async () => []) }
	self.loadClientUploadPhone = jest.fn(async () => "+639171112233")
	self.assertClientUploadFiles = jest.fn(async () => {
		throw new Error(PAST_GATE)
	})
	self.getOne = jest.fn()
	return { instance, files: self.assertClientUploadFiles }
}

function appointmentInput(purpose: "notarization" | "consultation", enpId: string) {
	return {
		enpId,
		appointmentPurpose: purpose,
		documentTypeIds: [],
		bookingDocuments: [],
		scheduledAt: "2026-12-01T02:00:00.000Z",
		durationMinutes: 30,
		sessionMode: "remote",
		title: "Booking",
		notarizationType: "affidavit",
	} as never
}

function reviewInput(purpose: "notarization" | "consultation", enpId: string) {
	return {
		title: "Affidavit",
		enpId,
		appointmentPurpose: purpose,
		documents: [{ fileObjectId: "file-1" }],
		durationMinutes: 30,
		enpSelectedByClient: true,
	} as never
}

function onBehalfInput(purpose: "notarization" | "consultation", enpId: string) {
	return {
		...(reviewInput(purpose, enpId) as unknown as object),
		clientUserId: "client-9",
		enpId,
	} as never
}

async function failure(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		return error as { message?: string; code?: string }
	}
	throw new Error("expected a rejection")
}

beforeEach(() => {
	state.selects = []
	mockFirmPairing.mockReset()
	mockFirmPairing.mockResolvedValue(undefined)
})

describe("appointments.create refuses notarization unless the target is an ENP", () => {
	it("rejects a lawyer who is course-certified", async () => {
		state.selects = [certifiedRow(), [{ certificateStatus: "certified", kind: "lawyer" }]]
		const error = await failure(
			appointments().create(clientCtx, appointmentInput("notarization", "lawyer-1"))
		)
		expect(error).toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
	})

	it("rejects an id that is not an ENP at all", async () => {
		state.selects = [certifiedRow(), []]
		const error = await failure(
			appointments().create(clientCtx, appointmentInput("notarization", "missing"))
		)
		expect(error).toMatchObject({ code: "BAD_REQUEST", message: ENP_CANNOT_NOTARIZE_MESSAGE })
	})

	it("lets an ENP through the gate", async () => {
		state.selects = [certifiedRow(), [{ certificateStatus: "certified", kind: "enp" }]]
		const error = await failure(
			appointments().create(clientCtx, appointmentInput("notarization", "enp-1"))
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(error).not.toMatchObject({ message: ENP_CANNOT_NOTARIZE_MESSAGE })
	})

	it("does not apply the gate to a consultation", async () => {
		state.selects = [certifiedRow()]
		const error = await failure(
			appointments().create(clientCtx, appointmentInput("consultation", "lawyer-1"))
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(state.selects).toEqual([])
	})
})

describe("document review create refuses notarization unless the chosen professional is an ENP", () => {
	it("rejects a lawyer", async () => {
		state.selects = [certifiedRow(), [{ certificateStatus: "certified", kind: "lawyer" }]]
		const { instance, files } = reviews()
		const error = await failure(
			instance.create(clientCtx, reviewInput("notarization", "lawyer-1"), {
				skipUploadLocationCheck: true,
			})
		)
		expect(error).toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
		expect(files).not.toHaveBeenCalled()
	})

	it("lets an ENP through the gate", async () => {
		state.selects = [certifiedRow(), [{ certificateStatus: "certified", kind: "enp" }]]
		const { instance, files } = reviews()
		const error = await failure(
			instance.create(clientCtx, reviewInput("notarization", "enp-1"), {
				skipUploadLocationCheck: true,
			})
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(files).toHaveBeenCalled()
	})

	it("does not apply the gate to a consultation", async () => {
		const gateRow = [{ certificateStatus: "certified", kind: "lawyer" }]
		state.selects = [certifiedRow(), gateRow]
		const { instance } = reviews()
		const error = await failure(
			instance.create(clientCtx, reviewInput("consultation", "lawyer-1"), {
				skipUploadLocationCheck: true,
			})
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		// The ENP row was read. The gate row is only read when the notarization gate runs.
		expect(state.selects).toEqual([gateRow])
	})
})

describe("document review createOnBehalfOfClient refuses notarization unless the ENP id is an ENP", () => {
	it("rejects a lawyer", async () => {
		state.selects = [
			[{ userId: "client-9" }],
			certifiedRow(),
			[{ certificateStatus: "certified", kind: "lawyer" }],
		]
		const { instance, files } = reviews()
		const error = await failure(
			instance.createOnBehalfOfClient(secretaryCtx, onBehalfInput("notarization", "lawyer-1"))
		)
		expect(error).toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
		expect(files).not.toHaveBeenCalled()
	})

	it("lets an ENP through the gate", async () => {
		state.selects = [
			[{ userId: "client-9" }],
			certifiedRow(),
			[{ certificateStatus: "certified", kind: "enp" }],
		]
		const { instance, files } = reviews()
		const error = await failure(
			instance.createOnBehalfOfClient(secretaryCtx, onBehalfInput("notarization", "enp-1"))
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(files).toHaveBeenCalled()
	})

	it("does not apply the gate to a consultation", async () => {
		const gateRow = [{ certificateStatus: "certified", kind: "lawyer" }]
		state.selects = [[{ userId: "client-9" }], certifiedRow(), gateRow]
		const { instance } = reviews()
		const error = await failure(
			instance.createOnBehalfOfClient(secretaryCtx, onBehalfInput("consultation", "lawyer-1"))
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(state.selects).toEqual([gateRow])
	})
})

/**
 * A firm member's public page (`/u/{id}`) leads into these same create paths, so the firm rules
 * they already enforce still decide who can book. The page adds no way around them.
 */
describe("booking a firm-member ENP from their public page still obeys the firm pairing rules", () => {
	const refusal = { code: "FORBIDDEN", message: FIRM_PAIRING_MESSAGE }

	beforeEach(() => {
		mockFirmPairing.mockRejectedValue(new ORPCError("FORBIDDEN", { message: FIRM_PAIRING_MESSAGE }))
	})

	it("appointments.create refuses a firm-context client before anything is written", async () => {
		state.selects = [certifiedRow(), [{ certificateStatus: "certified", kind: "enp" }]]
		const clientInFirm = { userId: "client-1", role: "client", activeContext: "firm" } as never
		const error = await failure(
			appointments().create(clientInFirm, appointmentInput("consultation", "enp-1"))
		)
		expect(error).toMatchObject(refusal)
		expect(mockFirmPairing).toHaveBeenCalledWith("client-1", "enp-1", {
			clientActiveContext: "firm",
		})
	})

	it("document review create refuses the same client", async () => {
		state.selects = [certifiedRow(), [{ certificateStatus: "certified", kind: "enp" }]]
		const { instance, files } = reviews()
		const clientInFirm = { userId: "client-1", role: "client", activeContext: "firm" } as never
		const error = await failure(
			instance.create(clientInFirm, reviewInput("notarization", "enp-1"), {
				skipUploadLocationCheck: true,
			})
		)
		expect(error).toMatchObject(refusal)
		expect(files).not.toHaveBeenCalled()
	})

	it("document review on behalf of a client refuses the pairing too", async () => {
		state.selects = [
			[{ userId: "client-9" }],
			certifiedRow(),
			[{ certificateStatus: "certified", kind: "enp" }],
		]
		const { instance, files } = reviews()
		const error = await failure(
			instance.createOnBehalfOfClient(secretaryCtx, onBehalfInput("notarization", "enp-1"))
		)
		expect(error).toMatchObject(refusal)
		expect(mockFirmPairing).toHaveBeenCalledWith("client-9", "enp-1", expect.anything())
		expect(files).not.toHaveBeenCalled()
	})

	it("a normal client is let through the pairing check on the same paths", async () => {
		mockFirmPairing.mockResolvedValue(undefined)
		state.selects = [certifiedRow()]
		const error = await failure(
			appointments().create(clientCtx, appointmentInput("consultation", "enp-1"))
		)
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(mockFirmPairing).toHaveBeenCalledWith("client-1", "enp-1", {
			clientActiveContext: "personal",
		})
	})
})
