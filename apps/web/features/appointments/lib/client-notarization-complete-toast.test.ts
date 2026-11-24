import { describe, expect, it } from "vitest"

import type { RenNotarizedPdfGateDoc } from "@/features/appointments/lib/ren-end-session-notarized-pdf-gate"

import {
	CLIENT_NOTARIZATION_COMPLETE_TOAST_TITLE,
	clientNotarizationCompleteStorageKey,
	clientNotarizationCompleteToastCopy,
	clientNotarizationCompleteToastId,
	clientSessionNotarizationState,
	readClientNotarizationCompleteToastSeen,
	shouldNotifyClientNotarizationComplete,
	writeClientNotarizationCompleteToastSeen,
} from "./client-notarization-complete-toast"

function doc(
	patch: Partial<RenNotarizedPdfGateDoc> & {
		signers?: RenNotarizedPdfGateDoc["signers"]
	} = {}
): RenNotarizedPdfGateDoc {
	return {
		fileObjectId: "doc-1",
		attachmentHasDoconchainProject: true,
		signers: {
			completed: true,
			totalCount: 2,
			signedCount: 2,
			notarizedStoredInDb: true,
			signingMode: "live",
			...((patch.signers ?? {}) as object),
		},
		...patch,
		...(patch.signers === null ? { signers: null } : {}),
	}
}

describe("clientNotarizationCompleteToastCopy", () => {
	it("uses the completion title and points the client at this session or Transactions", () => {
		const copy = clientNotarizationCompleteToastCopy(1)
		expect(copy.title).toBe(CLIENT_NOTARIZATION_COMPLETE_TOAST_TITLE)
		expect(copy.description).toBe(
			"Your document has been notarized. You can view and download it in this session or from Transactions."
		)
		expect(copy.actionLabel).toBe("View Transactions")
		expect(clientNotarizationCompleteToastCopy(2).description).toContain("documents have been notarized")
		expect(clientNotarizationCompleteToastId("apt-1")).toBe("notarization-complete-apt-1")
	})
})

describe("clientSessionNotarizationState", () => {
	it("stays unknown until attachments and signer rows are loaded", () => {
		expect(clientSessionNotarizationState([])).toBe("unknown")
		expect(clientSessionNotarizationState([doc({ signers: null })])).toBe("unknown")
	})

	it("is incomplete until every document is signed and the sealed PDF is stored", () => {
		expect(
			clientSessionNotarizationState([
				doc({ signers: { completed: true, signedCount: 2, totalCount: 2, notarizedStoredInDb: false } }),
			])
		).toBe("incomplete")
		expect(
			clientSessionNotarizationState([
				doc(),
				doc({
					fileObjectId: "doc-2",
					signers: { completed: false, signedCount: 1, totalCount: 2, notarizedStoredInDb: false },
				}),
			])
		).toBe("incomplete")
	})

	it("is complete when every document is signed and sealed", () => {
		expect(clientSessionNotarizationState([doc(), doc({ fileObjectId: "doc-2" })])).toBe("complete")
	})

	it("is complete for a pre-signed document that does not expect a sealed PDF", () => {
		expect(
			clientSessionNotarizationState([
				doc({
					signingMode: "pre_signed",
					attachmentHasDoconchainProject: false,
					signers: {
						completed: true,
						signedCount: 2,
						totalCount: 2,
						notarizedStoredInDb: false,
						signingMode: "pre_signed",
					},
				}),
			])
		).toBe("complete")
	})
})

describe("shouldNotifyClientNotarizationComplete", () => {
	it("does not toast on the first observation of an already-complete session", () => {
		expect(
			shouldNotifyClientNotarizationComplete({
				previous: "unknown",
				current: "complete",
				alreadyNotified: false,
			})
		).toEqual({ notify: false, nextPrevious: "complete", markNotified: true })
	})

	it("toasts once when the session transitions from incomplete to complete", () => {
		expect(
			shouldNotifyClientNotarizationComplete({
				previous: "incomplete",
				current: "complete",
				alreadyNotified: false,
			})
		).toEqual({ notify: true, nextPrevious: "complete", markNotified: true })
	})

	it("does not toast again after the session was already marked notified", () => {
		expect(
			shouldNotifyClientNotarizationComplete({
				previous: "incomplete",
				current: "complete",
				alreadyNotified: true,
			})
		).toEqual({ notify: false, nextPrevious: "complete", markNotified: false })
	})

	it("ignores unknown snapshots and stays incomplete without notifying", () => {
		expect(
			shouldNotifyClientNotarizationComplete({
				previous: "incomplete",
				current: "unknown",
				alreadyNotified: false,
			})
		).toEqual({ notify: false, nextPrevious: "incomplete", markNotified: false })
		expect(
			shouldNotifyClientNotarizationComplete({
				previous: "unknown",
				current: "incomplete",
				alreadyNotified: false,
			})
		).toEqual({ notify: false, nextPrevious: "incomplete", markNotified: false })
	})
})

describe("client notarization complete toast storage", () => {
	it("records and reads the per-session seen flag", () => {
		const memory = new Map<string, string>()
		const storage = {
			getItem: (key: string) => memory.get(key) ?? null,
			setItem: (key: string, value: string) => {
				memory.set(key, value)
			},
		}
		expect(readClientNotarizationCompleteToastSeen("apt-9", storage)).toBe(false)
		writeClientNotarizationCompleteToastSeen("apt-9", storage)
		expect(memory.get(clientNotarizationCompleteStorageKey("apt-9"))).toBe("1")
		expect(readClientNotarizationCompleteToastSeen("apt-9", storage)).toBe(true)
		expect(readClientNotarizationCompleteToastSeen("apt-other", storage)).toBe(false)
	})
})
