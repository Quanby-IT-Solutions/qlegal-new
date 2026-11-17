import { db } from "@/common/database/database.client"
import { qlegalSessionFallback } from "@/common/session/qlegal-session.types"
import { ENP_CANNOT_NOTARIZE_MESSAGE } from "@/modules/v1/appointments/lib/assert-enp-can-notarize"
import { NOTARIZATION_UNAVAILABLE_MESSAGE } from "@/modules/v1/auth-profile/lib/assert-notarization-not-frozen"

import { DocumentReviewRequestsService } from "./document-review-requests.service"

const queue: unknown[][] = []

jest.mock("@/config/env.config", () => ({
	env: new Proxy({}, { get: () => undefined }),
	publicAppUrl: () => "http://localhost:3000",
	privacyPolicyUrl: () => "http://localhost:3000/privacy-policy",
	termsUrl: () => "http://localhost:3000/terms-of-use",
}))
jest.mock("@/common/database/database.client", () => {
	/** Every `select()` chain answers with the next queued rows, via `.limit()` or a bare await. */
	const chain = (): unknown => {
		const rows = queue.shift() ?? []
		const self: Record<string, unknown> = {}
		for (const m of ["from", "innerJoin", "leftJoin", "where", "orderBy"]) self[m] = () => self
		self.limit = () => Promise.resolve(rows)
		self.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
			Promise.resolve(rows).then(ok, ko)
		return self
	}
	return { db: { select: jest.fn(() => chain()) } }
})

const REACHED = new Error("past the ENP checks")

function review(overrides: Record<string, unknown> = {}) {
	return {
		id: "drr-1",
		clientUserId: "client-1",
		enpUserId: "enp-1",
		status: "quote_sent",
		appointmentPurpose: "notarization",
		quoteExpiresAt: null,
		...overrides,
	}
}

function setup() {
	const service = Object.create(
		DocumentReviewRequestsService.prototype
	) as DocumentReviewRequestsService
	const stampHybridSetupConfirmed = jest.fn()
	Object.assign(service, {
		checkHybridSetupConfirmed: jest.fn().mockReturnValue(true),
		stampHybridSetupConfirmed,
		syncHybridQuotePayment: jest.fn(),
		// The first step after the ENP checks: stop here, nothing else is under test.
		loadOrderedReviewFiles: jest.fn().mockRejectedValue(REACHED),
	})
	return { service, stampHybridSetupConfirmed }
}

const client = qlegalSessionFallback({ userId: "client-1", role: "client" })
const accept = (service: DocumentReviewRequestsService) =>
	service.acceptQuote(client, { id: "drr-1" } as never)

describe("document review acceptQuote: live ENP check + freeze (T-007 review)", () => {
	beforeEach(() => {
		queue.length = 0
		jest.clearAllMocks()
	})

	it.each(["revoked", "pending"])(
		"refuses a notarization quote whose ENP is %s, before any side effect",
		async status => {
			queue.push([review()], [{ status }])
			const { service, stampHybridSetupConfirmed } = setup()
			await expect(accept(service)).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: NOTARIZATION_UNAVAILABLE_MESSAGE,
			})
			expect(stampHybridSetupConfirmed).not.toHaveBeenCalled()
		}
	)

	it("refuses an approved certificate that no longer makes an ENP (live check)", async () => {
		queue.push(
			[review()],
			[{ status: "approved" }],
			[{ certificateStatus: "certified", kind: "lawyer" }]
		)
		const { service, stampHybridSetupConfirmed } = setup()
		await expect(accept(service)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
		expect(stampHybridSetupConfirmed).not.toHaveBeenCalled()
	})

	it("accepts for an ENP who can notarize right now", async () => {
		queue.push(
			[review()],
			[{ status: "approved" }],
			[{ certificateStatus: "certified", kind: "enp" }]
		)
		const { service, stampHybridSetupConfirmed } = setup()
		await expect(accept(service)).rejects.toBe(REACHED)
		expect(stampHybridSetupConfirmed).toHaveBeenCalledWith("drr-1")
	})

	it("leaves a consultation quote alone", async () => {
		queue.push([review({ appointmentPurpose: "consultation" })])
		const { service } = setup()
		await expect(accept(service)).rejects.toBe(REACHED)
		expect(db.select).toHaveBeenCalledTimes(1)
	})
})
