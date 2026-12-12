/**
 * RON-238: a Certified True Copy costs exactly 1 Qredit per request, charged once to the ENP's
 * wallet when the quote is paid (same quote-paid charge as regular quotes). The ENP needs 1
 * Qredit to send the CTC quote, and the principal pays no platform fee for it.
 */
import { buildCtcRequestTokenDebits, ctcRequestTokenChargeEstimate } from "./lib/token-purchase"
import { TokensService } from "./tokens.service"

jest.mock("@/config/env.config", () => ({ env: { MEETING_VAT_BPS: 1200 } }))

let selectRows: unknown[] = []
jest.mock("@/common/database/database.client", () => {
	const chain: Record<string, unknown> = {}
	for (const key of ["from", "where", "innerJoin", "leftJoin"]) chain[key] = () => chain
	chain.limit = async () => selectRows
	chain.then = (resolve: (v: unknown) => unknown, reject: (e: unknown) => unknown) =>
		Promise.resolve([{ n: 1 }]).then(resolve, reject)
	return { db: { select: () => chain } }
})

const ctcReview = jest.fn<Promise<unknown>, [string]>()
jest.mock("@/modules/v1/document-review-requests/lib/ctc-quote-appointment", () => ({
	findCtcReviewForQuoteAppointment: (id: string) => ctcReview(id),
}))
jest.mock("@/modules/v1/appointments/lib/resolve-upload-limit-mb", () => ({
	resolveUploadLimitMbForAppointment: async () => 25,
}))
jest.mock("@/modules/v1/appointments/lib/resolve-meeting-session-fee-total", () => ({
	resolveMeetingSessionFeeTotal: async () => 300,
}))
jest.mock("@/modules/v1/postpaid/lib/postpaid-status", () => ({
	...jest.requireActual("@/modules/v1/postpaid/lib/postpaid-status"),
	loadPostpaidWalletStatus: async () => ({ active: false, suspended: false, remainingTokens: 0 }),
}))

const ctcQuoteShell = {
	enpUserId: "enp-1",
	clientUserId: "principal-1",
	sessionMode: "in_person" as const,
	appointmentPurpose: "notarization" as const,
	clientRecordingRequested: false,
	enpRecordingRequested: false,
	durationMinutes: 30,
	expectedSessionSignerCount: 1,
	sessionSignerRoles: ["enp" as const],
	quoteVatApplied: false,
}

type Internals = {
	loadExistingSessionChargeFlags: jest.Mock
	loadWalletState: jest.Mock
	computeQuotePaidSessionChargeInputs: (
		appointmentId: string,
		row: typeof ctcQuoteShell
	) => Promise<{
		debits: { userId: string; entryType: string; amountTokens: number }[]
		summary: { totalTokens: number }
		certifiedTrueCopy?: boolean
	}>
	resolveQuoteTotalPhp: (appointmentId: string) => Promise<number>
}

function makeService(availableTokens = 0) {
	const svc = new TokensService({} as never, {} as never, {} as never, {} as never)
	const internals = svc as unknown as Internals
	internals.loadExistingSessionChargeFlags = jest.fn(async () => ({
		alreadyCharged: false,
		legacyCharged: false,
	}))
	internals.loadWalletState = jest.fn(async () => ({ availableTokens, tokenDebt: 0 }))
	return { svc, internals }
}

const balanceCheck = {
	enpUserId: "enp-1",
	expectedSessionSignerCount: 1,
	sessionSignerRoles: ["enp" as const],
	documentCount: 1,
	sessionMode: "in_person" as const,
	appointmentPurpose: "notarization" as const,
	durationMinutes: 30,
	uploadLimitMb: 25,
	workspaceSubOrgId: "ws-1",
}

beforeEach(() => {
	ctcReview.mockReset()
	selectRows = []
})

describe("CTC Qredit charge (RON-238)", () => {
	it("is exactly 1 Qredit, debited from the ENP", () => {
		expect(buildCtcRequestTokenDebits("enp-1")).toEqual([
			{ userId: "enp-1", entryType: "session_fee", amountTokens: 1 },
		])
		expect(ctcRequestTokenChargeEstimate().totalTokens).toBe(1)
	})

	it("charges the ENP 1 Qredit when the CTC quote is paid (no 2-signer floor)", async () => {
		const { internals } = makeService()
		ctcReview.mockResolvedValue({ id: "rev-ctc", ctcStage: "approved_awaiting_payment" })
		const computed = await internals.computeQuotePaidSessionChargeInputs("apt-ctc", ctcQuoteShell)
		expect(computed.certifiedTrueCopy).toBe(true)
		expect(computed.debits).toEqual([
			{ userId: "enp-1", entryType: "session_fee", amountTokens: 1 },
		])
		expect(computed.summary.totalTokens).toBe(1)
	})

	it("keeps the signer-floor charge for a regular quote", async () => {
		const { internals } = makeService()
		ctcReview.mockResolvedValue(null)
		const computed = await internals.computeQuotePaidSessionChargeInputs("apt-1", ctcQuoteShell)
		expect(computed.summary.totalTokens).toBe(2)
	})

	it("requires 1 Qredit before the ENP sends a CTC quote", async () => {
		await expect(
			makeService(1).svc.assertSufficientSessionQredits({
				...balanceCheck,
				certifiedTrueCopy: true,
			})
		).resolves.toBeUndefined()
		await expect(
			makeService(0).svc.assertSufficientSessionQredits({
				...balanceCheck,
				certifiedTrueCopy: true,
			})
		).rejects.toThrow(/at least 1 Qredit for this session/)
		// Without the CTC flag the same request still needs the 2-signer floor.
		await expect(makeService(1).svc.assertSufficientSessionQredits(balanceCheck)).rejects.toThrow(
			/at least 2 Qredits/
		)
	})

	it("adds no platform fee when the principal pays a CTC quote from wallet credit", async () => {
		const { internals } = makeService()
		selectRows = [ctcQuoteShell]
		ctcReview.mockResolvedValue({ id: "rev-ctc", ctcStage: "approved_awaiting_payment" })
		await expect(internals.resolveQuoteTotalPhp("apt-ctc")).resolves.toBe(300)
		ctcReview.mockResolvedValue(null)
		await expect(internals.resolveQuoteTotalPhp("apt-1")).resolves.toBe(400)
	})
})
