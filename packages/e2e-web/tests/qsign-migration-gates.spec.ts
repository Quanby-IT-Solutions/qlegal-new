/**
 * Node-side Playwright suite for qsign migration gates.
 * These cover the same decision tables the Docs / End Session UI uses, without
 * needing LiveKit or a seeded meeting.
 */
import { expect, test } from "@playwright/test"

import {
	documentAwaitingNotarizedPdfView,
	documentExpectsNotarizedPdf,
	documentHasSigningProjectForNotarizedPdf,
	documentNotarizedPdfFetchable,
	renEndSessionNotarizedPdfGate,
	type RenNotarizedPdfGateDoc,
} from "../../../apps/web/features/appointments/lib/ren-end-session-notarized-pdf-gate"
import {
	hasQuicksignSigningProject,
	isQuicksignPlotReady,
} from "../../../apps/web/features/quicksign/lib/quicksign-plot-ready"

function preSignedQsign(overrides: Partial<RenNotarizedPdfGateDoc> = {}): RenNotarizedPdfGateDoc {
	return {
		fileObjectId: "file-presigned",
		signingMode: "pre_signed",
		attachmentHasDoconchainProject: false,
		attachmentHasQsignProject: true,
		signers: {
			completed: true,
			signingMode: "pre_signed",
			signingProvider: "qsign",
			doconchainProjectUuid: null,
			notarizedPdfReady: true,
			notarizedStoredInDb: true,
		},
		prefetchReady: true,
		...overrides,
	}
}

test.describe("qsign migration gates", () => {
	test("treats qsign as an initiated signing project without DocOnChain UUID", () => {
		expect(
			hasQuicksignSigningProject({
				signingProvider: "qsign",
				doconchainProjectUuid: null,
			})
		).toBe(true)
		expect(
			isQuicksignPlotReady({
				signingProvider: "qsign",
				doconchainProjectUuid: null,
				status: "pending_signatures",
			})
		).toBe(true)
		expect(
			hasQuicksignSigningProject({
				signingProvider: null,
				doconchainProjectUuid: null,
			})
		).toBe(false)
	})

	test("End Session expects sealed PDF for completed pre-signed qsign", () => {
		const doc = preSignedQsign()
		expect(documentHasSigningProjectForNotarizedPdf(doc)).toBe(true)
		expect(documentExpectsNotarizedPdf(doc)).toBe(true)
		expect(documentNotarizedPdfFetchable(doc)).toBe(true)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({
			blocked: false,
			awaitingCount: 0,
		})
	})

	test("End Session does not expect sealed PDF for archive-only pre-signed", () => {
		const doc = preSignedQsign({
			attachmentHasQsignProject: false,
			signers: {
				completed: true,
				signingMode: "pre_signed",
				signingProvider: null,
				doconchainProjectUuid: null,
				notarizedPdfReady: false,
				notarizedStoredInDb: false,
			},
		})
		expect(documentHasSigningProjectForNotarizedPdf(doc)).toBe(false)
		expect(documentExpectsNotarizedPdf(doc)).toBe(false)
		expect(renEndSessionNotarizedPdfGate([doc]).blocked).toBe(false)
	})

	test("End Session blocks live qsign until sealed bytes are ready", () => {
		const doc: RenNotarizedPdfGateDoc = {
			fileObjectId: "live-qsign",
			signingMode: "live",
			attachmentHasDoconchainProject: false,
			attachmentHasQsignProject: true,
			signers: {
				completed: true,
				signingMode: "live",
				signingProvider: "qsign",
				doconchainProjectUuid: null,
				notarizedStoredInDb: false,
				notarizedPdfReady: false,
			},
			prefetchReady: false,
		}
		expect(documentExpectsNotarizedPdf(doc)).toBe(true)
		expect(documentNotarizedPdfFetchable(doc)).toBe(false)
		expect(documentAwaitingNotarizedPdfView(doc)).toBe(true)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({
			blocked: true,
			awaitingCount: 1,
		})
	})

	test("mixed Docs tab: only waiting sealed PDFs block End Session", () => {
		const ready = preSignedQsign({ fileObjectId: "ready" })
		const waiting = preSignedQsign({
			fileObjectId: "waiting",
			prefetchReady: false,
			signers: {
				completed: true,
				signingMode: "pre_signed",
				signingProvider: "qsign",
				doconchainProjectUuid: null,
				notarizedPdfReady: true,
				notarizedStoredInDb: true,
			},
		})
		expect(renEndSessionNotarizedPdfGate([ready, waiting])).toEqual({
			blocked: true,
			awaitingCount: 1,
		})
	})
})
