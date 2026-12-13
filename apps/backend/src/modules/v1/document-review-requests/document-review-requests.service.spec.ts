import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("DocumentReviewRequestsService source contract", () => {
	const source = readFileSync(join(__dirname, "document-review-requests.service.ts"), "utf8")

	it("does not prune live REN appointment documents when no QuickSign project was bootstrapped", () => {
		const guardedByActiveProject = source.match(
			/if \(\s*activeQuicksignProjectId\s*\) \{\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		const guardedByBootstrapProjectId = source.match(
			/if \(\s*projectId\s*\)\s*await pruneOrphanAppointmentDocumentLinks/g
		)
		const guardedPruneCalls =
			(guardedByActiveProject?.length ?? 0) + (guardedByBootstrapProjectId?.length ?? 0)
		expect(guardedPruneCalls).toBeGreaterThanOrEqual(2)
	})

	it("requires attestation templates before approving a review for QuickSign", () => {
		const approveForQuicksign = source.slice(source.indexOf("private async approveForQuicksign"))
		expect(approveForQuicksign).toContain("assertSelectedTemplatesReady")
		expect(approveForQuicksign.indexOf("assertSelectedTemplatesReady")).toBeLessThan(
			approveForQuicksign.indexOf("bootstrapQuicksignForReviewFile")
		)
	})

	it("RON-208: requires only the ENP's attestation template for a Certified True Copy", () => {
		const approveForQuicksign = source.slice(source.indexOf("private async approveForQuicksign"))
		const gate = approveForQuicksign.slice(
			0,
			approveForQuicksign.indexOf("bootstrapQuicksignForReviewFile")
		)
		expect(gate).toContain("attestationTemplateRolesFor(")
		expect(gate).toContain("row.ctcStage ? CTC_NOTARIZATION_TYPE : notarizationType")
	})

	it("repairs stale approved uploads to their accepted replacement appointment", () => {
		expect(source).toContain("relinkAcceptedReassignment")
		expect(source).toContain("appointmentReassignmentProposals.acceptedReplacementAppointmentId")
		expect(source).toContain("approvedAppointmentId: replacement.id")
	})

	it("scopes firm owned reviews exactly; personal owned skips viewer personal-id equality", () => {
		const listFn = source.slice(source.indexOf("async list("), source.indexOf("async getOne("))
		expect(listFn).toContain('ctx.activeContext === "firm"')
		expect(listFn).toContain("inFirmContext")
		expect(listFn).toContain("canBrowseOpenPool")
		expect(listFn).toContain("ownedVisibility")
		expect(listFn).toContain("clientOwned")
		expect(listFn).toContain("ownedWorkspaceFilter")
		// Firm owned: exact workspace via ownedWorkspaceFilter; personal owned: clientUserId only.
		expect(listFn).toMatch(
			/ctx\.activeSubOrgId && ctx\.activeContext === "firm"\s*\?\s*eq\(documentReviewRequests\.workspaceSubOrgId,\s*ctx\.activeSubOrgId\)/
		)
		expect(listFn).toMatch(
			/ownedWorkspaceFilter\s*\?\s*and\(eq\(documentReviewRequests\.clientUserId,\s*ctx\.userId\),\s*ownedWorkspaceFilter\)/
		)
		expect(listFn).toContain("isVisibleInPersonalWorkspace")
		expect(listFn).toContain('ctx.activeContext !== "firm"')
		// Open-pool rows are visible to every eligible certified ENP.
		expect(listFn).toContain("isNull(documentReviewRequests.enpUserId)")
		expect(listFn).toContain('eq(documentReviewRequests.status, "open")')
		expect(listFn).not.toContain("deckOfferedEnpUserId")
		expect(listFn).toContain("loadAlreadyApprovedReviewIds")
		expect(listFn).toContain('eq(subOrgs.kind, "firm")')
	})

	it("guards available documents to ENPs and reuses the open-pool list", () => {
		const fn = source.slice(
			source.indexOf("async listAvailableDocuments("),
			source.indexOf("async listEdstDocuments(")
		)
		expect(fn).toContain("isEnpAvailableDocumentsRole")
		expect(fn).toContain('throw new ORPCError("FORBIDDEN"')
		expect(fn).toContain("await this.list(ctx)")
		expect(fn).toContain("toAvailableDocumentRows")
		expect(fn).toContain("synthesizes sessionSignerSlots from createdAt")
		expect(fn).not.toContain("fileObjectId")
	})

	it("gates marketplace claim on active firm context, not mere firm membership", () => {
		const claimFn = source.slice(
			source.indexOf("async claim("),
			source.indexOf("private async sendMarketplaceOffer")
		)
		expect(claimFn).toContain(
			'if (ctx.activeContext === "firm" && (await firmSubOrgIdForEnpUser(ctx.userId)))'
		)
		expect(claimFn).toContain("enpAlreadyApprovedReview")
		expect(claimFn).toContain("isEnpApproveLimitEnabled")
		expect(claimFn).toContain("enpAtExclusiveUploadLimit")
		expect(claimFn).toContain("recordEnpApproval")
		expect(claimFn).not.toMatch(
			/if \(await firmSubOrgIdForEnpUser\(ctx\.userId\)\) \{\s*throw new ORPCError\("FORBIDDEN", \{\s*message: "Firm notaries cannot claim marketplace uploads"/
		)
	})

	it("skips open-pool marketplace broadcasts for firm / enterprise workspace ENPs", () => {
		expect(source).toContain("shouldSkipOpenPoolBroadcast")
		const helper = source.slice(
			source.indexOf("private shouldSkipOpenPoolBroadcast("),
			source.indexOf("private async notifyCertifiedEnpsOfExpiredOpenUpload(")
		)
		expect(helper).toContain('enp.kind === "firm"')
		expect(helper).toContain("enp.firmSubOrgId")
		expect(helper).toContain('enp.activeWorkspace !== "personal"')

		const openNotify = source.slice(
			source.indexOf("private async notifyCertifiedEnpsOfOpenUpload("),
			source.indexOf("private async notifyCertifiedEnpsOfClaimedUpload(")
		)
		expect(openNotify).toContain("firmSubOrgId: enpProfiles.firmSubOrgId")
		expect(openNotify).toContain("activeWorkspace: users.activeWorkspace")
		expect(openNotify).toContain("this.shouldSkipOpenPoolBroadcast(enp)")
		expect(openNotify).not.toMatch(/if \(enp\.kind === "firm" \|\| enp\.userId === clientId\)/)
	})

	it("stamps quote staging appointments with the review workspace", () => {
		expect(source).toMatch(
			/insert\(appointments\)\s*\.values\(\{\s*clientUserId:\s*row\.clientUserId,\s*enpUserId,\s*workspaceSubOrgId:\s*row\.workspaceSubOrgId\s*\?\?\s*null/
		)
	})

	it("releases pool uploads and closes direct bookings with the caller's terminal status", () => {
		expect(source).toContain("releaseUploadToOpenPool")
		expect(source).toContain("closeOrPoolUpload")
		expect(source).toContain("Approve this upload first, then send a quote")
		const declineFn = source.slice(
			source.indexOf("async declineQuote("),
			source.indexOf("async advanceQuicksign(")
		)
		expect(declineFn).toContain("closeOrPoolUpload")
		expect(declineFn).not.toMatch(/\.set\(\{[^}]*status: "declined"/)
		const rejectFn = source.slice(source.indexOf("async reject("), source.indexOf("async cancel("))
		expect(rejectFn).toContain("closeOrPoolUpload")
		expect(rejectFn).toContain('row.status !== "open"')
		expect(rejectFn).toContain("row.enpUserId === ctx.userId")
		expect(rejectFn).not.toContain("deckOfferedEnpUserId")
		expect(rejectFn).toContain("notifyClientUploadNotAccepted")
		expect(rejectFn).toContain('status: "rejected"')
		expect(rejectFn).toContain('closed.kind === "cancelled_pool"')
		const helper = source.slice(
			source.indexOf("private async closeOrPoolUpload("),
			source.indexOf("private async cancelDirectEnpBooking(")
		)
		expect(helper.indexOf("closeEnpInitiatedReview")).toBeLessThan(
			helper.indexOf("releaseUploadToOpenPool")
		)
		expect(helper).toContain("row.directEnpUserId")
		expect(helper).toContain("status: opts.enpInitiated.status")
		expect(helper).toContain('kind: "cancelled_pool"')
	})

	it("closes ENP-initiated uploads instead of releasing them to the open pool", () => {
		const helper = source.slice(
			source.indexOf("private async closeOrPoolUpload("),
			source.indexOf("private async cancelDirectEnpBooking(")
		)
		expect(helper.indexOf('row.initiatedBy === "enp"')).toBeGreaterThan(-1)
		expect(helper.indexOf("closeEnpInitiatedReview")).toBeLessThan(
			helper.indexOf("row.directEnpUserId")
		)
		expect(helper.indexOf("cancelDirectEnpBooking")).toBeLessThan(
			helper.indexOf("releaseUploadToOpenPool")
		)
	})

	it("applies marketplace offers with ENP personal workspace, not the client's activeSubOrgId", () => {
		const applyFn = source.slice(
			source.indexOf("private async applyMarketplaceOfferForAccept"),
			source.indexOf("async selectOffer(")
		)
		expect(applyFn).toContain("buildEnpSessionContext(offer.enpUserId)")
		expect(applyFn).toContain("await this.sendQuote(enpCtx,")
		expect(applyFn).not.toMatch(/const enpCtx:\s*QlegalSessionContext\s*=\s*\{\s*\.\.\.clientCtx/)
		expect(applyFn).toContain(
			"This notary no longer has enough Qredits for this session. Choose another offer or try again later."
		)
		expect(applyFn).toContain("before approving this upload")
	})

	/**
	 * Both disclaimers are conditions of the action, not screens in front of it.
	 *
	 * A client is told the platform is not their lawyer; a lawyer undertakes not to record
	 * the session. If either only holds in the browser, it holds until someone calls the API
	 * directly — and the row keeps no record of what was agreed.
	 */
	it("refuses a consultation quote without the lawyer's acknowledgment, and records it", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)

		expect(sendQuote).toContain("input.professionalAcknowledgmentAccepted !== true")
		expect(sendQuote).toContain("lawyerAcknowledgmentAcceptedAt: now")
	})

	it("lets the ENP update each party's Pre-signed or Unsigned status on sendQuote", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)
		expect(sendQuote).toContain("applyQuotePartySigningStatuses")
		expect(sendQuote).toContain("partySigningStatuses")
		expect(sendQuote).toContain("clientSigningDetails: nextClientSigningDetails")
		expect(sendQuote).toContain("reconcileSigningDetailsForMode")
		expect(sendQuote).toContain("isStaleAllUnsignedUnderPreSignedMode")
		expect(sendQuote).toContain("clientSigningMode: lineSigningMode")
	})

	it("rejects queued_1to1 on create and send-quote", () => {
		expect(source).toContain("QUEUED_SIGNER_ADMISSION_RETIRED_MESSAGE")
		expect(source).toContain('mode === "queued_1to1"')
		const create = source.slice(source.indexOf("async create("), source.indexOf("async sendQuote("))
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)
		expect(create).toContain("rejectRetiredQueuedAdmission")
		expect(sendQuote).toContain("rejectRetiredQueuedAdmission")
		expect(create).not.toContain("isQueuedSignerAdmissionEnabled")
		expect(sendQuote).not.toContain("isQueuedSignerAdmissionEnabled")
	})

	it("records when the client accepted the consultation disclaimer", () => {
		const stamps = source.match(
			/clientDisclaimerAcceptedAt: appointmentPurpose === "consultation"/g
		)

		// Both create paths: the client's own upload and the one raised on their behalf.
		expect(stamps?.length ?? 0).toBe(2)
	})

	it("stores an externally paid fee on a ₱0 review quote and does not open checkout", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)
		expect(sendQuote).toContain("quoteExternalPaidFeeOrThrow")
		expect(sendQuote).toContain("quoteExternalPaidFeePhp")
		expect(sendQuote).toContain("if (quoteFeeTotal > 0)")
		expect(sendQuote).toContain("Quote revised to ₱0")
		const acceptQuote = source.slice(
			source.indexOf("async acceptQuote("),
			source.indexOf("async declineQuote(")
		)
		expect(acceptQuote).toContain("feeTotal")
	})

	/** The meeting place is part of an in-person quote, and the notary gets it back next time. */
	it("requires and remembers the meeting address on an in-person notarization quote", () => {
		const sendQuote = source.slice(
			source.indexOf("async sendQuote("),
			source.indexOf("async acceptQuote(")
		)

		expect(sendQuote).toContain('row.sessionMode === "in_person" && !meetingAddress')
		expect(sendQuote).toContain("Add the meeting address for this in-person session")
		expect(sendQuote).toContain("quoteMeetingAddress: meetingAddress || null")
		expect(sendQuote).toContain("rememberEnpMeetingAddress(")
		expect(source).toContain("location: row.quoteMeetingAddress ?? null")
	})

	/**
	 * A meeting or the QuickSign queue holds the notary's copy of a review file, not the file
	 * itself, so a new version has to replace those copies or signers keep seeing the old one.
	 */
	it("points the notary's meeting and QuickSign copies at a newly uploaded version", () => {
		const uploadVersion = source.slice(
			source.indexOf("async uploadFileVersion("),
			source.indexOf("private async findSigningCopiesOfReviewFile(")
		)

		expect(uploadVersion).toContain("prepareSigningCopiesForNewVersion(input, nextFileObjectId)")
		expect(uploadVersion).toContain("findSigningCopiesOfReviewFile(tx,")
		expect(uploadVersion).toMatch(
			/signingCopies\.projects\.some\(\s*\(?project\)?\s*=>\s*project\.atProvider\s*\)/
		)
		expect(uploadVersion).toContain("replacementFor(doc.fileObjectId)")
		expect(uploadVersion).toContain("replacementFor(project.documentFileObjectId)")
		// Retarget reserved ENB shells so a version upload does not orphan the Doc No.
		expect(uploadVersion).toContain("rewriteRegistryActFileMarker(")
		expect(uploadVersion).toContain("parseDocumentFileObjectId(act.description)")
		expect(uploadVersion).toContain("AWAITING_NOTARIZATION_REASON")
		expect(uploadVersion).toContain("MID_SESSION_INCOMPLETE_REASON")
		expect(uploadVersion).toContain("retitleIncompleteShell")
		// QUA-266: every signer is confirmed for the new version; old statuses do not carry over.
		expect(uploadVersion).toContain("this.resolvePaidVersionSigning(target, input.signerStatuses)")
		expect(uploadVersion).toContain("clientSigningDetails: signing")
		// QUA-298: version label uses the newly uploaded file name, not the prior stem + `_vN`.
		expect(uploadVersion).toContain("this.resolveNewVersionDisplayName(")
		expect(uploadVersion).not.toContain("const versionedName = (version: number)")

		const findCopies = source.slice(
			source.indexOf("private async findSigningCopiesOfReviewFile("),
			source.indexOf("private async prepareSigningCopiesForNewVersion(")
		)
		// Copies reuse the stored bytes, so they share the review file's hash.
		expect(findCopies).toContain("eq(fileObjects.sha256, source.sha256)")

		const prepare = source.slice(
			source.indexOf("private async prepareSigningCopiesForNewVersion("),
			source.indexOf("private async listLinkedAppointmentIds(")
		)
		expect(prepare).toContain("copyReviewAttachmentToMeetingDocument(")
		expect(prepare).toContain("copyReviewAttachmentToQsOriginal(")
		expect(prepare).toContain("this.resolveNewVersionDisplayName(")
	})

	it("finalizes IEN quotes after online payment without waiting for client acceptQuote", () => {
		expect(source).toContain("async finalizeInPersonQuoteAfterOnlinePayment(")
		const finalize = source.slice(
			source.indexOf("async finalizeInPersonQuoteAfterOnlinePayment("),
			source.indexOf(
				"/** Additional parties on a remote or in-person upload must name an email. */"
			)
		)
		expect(finalize).toContain('eq(documentReviewRequests.sessionMode, "in_person")')
		expect(finalize).toContain('eq(documentReviewRequests.status, "quote_sent")')
		expect(finalize).toContain("approveForQuicksign")
		expect(finalize).toContain("approvedAppointmentId: appointmentId")
		expect(finalize).toContain('this.events.emitToUser(enpUserId, "appointments:updated"')
	})

	it("copies BIR eDST receipt fields when promoting review files onto appointment documents", () => {
		expect(source).toContain("edstTransactionNo: documentReviewRequestFiles.edstTransactionNo")
		expect(source).toContain("edstPaidAt: documentReviewRequestFiles.edstPaidAt")
		expect(source).toContain("edstEntryNumber: documentReviewRequestFiles.edstEntryNumber")
		expect(source).toContain("edstTransactionNo: f.edstTransactionNo?.trim() || null")
		expect(source).toContain("edstPaidAt: f.edstPaidAt ?? null")
		expect(source).toContain("edstEntryNumber: f.edstEntryNumber?.trim() || null")
	})

	it("marks live IEN notarization complete only after linked appointments end", () => {
		const resolve = source.slice(
			source.indexOf("private async resolveNotarizationCompleteByReviewId("),
			source.indexOf("private async shapeMany(")
		)
		expect(resolve).toContain("requiresEnbConfirm")
		expect(resolve).toContain('return apt.status === "ended"')
		// Live / CTC must not flip complete on seal alone (hides Open IEN before Done).
		expect(resolve).not.toContain("do not wait on ENB")
		expect(resolve).not.toMatch(/if\s*\(\s*!requiresEnb\s*\)\s*\{\s*result\.set\(row\.id,\s*true\)/)
	})
})
