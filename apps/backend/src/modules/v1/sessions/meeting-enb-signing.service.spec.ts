import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("MeetingEnbSigningService mixed live + pre-signed ENB", () => {
	it("does not early-complete DocOnChain ENB while pre-signed pad rows are still pending", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("private async maybeCompleteSigning(")
		const end = source.indexOf("async finalizeDoconchainIenAfterEnpSeal(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/filterPendingThatNeedEnbPad/)
		expect(method).toMatch(/canEarlyCompleteDoconchainEnb/)
		expect(method).toMatch(/hasMissingEnbCoverageForSealedDocuments/)
		expect(method).toMatch(/pre-signed pad row\(s\) pending/)
		// Must not mark completed solely because any live DocOnChain doc exists.
		expect(method).not.toMatch(
			/if \(usesDoconchainEnb && docsCompleteIncludingNotary\) \{\s*const now = new Date\(\)/
		)
	})

	it("requires notary-complete docs and per-sealed-doc ENB coverage before fully complete", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("private async isEnbSigningFullyComplete(")
		const end = source.indexOf("private async hasMissingEnbCoverageForSealedDocuments(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/includeNotary:\s*true/)
		expect(method).toMatch(/hasMissingEnbCoverageForSealedDocuments\(apt\)/)
	})

	it("blocks canEndSession when completed status still has pad-needed pending rows", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("private async buildStatus(")
		const end = source.indexOf("private async pendingEntriesRequirePresence(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/padNeededPending/)
		expect(method).toMatch(/padNeededPending\.length === 0/)
	})

	it("reopens false completed ENB before pad sign and always notifies pad-needed after sign", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async signEntry(")
		const end = source.indexOf("async syncProgressiveEnbAfterDocumentSigning(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/ensureEnbSigningStillOpen\(apt\)/)
		expect(method).toMatch(/notifyEnbSignersForCurrentTurn\(freshApt \?\? apt\)/)
		expect(method).not.toMatch(/if \(!usesDoconchainEnb\) \{\s*try \{\s*await this\.notifyEnbSignersForCurrentTurn/)
	})

	it("reopens false completed ENB before end-session assert", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async assertReadyToEndSession(")
		const end = source.indexOf("async startEnbSigning(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/ensureEnbSigningStillOpen\(row\)/)
	})

	it("ensures invited pre-signed parties are on MSR before creating ENB pad rows", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("private async createSignatureRequests(")
		const end = source.indexOf("private async maybeCompleteSigning(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/ensurePresignedInvitedPartiesAsMeetingSigners/)
		expect(method).toMatch(/isPreSignedMeetingDocument/)
	})
})
