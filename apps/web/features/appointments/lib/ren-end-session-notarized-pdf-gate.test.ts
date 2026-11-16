import { describe, expect, it } from "vitest"

import {
	documentAwaitingNotarizedPdfView,
	documentExpectsNotarizedPdf,
	documentNotarizedPdfFetchable,
	renEndSessionNotarizedPdfGate,
	type RenNotarizedPdfGateDoc,
} from "./ren-end-session-notarized-pdf-gate"

function liveDoc(overrides: Partial<RenNotarizedPdfGateDoc> = {}): RenNotarizedPdfGateDoc {
	return {
		fileObjectId: "file-1",
		signingMode: "live",
		attachmentHasDoconchainProject: true,
		signers: {
			completed: true,
			doconchainProjectUuid: "proj-1",
			notarizedStoredInDb: true,
			signingMode: "live",
		},
		prefetchReady: true,
		...overrides,
	}
}

describe("renEndSessionNotarizedPdfGate", () => {
	it("does not block when no documents expect a notarized PDF yet", () => {
		expect(
			renEndSessionNotarizedPdfGate([
				{
					fileObjectId: "a",
					attachmentHasDoconchainProject: true,
					signers: { completed: false, doconchainProjectUuid: "p" },
				},
			])
		).toEqual({ blocked: false, awaitingCount: 0 })
	})

	it("blocks while a completed live document is still storing the sealed PDF", () => {
		const doc = liveDoc({
			signers: {
				completed: true,
				doconchainProjectUuid: "proj-1",
				notarizedStoredInDb: false,
				signingMode: "live",
			},
			prefetchReady: false,
		})
		expect(documentExpectsNotarizedPdf(doc)).toBe(true)
		expect(documentNotarizedPdfFetchable(doc)).toBe(false)
		expect(documentAwaitingNotarizedPdfView(doc)).toBe(true)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({ blocked: true, awaitingCount: 1 })
	})

	it("blocks while sealed bytes are stored but not yet viewable", () => {
		const doc = liveDoc({ prefetchReady: false })
		expect(documentNotarizedPdfFetchable(doc)).toBe(true)
		expect(documentAwaitingNotarizedPdfView(doc)).toBe(true)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({ blocked: true, awaitingCount: 1 })
	})

	it("does not block once the notarized PDF is viewable", () => {
		expect(renEndSessionNotarizedPdfGate([liveDoc({ prefetchReady: true })])).toEqual({
			blocked: false,
			awaitingCount: 0,
		})
	})

	it("does not keep End Session blocked after a hard prefetch error", () => {
		const doc = liveDoc({
			prefetchReady: false,
			prefetchError: "Could not load the notarized PDF.",
		})
		expect(documentAwaitingNotarizedPdfView(doc)).toBe(false)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({ blocked: false, awaitingCount: 0 })
	})

	it("counts only documents still waiting in a mixed set", () => {
		const ready = liveDoc({ fileObjectId: "ready", prefetchReady: true })
		const waiting = liveDoc({
			fileObjectId: "waiting",
			prefetchReady: false,
		})
		const unsigned = {
			fileObjectId: "unsigned",
			attachmentHasDoconchainProject: true,
			signers: { completed: false, doconchainProjectUuid: "p" },
		} satisfies RenNotarizedPdfGateDoc
		expect(renEndSessionNotarizedPdfGate([ready, waiting, unsigned])).toEqual({
			blocked: true,
			awaitingCount: 1,
		})
	})

	it("expects a notarized PDF for completed pre-signed qsign without a DocOnChain uuid", () => {
		const doc = {
			fileObjectId: "qs-1",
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
		} satisfies RenNotarizedPdfGateDoc
		expect(documentExpectsNotarizedPdf(doc)).toBe(true)
		expect(documentNotarizedPdfFetchable(doc)).toBe(true)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({ blocked: false, awaitingCount: 0 })
	})

	it("blocks live qsign until notarizedPdfReady when sealed bytes are not stored yet", () => {
		const doc = liveDoc({
			attachmentHasDoconchainProject: false,
			signers: {
				completed: true,
				signingMode: "live",
				signingProvider: "qsign",
				doconchainProjectUuid: null,
				notarizedStoredInDb: false,
				notarizedPdfReady: false,
			},
			prefetchReady: false,
		})
		expect(documentExpectsNotarizedPdf(doc)).toBe(true)
		expect(documentNotarizedPdfFetchable(doc)).toBe(false)
		expect(renEndSessionNotarizedPdfGate([doc])).toEqual({ blocked: true, awaitingCount: 1 })
	})
})
