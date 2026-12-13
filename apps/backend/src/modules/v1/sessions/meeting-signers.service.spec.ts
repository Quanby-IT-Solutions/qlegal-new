import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("MeetingSignersService listMeetingDocumentSigners", () => {
	it("does not call DocOnChain while listing signers", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async listMeetingDocumentSigners(")
		const end = source.indexOf("private async syncMeetingSignaturesFromDoconchain(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const listMethod = source.slice(start, end)

		// Signer status comes from the webhook. This GET is a database read, including when
		// the client still sends awaitDoconchainSync.
		expect(listMethod).not.toMatch(/void runSync\(\)/)
		expect(listMethod).not.toMatch(/opts\?\.awaitDoconchainSync/)
		expect(listMethod).not.toMatch(/syncMeetingSignaturesFromDoconchain\(/)
		expect(listMethod).not.toMatch(/ensureReviewFileQuicksignLink/)
		expect(listMethod).not.toMatch(/probeQuicksignNotarizedPdfReady/)
		// When every signer is already recorded, kick ENB + sealed-PDF archive in the background.
		expect(listMethod).toMatch(/scheduleMeetingDocumentCompletionJobs/)
	})

	it("surfaces invited slots that no account has joined from, so a typo is correctable", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async listMeetingDocumentSigners(")
		const end = source.indexOf("private async syncMeetingSignaturesFromDoconchain(")
		const listMethod = source.slice(start, end)

		// meeting_signature_requests.signer_user_id is NOT NULL, so a mistyped
		// address with no account behind it never lands there. The ENP still has
		// to see it to fix it, so the slots are read straight off the project.
		expect(listMethod).toMatch(/unlinkedSigners/)
		expect(listMethod).toMatch(/rosterUserIds/)
		// Signed slots and the notary's own slot are never offered for correction.
		expect(listMethod).toMatch(/slot\.role === "notary" \|\| slot\.signedAt/)
		// Display-only: it must not feed the counts or the turn order.
		expect(listMethod).not.toMatch(/signedCount\s*\+\s*unlinkedSigners/)
		expect(listMethod).not.toMatch(/totalCount\s*\+\s*unlinkedSigners/)
		expect(listMethod).not.toMatch(/currentMeetingRosterTurnIds\([^)]*unlinked/)
	})

	it("does not let pending QSign pre_signed MSR rows block the ENP turn or waiting UI", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const listStart = source.indexOf("async listMeetingDocumentSigners(")
		const listEnd = source.indexOf("private async syncMeetingSignaturesFromDoconchain(")
		const listMethod = source.slice(listStart, listEnd)
		expect(listMethod).toMatch(/markQsignPreSignedPartiesSigned/)
		expect(listMethod).toMatch(/effectiveSigningTurnRows\(rows, treatAsSignedForTurn\)/)
		expect(listMethod).toMatch(/currentMeetingRosterTurnIds\(turnRows\)/)
		expect(listMethod).toMatch(/r\.status === "signed" \|\| isViewer/)

		const assertStart = source.indexOf("private async assertMeetingSignerCanSignNow(")
		const assertEnd = source.indexOf("private mintFreshMeetingSignLink(")
		expect(assertStart).toBeGreaterThan(-1)
		expect(assertEnd).toBeGreaterThan(assertStart)
		const assertMethod = source.slice(assertStart, assertEnd)
		expect(assertMethod).toMatch(/loadQsignPreSignedPartyUserIds/)
		expect(assertMethod).toMatch(/markQsignPreSignedPartiesSigned/)
		expect(assertMethod).toMatch(/effectiveSigningTurnRows\(rows, treatAsSigned\)/)
		expect(assertMethod).toMatch(/isSignerTurn\(turnRows, args\.signerUserId\)/)
		expect(assertMethod).toMatch(/turnRows\.some\(r => r\.signerRole !== "notary"/)
	})

	it("marks plotting complete when DocOnChain says the project was already sent", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("private async runGenerateMeetingDocumentPlotLink(")
		const end = source.indexOf("async markMeetingDocumentPlotComplete(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/isDoconchainProjectAlreadySentError/)
		expect(method).toMatch(/persistPlotCompleteAndNotify/)
		expect(method).toMatch(/Signature fields were already sent/)
	})

	it("refuses plot complete when document_password is missing so sealed PDFs stay encryptable", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("private async persistPlotCompleteAndNotify(")
		const end = source.indexOf("private async prepareMeetingDocumentForLiveSigning(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/documentPassword\?\.trim\(\)/)
		expect(method).toMatch(/Document open-password is missing/)
		expect(method.indexOf("documentPassword?.trim()")).toBeLessThan(
			method.indexOf("plotCompletedAt: now")
		)
	})

	it("skips DocOnChain signer mutation on plot confirm when the envelope already left draft", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async markMeetingDocumentPlotComplete(")
		const end = source.indexOf("async syncMeetingDocumentPlotStatus(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/isDoconchainProjectStillDraft/)
		expect(method).toMatch(/sent-check failed/)
		// Already-sent path must persist before syncDoconchainPlotSigners runs.
		const sentGate = method.indexOf("!isDoconchainProjectStillDraft(details.projectStatus)")
		const syncCall = method.indexOf("await this.syncDoconchainPlotSigners(")
		expect(sentGate).toBeGreaterThan(-1)
		expect(syncCall).toBeGreaterThan(sentGate)
	})

	it("does not require LiveKit meeting participants for in-person IEN signer assignment", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async reorderMeetingDocumentSigners(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/signerUsesVideoMeeting\(apt\.sessionMode/)
		expect(method).toMatch(/needsLiveJoin && !participantIds\.has/)
	})

	it("defaults hybrid ENP appearance with isEnp so the notary is not forced remote for the join gate", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async reorderMeetingDocumentSigners(")
		const method = source.slice(start, end)

		expect(method).toMatch(/defaultSignerAppearance\(\{/)
		expect(method).toMatch(/isEnp:\s*s\.userId === apt\.enpUserId/)
	})

	it("skips the live-join gate for pre-signed parties and explicit viewers", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async reorderMeetingDocumentSigners(")
		const method = source.slice(start, end)

		expect(method).toMatch(/loadQsignPreSignedPartyUserIds\(apt\.id, documentId\)/)
		expect(method).toMatch(
			/s\.participationRole === "viewer" \|\| preSignedPartyUserIds\.has\(s\.userId\)/
		)
		const skipIdx = method.indexOf('s.participationRole === "viewer"')
		const gateIdx = method.indexOf("needsLiveJoin && !participantIds.has")
		expect(skipIdx).toBeGreaterThan(-1)
		expect(gateIdx).toBeGreaterThan(skipIdx)
	})

	it("names the missing live-join signers in the assign error", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async reorderMeetingDocumentSigners(")
		const method = source.slice(start, end)

		expect(method).toMatch(/missingLiveJoinUserIds/)
		expect(method).toMatch(/must join the meeting before they can be assigned as a signer/)
		expect(method).not.toMatch(/message: "All signers must be meeting participants"/)
	})

	it("stores the assigned user on each quicksign signer row it rewrites, never from email (QUA-657)", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async reorderMeetingDocumentSigners(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		// Rows built from the roster carry the roster's user; caller-supplied rows carry theirs.
		expect(method).toMatch(/signedAt:[^]*?userId: s\.userId,\s*\},\s*\]/)
		expect(method).toMatch(
			/db\.insert\(quicksignSigners\)\.values\(\{[^]*?userId: s\.userId \?\? null,/
		)
		expect(method).not.toMatch(/userId:[^\n]*email/i)
	})

	it("reorders pending signers in place without deleting MSR or clearing plot", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async reorderMeetingDocumentSigners(")
		const end = source.indexOf("async listMeetingDocumentSigners(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/computePendingSignerReorder/)
		expect(method).toMatch(/isQueuedSignerAdmission/)
		expect(method).toMatch(/signingOrder: update\.signingOrder/)
		expect(method).not.toMatch(/\.delete\(/)
		expect(method).not.toMatch(/plotCompletedAt:\s*null/)
		expect(method).toMatch(/emitMeetingSigningUpdated/)
	})

	it("restarts signing after DocOnChain decline by reusing the assigned roster", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async restartMeetingDocumentSigning(")
		const end = source.indexOf("async setMeetingDocumentSigners(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/dcDeclinedDocs/)
		expect(method).toMatch(/allowAssignedWithoutLiveJoin:\s*true/)
		expect(method).toMatch(/setMeetingDocumentSigners\(/)
		expect(method).toMatch(/Restart signing to continue|recipient declined/i)
	})

	it("rebuilds the DocOnChain draft after live signer assign so multi-affiant jurats list every principal", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async setMeetingDocumentSigners(")
		const end = source.indexOf("async reorderMeetingDocumentSigners(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		// Must not gate recreate on hadPlotted — stamp is wrong from upload when a 2nd affiant is added pre-plot.
		expect(method).not.toMatch(
			/if \(hadPlotted\) \{\s*try \{\s*await this\.recreateDraftDoconchainProjectForMeetingDocument/
		)
		expect(method).toMatch(/quicksignProject\.doconchainProjectUuid\?\.trim\(\)/)
		expect(method).toMatch(/recreateDraftDoconchainProjectForMeetingDocument/)
		expect(method).toMatch(/every principal\/witness appears on the notarial cert/)
		// qsign initiate stamps signingProvider only — assign must not demand a DC UUID.
		expect(method).toMatch(/isQsignSigningProject/)
		expect(method).toMatch(/isPreSigned && isQsignProject/)
	})

	it("rebuilds the draft before first plot when more than one party signer is assigned", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("private async runGenerateMeetingDocumentPlotLink(")
		const end = source.indexOf("async markMeetingDocumentPlotComplete(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/assignedPartySignerCount > 1/)
		expect(method).toMatch(/role === "principal" \|\| s\.role === "witness"/)
	})

	it("allows assigned secretaries to manage meeting signing", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		expect(source).toMatch(/assertCanManageMeetingSigning/)
		expect(source).toMatch(/secretaryCanActForEnp/)
		expect(source).toMatch(
			/Only the ENP or an assigned secretary may manage signing for this meeting/
		)
	})

	it("starts the notarized PDF archive when DocOnChain reports the project completed", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async handleDoconchainProjectWebhook(")
		const end = source.indexOf("private scheduleRegistryActSync(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(
			/if \(opts\.completed\)[\s\S]*scheduleArchiveToS3\(qs\.id, \{\s*force: true/
		)
	})

	it("serves meeting notarized PDF for qsign without a DocOnChain project UUID", () => {
		const source = readFileSync(join(__dirname, "meeting-signers.service.ts"), "utf8")
		const start = source.indexOf("async streamMeetingDocumentNotarizedPdf(")
		const end = source.indexOf("async streamMeetingDocumentIntegratedNotarizedBundle(")
		expect(start).toBeGreaterThan(-1)
		expect(end).toBeGreaterThan(start)
		const method = source.slice(start, end)

		expect(method).toMatch(/isQsignSigningProject/)
		expect(method).toMatch(/archiveWithoutDoconchain/)
		expect(method).toMatch(/preSignedArchiveOnly \|\| isQsign/)
	})
})

describe("DocOnChain notarized PDF fetching", () => {
	const read = (path: string) => readFileSync(join(__dirname, path), "utf8")

	it("routes completed webhooks to the meeting signers follow-up", () => {
		const source = read("../doconchain-webhooks/doconchain-webhook.service.ts")
		expect(source).toMatch(/"project\.completed"/)
		expect(source).toMatch(/handleDoconchainProjectWebhook\(project\.id, \{ completed \}\)/)
	})

	it("only fetches from the DocOnChain vault inside the archive job for completed projects", () => {
		const source = read("../../../services/notarized-pdf/notarized-pdf-archive.service.ts")
		expect(source.match(/fetchNotarizedPdfBytes\(/g)).toHaveLength(1)
		const start = source.indexOf("async archiveQuicksignProjectPdf(")
		const fetchAt = source.indexOf("this.fetchFromDoconchainVault(", start)
		expect(start).toBeGreaterThan(-1)
		expect(fetchAt).toBeGreaterThan(start)
		expect(source.slice(start, fetchAt)).toMatch(
			/if \(row\.status !== "completed"\) \{[\s\S]*?return null\s*\}/
		)
	})

	it("serves the delivery email from the stored copy only", () => {
		const source = read("../../../services/email/notarized-pdf-delivery.service.ts")
		expect(source).toMatch(/readStoredNotarizedPdf\(projectId\)/)
		expect(source).not.toMatch(/fetchNotarizedPdf|resolveVaultNotarizedPdf|tryVault/)
	})
})
