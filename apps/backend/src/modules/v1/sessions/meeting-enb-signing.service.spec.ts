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

	it("does not false-complete ENB when notarizable docs or registry acts exist without MSRs", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("private async maybeCompleteSigning(")
		const end = source.indexOf("async finalizeDoconchainIenAfterEnpSeal(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/resolveNotarizableMeetingDocumentIds\(apt, apt\.enpUserId\)/)
		expect(method).toMatch(/if \(notarizableIds\.length > 0\) return/)
		expect(method).toMatch(/registryActs\.appointmentId/)
		expect(method).toMatch(/if \(act\) return/)
		expect(method).toMatch(/reset premature active for appointment/)
		expect(method).toMatch(/documents incomplete/)
	})

	it("resets false completed ENB to not_started instead of active when no ENB rows exist", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("private async ensureEnbSigningStillOpen(")
		const end = source.indexOf("private async resolveNotarizableMeetingDocumentIds(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/!enbRows\.length && !docsComplete/)
		expect(method).toMatch(/enbSigningStatus:\s*"not_started"/)
		expect(method).toMatch(/no ENB requests; documents incomplete/)
		expect(method).toMatch(/enbSigningStartedAt:\s*apt\.enbSigningStartedAt \?\? now/)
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
		// Live DocOnChain rows must not surface as pad prompts / pendingCount for UX.
		expect(method).toMatch(/filterPendingThatNeedEnbPad\(workingApt, myPending\)/)
		expect(method).toMatch(/ienLiveUsesDoconchainPrincipalSignature/)
		expect(method).toMatch(/padNeededPending\.length/)
		expect(method).toMatch(/const pendingCount = ienLiveUsesDoconchainPrincipalSignature/)
	})

	it("auto-opens and completes ENB for live DocOnChain once every document is sealed", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async syncProgressiveEnbAfterDocumentSigning(")
		const helperStart = source.indexOf("private async autoOpenAndCompleteLiveDoconchainEnbIfReady(")
		const autoRecordStart = source.indexOf(
			"async autoRecordDoconchainEnbSignaturesIfDocumentComplete("
		)
		expect(start).toBeGreaterThan(-1)
		expect(helperStart).toBeGreaterThan(start)
		expect(autoRecordStart).toBeGreaterThan(helperStart)
		const method = source.slice(start, helperStart)

		expect(method).toMatch(/liveDoconchainForThisDoc/)
		expect(method).toMatch(/shouldRecordDoconchainPrincipalSignature/)
		expect(method).toMatch(/if \(apt\.enbSigningStatus === "not_started"\) \{/)
		expect(method).toMatch(/autoOpenAndCompleteLiveDoconchainEnbIfReady/)
		expect(method).not.toMatch(/Progressive ENB skipped for live DocOnChain doc/)
		expect(source).toMatch(/progressiveEnbInflight/)

		const helper = source.slice(helperStart, autoRecordStart)
		expect(helper).toMatch(/includeNotary:\s*true/)
		expect(helper).toMatch(/retryDelaysMs/)
		expect(helper).toMatch(/autoRecordDoconchainEnbSignaturesIfDocumentComplete/)
		expect(helper).toMatch(/emitSigningUpdate/)
	})

	it("still opens progressive ENB for pre-signed documents (pad path)", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async syncProgressiveEnbAfterDocumentSigning(")
		const end = source.indexOf("private async autoOpenAndCompleteLiveDoconchainEnbIfReady(")
		const method = source.slice(start, end)

		// Pre-signed: shouldRecordDoconchainPrincipalSignature is false → falls through past the
		// live auto-open path into openingEnb / active / createSignatureRequests / notify.
		const liveGuardIdx = method.indexOf("liveDoconchainForThisDoc")
		const liveAutoOpenIdx = method.indexOf("autoOpenAndCompleteLiveDoconchainEnbIfReady")
		const openingIdx = method.indexOf('const openingEnb = apt.enbSigningStatus === "not_started"')
		const createAfterOpenIdx = method.indexOf(
			"await this.createSignatureRequests(apt.id, apt.clientUserId)",
			openingIdx
		)
		const notifyIdx = method.indexOf("notifyEnbSignersForCurrentTurn", openingIdx)

		expect(liveGuardIdx).toBeGreaterThan(-1)
		expect(liveAutoOpenIdx).toBeGreaterThan(liveGuardIdx)
		expect(openingIdx).toBeGreaterThan(liveAutoOpenIdx)
		expect(createAfterOpenIdx).toBeGreaterThan(openingIdx)
		expect(notifyIdx).toBeGreaterThan(createAfterOpenIdx)
		expect(method.slice(openingIdx)).toMatch(/enbSigningStatus:\s*"active"/)

		// Pre-signed exclusion is hard-coded in shouldRecordDoconchainPrincipalSignature.
		// Live qsign is included (parity with DocOnChain UUID path).
		const shouldRecord = source.slice(
			source.indexOf("private async shouldRecordDoconchainPrincipalSignature("),
			source.indexOf("private async appointmentUsesIenLiveDoconchainPrincipalSignature(")
		)
		expect(shouldRecord).toMatch(/isPreSignedMeetingDocument/)
		expect(shouldRecord).toMatch(/signingMode === "pre_signed"/)
		expect(shouldRecord).toMatch(/return false/)
		expect(shouldRecord).toMatch(/signingProvider === "qsign"/)
		expect(shouldRecord).toMatch(/documentUsesQsignLiveSigning/)
	})

	it("resolves qsign ceremony ink for ENB auto-record", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		expect(source).toMatch(/resolveQsignPrincipalSignatureDataUrl/)
		expect(source).toMatch(/qsignSignatureImageDataUrl/)
		expect(source).toMatch(/signingDocumentFields/)
		expect(source).toMatch(/documentUsesQsignLiveSigning/)
		const resolveQsign = source.slice(
			source.indexOf("private async resolveQsignPrincipalSignatureDataUrl("),
			source.indexOf("private async resolveDoconchainPrincipalSignatureDataUrl(")
		)
		expect(resolveQsign).toMatch(/signatureType/)
		expect(resolveQsign).toMatch(/qsignSignatureImageDataUrl/)
		const resolveEsign = source.slice(
			source.indexOf("private async resolveEsignPrincipalSignatureDataUrl("),
			source.indexOf("private async resolveQsignPrincipalSignatureDataUrl(")
		)
		expect(resolveEsign).toMatch(/signingProvider === "qsign"/)
		expect(resolveEsign).toMatch(/resolveQsignPrincipalSignatureDataUrl/)
		const padStart = source.indexOf("private async filterPendingThatNeedEnbPad<")
		expect(padStart).toBeGreaterThan(-1)
		const padFilter = source.slice(padStart, padStart + 1800)
		expect(padFilter).toMatch(/resolveQsignPrincipalSignatureDataUrl/)
		expect(padFilter).toMatch(/documentUsesQsignLiveSigning/)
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
		expect(method).not.toMatch(
			/if \(!usesDoconchainEnb\) \{\s*try \{\s*await this\.notifyEnbSignersForCurrentTurn/
		)
	})

	it("reopens false completed ENB before end-session assert", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async assertReadyToEndSession(")
		const end = source.indexOf("async startEnbSigning(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/ensureEnbSigningStillOpen\(freshRow \?\? row\)/)
		expect(method).toMatch(/autoRecordDoconchainEnbSignaturesIfDocumentComplete\(appointmentId\)/)
		expect(method).toMatch(/const \[freshRow\]/)
	})

	it("refreshes live ENB status after rescheduling backfill", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async getStatus(")
		const end = source.indexOf("async assertReadyToEndSession(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/autoRecordDoconchainEnbSignaturesIfDocumentComplete\(meetingId\)/)
		expect(method).toMatch(
			/const freshApt = await this\.loadAppointmentForMeeting\(ctx, meetingId\)/
		)
		expect(method).toMatch(/await this\.maybeCompleteSigning\(freshApt\)/)
		expect(method).toMatch(
			/const latestApt = await this\.loadAppointmentForMeeting\(ctx, meetingId\)/
		)
		expect(method).toMatch(/buildStatus\(latestApt, ctx!\.userId\)/)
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

	it("finalizes DocOnChain IEN after seal for hybrid as well as pure in-person", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		const start = source.indexOf("async finalizeDoconchainIenAfterEnpSeal(")
		const end = source.indexOf("async resolveIenNotarialBookReadiness(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)
		expect(method).toMatch(/appointmentSupportsIenSigning\(apt\)/)
		expect(method).not.toMatch(/sessionMode !== "in_person"/)
	})
	it("stamps each ENB request with the ENP-confirmed preSignedForSigner flag", () => {
		const source = readFileSync(join(__dirname, "meeting-enb-signing.service.ts"), "utf8")
		expect(source).toMatch(/private async attachPreSignedForSigner\(/)
		expect(source).toMatch(/resolveEnpConfirmedPreSignedForSigner/)
		expect(source).toMatch(/reviewFileSigningVerdictForAppointmentFile/)
		expect(source).toMatch(/preSignedForSigner:/)
		const start = source.indexOf("private async loadAllRequests(")
		const end = source.indexOf("private async emitSigningUpdate(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		expect(source.slice(start, end)).toMatch(
			/return this\.attachPreSignedForSigner\(appointmentId, mapped\)/
		)
	})
})
