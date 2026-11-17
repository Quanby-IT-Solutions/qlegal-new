import { DocumentReviewRequestsService } from "./document-review-requests.service"

/**
 * A certified lawyer (commission certificate not approved) accepting (claiming) an open
 * document review. The real `claim` and the real commission check run; the check reads the
 * lawyer's profile row from the stubbed db. The test stops at the Qredits check, the first
 * step after the gate.
 */

const PAST_GATE = "PAST_GATE"
const COMMISSION_NOT_APPROVED =
	"Upload your ENP Commission Certificate and wait for Superadmin approval before notarizing."

const state: { limits: unknown[][]; lists: unknown[][] } = { limits: [], lists: [] }

function selectChain() {
	const node: Record<string, unknown> = {}
	node.from = jest.fn(() => node)
	node.innerJoin = jest.fn(() => node)
	node.leftJoin = jest.fn(() => node)
	node.where = jest.fn(() => node)
	node.orderBy = jest.fn(() => node)
	node.limit = jest.fn(async () => state.limits.shift() ?? [])
	// A select awaited without `.limit()` (the review's file rows).
	node.then = (resolve: (rows: unknown[]) => unknown) => resolve(state.lists.shift() ?? [])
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
		insert: jest.fn(),
		update: jest.fn(),
		delete: jest.fn(),
	},
}))

jest.mock("@/modules/v1/sub-orgs/lib/firm-scope", () => ({
	...jest.requireActual("@/modules/v1/sub-orgs/lib/firm-scope"),
	firmSubOrgIdForClientUser: jest.fn(async () => null),
	firmSubOrgIdForEnpUser: jest.fn(async () => null),
}))

const LAWYER_ID = "lawyer-1"
const lawyerCtx = {
	userId: LAWYER_ID,
	role: "enp",
	activeContext: "personal",
	activeSubOrgId: null,
} as never

const LAWYER_PROFILE = {
	commissionCertificateStatus: "none",
	certificateStatus: "certified",
	rollNo: "ROLL-123",
	npnCommissionNo: "NPN-123",
	commissionValidUntil: new Date("2028-01-01T00:00:00.000Z"),
	scCommissionStatus: "active",
}

function openReview(purpose: "consultation" | "notarization") {
	return {
		clientUserId: "client-1",
		workspaceSubOrgId: null,
		sessionMode: "remote",
		appointmentPurpose: purpose,
		expectedSessionSignerCount: 2,
		sessionSignerRoles: null,
		clientRecordingRequested: false,
		enpRecordingRequested: false,
		uploadLimitMb: null,
	}
}

function reviews() {
	const instance = Object.create(
		DocumentReviewRequestsService.prototype
	) as DocumentReviewRequestsService
	const qredits = jest.fn(async () => {
		throw new Error(PAST_GATE)
	})
	const self = instance as unknown as Record<string, unknown>
	self.userIsCertifiedEnp = jest.fn(async () => true)
	self.tokens = { assertSufficientSessionQredits: qredits }
	return { instance, qredits }
}

async function failure(promise: Promise<unknown>) {
	try {
		await promise
	} catch (error) {
		return error as { code?: string; message?: string }
	}
	throw new Error("expected a rejection")
}

beforeEach(() => {
	state.limits = []
	state.lists = []
})

describe("document review claim (accept) by a certified non-ENP lawyer", () => {
	it("accepts an open consultation review: the commission check never runs", async () => {
		state.limits = [[openReview("consultation")], [LAWYER_PROFILE]]
		const { instance, qredits } = reviews()
		const error = await failure(instance.claim(lawyerCtx, "review-1"))
		expect(error).toMatchObject({ message: PAST_GATE })
		expect(qredits).toHaveBeenCalledWith(
			expect.objectContaining({ enpUserId: LAWYER_ID, appointmentPurpose: "consultation" })
		)
		// The profile row is left unread: nothing asked about the commission.
		expect(state.limits).toEqual([[LAWYER_PROFILE]])
	})

	it("is refused on an open notarization review, before the Qredits check", async () => {
		state.limits = [[openReview("notarization")], [LAWYER_PROFILE]]
		const { instance, qredits } = reviews()
		const error = await failure(instance.claim(lawyerCtx, "review-2"))
		expect(error).toMatchObject({ code: "FORBIDDEN", message: COMMISSION_NOT_APPROVED })
		expect(qredits).not.toHaveBeenCalled()
	})
})
