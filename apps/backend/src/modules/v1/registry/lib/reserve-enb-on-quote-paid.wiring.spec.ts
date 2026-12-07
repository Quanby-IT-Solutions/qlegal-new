import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Quote payment / confirmation must reserve ENB numbers before the session.
 * Later eDST/stamp/populate paths reuse those locks instead of minting new ones.
 */
describe("reserve ENB on quote paid wiring", () => {
	const reserve = "tryReserveEnbEntriesForPaidQuote"

	it("reserves after online booking quote payment confirmation", () => {
		const source = readFileSync(
			join(__dirname, "../../appointments/lib/confirm-booking-quote-payment.ts"),
			"utf8"
		)
		expect(source).toContain(reserve)
		expect(source).toContain(`await ${reserve}(appointmentId)`)
	})

	it("reserves after booking quote acceptance finalize", () => {
		const source = readFileSync(
			join(__dirname, "../../appointments/appointments.service.ts"),
			"utf8"
		)
		expect(source).toContain(reserve)
		expect(source).toContain(`await ${reserve}(row.id)`)
	})

	it("reserves after document-review fee accept and IEN confirmed create", () => {
		const source = readFileSync(
			join(__dirname, "../../document-review-requests/document-review-requests.service.ts"),
			"utf8"
		)
		expect(source).toContain(reserve)
		expect(source).toContain(`await ${reserve}(quoteAppointmentId)`)
		expect(source).toContain(`await ${reserve}(createdAppt.id)`)
	})

	it("publishes reserved slots when a confirmed or in-session booking cancels", () => {
		const source = readFileSync(
			join(__dirname, "../../appointments/appointments.service.ts"),
			"utf8"
		)
		expect(source).toContain("recordCancelledInSessionAct")
		expect(source).toMatch(/row\.status === "in_session" \|\| row\.status === "confirmed"/)
	})

	it("rewrites reserved ENB placeholders when a notarization meeting ends unfinished", () => {
		const appointmentsSource = readFileSync(
			join(__dirname, "../../appointments/appointments.service.ts"),
			"utf8"
		)
		const registrySource = readFileSync(join(__dirname, "../registry.service.ts"), "utf8")
		const reserveSource = readFileSync(join(__dirname, "./reserve-enb-on-quote-paid.ts"), "utf8")
		expect(reserveSource).toContain("SESSION_ENDED_WITHOUT_NOTARIZATION_REASON")
		expect(registrySource).toContain("recordEndedWithoutNotarizationAct")
		expect(appointmentsSource).toContain("recordEndedWithoutNotarizationAct")
		expect(appointmentsSource).toContain("sessionDocumentsNotarized")
		expect(appointmentsSource).toMatch(/status === "ended"[\s\S]*recordEndedWithoutNotarizationAct/)
	})

	it("cancel and reserve read IEN review-file eDST when the payment shell has no meeting docs", () => {
		const reserveSource = readFileSync(join(__dirname, "./reserve-enb-on-quote-paid.ts"), "utf8")
		const registrySource = readFileSync(join(__dirname, "../registry.service.ts"), "utf8")
		expect(reserveSource).toContain("loadNotarizationDocsForAppointment")
		expect(reserveSource).toContain("quoteAppointmentId")
		expect(reserveSource).toContain("approvedAppointmentId")
		expect(registrySource).toContain("loadNotarizationDocsForAppointment")
	})

	it("eDST save only allocates when a quote-time lock is missing", () => {
		const source = readFileSync(
			join(__dirname, "../../appointments/lib/appointment-edst-documents.ts"),
			"utf8"
		)
		expect(source).toContain("Quote payment already locks numbers")
		expect(source).toContain("lockMissingEntryNumbers")
	})

	it("promotes sealed incomplete acts on cancel and unfinished end", () => {
		const registrySource = readFileSync(join(__dirname, "../registry.service.ts"), "utf8")
		expect(registrySource).toContain("sealedActCompletionPromotion")
		const cancelFrom = registrySource.indexOf("async recordCancelledInSessionAct(")
		const unfinishedFrom = registrySource.indexOf("async recordEndedWithoutNotarizationAct(")
		const voidFrom = registrySource.indexOf("async voidAct(")
		expect(cancelFrom).toBeGreaterThan(-1)
		expect(unfinishedFrom).toBeGreaterThan(cancelFrom)
		expect(voidFrom).toBeGreaterThan(unfinishedFrom)
		expect(registrySource.slice(cancelFrom, unfinishedFrom)).toContain(
			"sealedActCompletionPromotion(row)"
		)
		expect(registrySource.slice(unfinishedFrom, voidFrom)).toContain(
			"sealedActCompletionPromotion(row)"
		)
	})

	it("writes the booking client as principal on cancelled ENB slots", () => {
		const registrySource = readFileSync(join(__dirname, "../registry.service.ts"), "utf8")
		expect(registrySource).toContain("loadClientPrincipalPartiesForAppointment")
		expect(registrySource).toContain("backfillCancelledActPartiesFromClient")
		const cancelFrom = registrySource.indexOf("async recordCancelledInSessionAct(")
		const unfinishedFrom = registrySource.indexOf("async recordEndedWithoutNotarizationAct(")
		const cancelBody = registrySource.slice(cancelFrom, unfinishedFrom)
		expect(cancelBody).toContain("loadClientPrincipalPartiesForAppointment")
		expect(cancelBody).toContain("parties: clientParties")
		expect(cancelBody).not.toMatch(/parties:\s*\[\s*\]/)
	})

	it("autoSyncPendingScActs skips incomplete acts without a principal instead of marking sync_failed", () => {
		const registrySource = readFileSync(join(__dirname, "../registry.service.ts"), "utf8")
		expect(registrySource).toContain("shouldSkipScSyncForIncompleteAct")
		const autoFrom = registrySource.indexOf("async autoSyncPendingScActs(")
		const recordFrom = registrySource.indexOf("async recordIncompleteAct(")
		expect(autoFrom).toBeGreaterThan(-1)
		expect(recordFrom).toBeGreaterThan(autoFrom)
		expect(registrySource.slice(autoFrom, recordFrom)).toContain("shouldSkipScSyncForIncompleteAct")
		const innerFrom = registrySource.indexOf("private async syncActToSupremeCourtInner(")
		const autoAgain = registrySource.indexOf("async autoSyncPendingScActs(", innerFrom)
		expect(innerFrom).toBeGreaterThan(-1)
		expect(autoAgain).toBeGreaterThan(innerFrom)
		const innerBody = registrySource.slice(innerFrom, autoAgain)
		expect(innerBody).toContain("shouldSkipScSyncForIncompleteAct(row)")
		const skipFrom = innerBody.indexOf("shouldSkipScSyncForIncompleteAct(row)")
		const meetingFrom = innerBody.indexOf("const meetingDocumentType", skipFrom)
		expect(meetingFrom).toBeGreaterThan(skipFrom)
		expect(innerBody.slice(skipFrom, meetingFrom)).not.toContain('scStatus: "sync_failed"')
	})
})
