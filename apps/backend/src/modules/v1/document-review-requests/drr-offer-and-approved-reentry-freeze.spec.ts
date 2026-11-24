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
		for (const m of ["from", "innerJoin", "leftJoin", "where", "orderBy", "set"]) {
			self[m] = () => self
		}
		self.limit = () => Promise.resolve(rows)
		self.returning = () => Promise.resolve(rows)
		self.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) =>
			Promise.resolve(rows).then(ok, ko)
		return self
	}
	return { db: { select: jest.fn(() => chain()), update: jest.fn(() => chain()) } }
})

const REACHED = new Error("past the ENP checks")

function review(overrides: Record<string, unknown> = {}) {
	return {
		id: "drr-1",
		clientUserId: "client-1",
		enpUserId: null,
		status: "open",
		appointmentPurpose: "notarization",
		quoteExpiresAt: null,
		...overrides,
	}
}
const offer = { id: "offer-1", reviewRequestId: "drr-1", enpUserId: "enp-2", status: "active" }

function setup() {
	const service = Object.create(
		DocumentReviewRequestsService.prototype
	) as DocumentReviewRequestsService
	const buildEnpSessionContext = jest.fn().mockRejectedValue(REACHED)
	const ensureInstantScheduleOnApprovedQuote = jest.fn().mockRejectedValue(REACHED)
	Object.assign(service, {
		checkHybridSetupConfirmed: jest.fn().mockReturnValue(false),
		// The first step after the claim (offer path) / the first write (approved re-entry).
		buildEnpSessionContext,
		ensureInstantScheduleOnApprovedQuote,
	})
	return { service, buildEnpSessionContext, ensureInstantScheduleOnApprovedQuote }
}

const client = qlegalSessionFallback({ userId: "client-1", role: "client" })

describe("document review offers: the offering ENP is checked before the claim (T-007 re-review)", () => {
	beforeEach(() => {
		queue.length = 0
		jest.clearAllMocks()
	})

	const paths = {
		acceptQuote: (service: DocumentReviewRequestsService) =>
			service.acceptQuote(client, { id: "drr-1", offerId: "offer-1" } as never),
		selectOffer: (service: DocumentReviewRequestsService) =>
			service.selectOffer(client, { id: "drr-1", offerId: "offer-1" } as never),
	}

	describe.each(Object.keys(paths) as (keyof typeof paths)[])("%s", path => {
		it.each(["revoked", "pending"])(
			"refuses an offer from a %s ENP without claiming the review",
			async status => {
				queue.push([review()], [offer], [{ status }])
				const { service, buildEnpSessionContext } = setup()
				await expect(paths[path](service)).rejects.toMatchObject({
					code: "FORBIDDEN",
					message: NOTARIZATION_UNAVAILABLE_MESSAGE,
				})
				expect(db.update).not.toHaveBeenCalled()
				expect(buildEnpSessionContext).not.toHaveBeenCalled()
			}
		)

		it("refuses an offering ENP who can no longer notarize (live check), without claiming", async () => {
			queue.push(
				[review()],
				[offer],
				[{ status: "approved" }],
				[{ certificateStatus: "certified", kind: "lawyer" }]
			)
			const { service } = setup()
			await expect(paths[path](service)).rejects.toMatchObject({
				code: "BAD_REQUEST",
				message: ENP_CANNOT_NOTARIZE_MESSAGE,
			})
			expect(db.update).not.toHaveBeenCalled()
		})

		it("claims for an ENP who can notarize right now", async () => {
			queue.push(
				[review()],
				[offer],
				[{ status: "approved" }],
				[{ certificateStatus: "certified", kind: "enp" }],
				[review({ enpUserId: "enp-2", status: "pending" })]
			)
			const { service, buildEnpSessionContext } = setup()
			await expect(paths[path](service)).rejects.toBe(REACHED)
			expect(db.update).toHaveBeenCalledTimes(1)
			expect(buildEnpSessionContext).toHaveBeenCalledWith("enp-2")
		})

		it("leaves a consultation offer alone", async () => {
			queue.push(
				[review({ appointmentPurpose: "consultation" })],
				[offer],
				[review({ enpUserId: "enp-2", status: "pending" })]
			)
			const { service } = setup()
			await expect(paths[path](service)).rejects.toBe(REACHED)
			expect(db.update).toHaveBeenCalledTimes(1)
		})
	})
})

describe("document review acceptQuote: approved re-entry is checked too (T-007 re-review)", () => {
	beforeEach(() => {
		queue.length = 0
		jest.clearAllMocks()
	})

	const reenter = (service: DocumentReviewRequestsService) =>
		service.acceptQuote(client, { id: "drr-1" } as never)
	const approved = (overrides: Record<string, unknown> = {}) =>
		review({ status: "approved", enpUserId: "enp-1", ...overrides })

	it.each(["revoked", "pending"])(
		"refuses a notarial re-entry whose ENP is %s before scheduling or QuickSign",
		async status => {
			queue.push([approved()], [{ status }])
			const { service, ensureInstantScheduleOnApprovedQuote } = setup()
			await expect(reenter(service)).rejects.toMatchObject({
				code: "FORBIDDEN",
				message: NOTARIZATION_UNAVAILABLE_MESSAGE,
			})
			expect(ensureInstantScheduleOnApprovedQuote).not.toHaveBeenCalled()
			expect(db.update).not.toHaveBeenCalled()
		}
	)

	it("refuses a re-entry when the ENP can no longer notarize (live check)", async () => {
		queue.push(
			[approved()],
			[{ status: "approved" }],
			[{ certificateStatus: "certified", kind: "lawyer" }]
		)
		const { service, ensureInstantScheduleOnApprovedQuote } = setup()
		await expect(reenter(service)).rejects.toMatchObject({
			code: "BAD_REQUEST",
			message: ENP_CANNOT_NOTARIZE_MESSAGE,
		})
		expect(ensureInstantScheduleOnApprovedQuote).not.toHaveBeenCalled()
	})

	it("continues for an ENP who can notarize, and for a consultation", async () => {
		queue.push(
			[approved()],
			[{ status: "approved" }],
			[{ certificateStatus: "certified", kind: "enp" }]
		)
		const first = setup()
		await expect(reenter(first.service)).rejects.toBe(REACHED)
		expect(first.ensureInstantScheduleOnApprovedQuote).toHaveBeenCalledTimes(1)

		queue.length = 0
		jest.clearAllMocks()
		queue.push([approved({ appointmentPurpose: "consultation" })])
		const second = setup()
		await expect(reenter(second.service)).rejects.toBe(REACHED)
		expect(db.select).toHaveBeenCalledTimes(1)
	})
})
