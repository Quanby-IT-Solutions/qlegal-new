import { CTC_STAGE_LABELS, type CtcStage } from "@repo/contracts"

import { ctcShouldRelease, ctcStageAllowsCertification } from "./ctc-certification"
import { ctcQuoteBlockedMessage, isCtcDecisionOpen } from "./ctc-decision"
import { isBlankUploadCtc } from "./ctc-request-letter"

jest.mock("@/common/database/database.client", () => ({ db: { select: jest.fn() } }))

/**
 * RON-124 — the whole Certified True Copy lifecycle, stage by stage, through every gate the
 * backend applies. Each stage answers: can the ENP decide, can a fee be quoted, can the copy be
 * certified, and does a seal release it.
 */
type Gates = { decide: boolean; quote: boolean; certify: boolean; releaseOnSeal: boolean }

function gatesAt(stage: CtcStage, status: string): Gates {
	return {
		decide: isCtcDecisionOpen({
			ctcStage: stage,
			ctcDecision:
				stage === "received" || stage === "under_review"
					? null
					: stage === "denied"
						? "denied"
						: "approved",
		}),
		quote: ctcQuoteBlockedMessage({ ctcStage: stage, status: status as never }) === null,
		certify: ctcStageAllowsCertification(stage),
		releaseOnSeal: ctcShouldRelease({ ctcStage: stage, notarizationComplete: true }),
	}
}

describe("RON-124 Certified True Copy lifecycle", () => {
	it("starts only from a notarized record, never a blank upload", () => {
		expect(isBlankUploadCtc([{ notarizationType: "copy_certification" }])).toBe(true)
	})

	it("approve, then quote, then confirm payment, then certify and release", () => {
		const path: Array<[CtcStage, string, Gates]> = [
			["received", "pending", { decide: true, quote: false, certify: false, releaseOnSeal: false }],
			[
				"under_review",
				"pending",
				{ decide: true, quote: false, certify: false, releaseOnSeal: false },
			],
			[
				"approved_awaiting_payment",
				"pending",
				{ decide: false, quote: true, certify: false, releaseOnSeal: false },
			],
			[
				"approved_awaiting_payment",
				"quote_sent",
				{ decide: false, quote: true, certify: false, releaseOnSeal: false },
			],
			[
				"paid_ready",
				"approved",
				{ decide: false, quote: false, certify: true, releaseOnSeal: true },
			],
			[
				"certified_released",
				"approved",
				{ decide: false, quote: false, certify: false, releaseOnSeal: false },
			],
		]
		for (const [stage, status, expected] of path) {
			expect({ stage, status, ...gatesAt(stage, status) }).toEqual({ stage, status, ...expected })
		}
	})

	it("ends a denied request: no quote, no payment, no certification, nothing released", () => {
		expect(gatesAt("denied", "rejected")).toEqual({
			decide: false,
			quote: false,
			certify: false,
			releaseOnSeal: false,
		})
	})

	it("uses the six official status labels, plus Cancelled for a non-denial close (RON-149)", () => {
		expect(Object.values(CTC_STAGE_LABELS)).toEqual([
			"Received",
			"Under Review",
			"Approved (Awaiting Payment)",
			"Denied",
			"Paid / Ready for Certification",
			"Certified / Released",
			"Cancelled",
		])
	})
})
