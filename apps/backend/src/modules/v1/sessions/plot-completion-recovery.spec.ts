import { readFileSync } from "node:fs"
import path from "node:path"

import { isDocusignEnvelopeAlreadySent } from "@/services/docusign/lib/envelope-status"

/**
 * Plot completion survives a lost client confirmation.
 *
 * `plotCompletedAt` used to be written by exactly one thing: the meeting tab calling
 * `markMeetingDocumentPlotComplete` after a `postMessage` from the DocuSign popup. When
 * that message was lost — opener reloaded, popup closed by hand, tab killed — the fields
 * were placed and the envelope was out, but the UI still offered `Plot Signature Fields`
 * and re-plotting a sent envelope is a 400. The provider's own envelope status is the
 * evidence that repairs it.
 */
describe("plot completion recovery", () => {
	const service = readFileSync(
		path.join(__dirname, "meeting-signers.service.ts"),
		"utf8"
	)

	it("repairs from the envelope status the signature sync already fetched", () => {
		// Inside the sync, on the status it already has — recovery must not cost an extra
		// vendor call, or every poll becomes two.
		const sync = service.slice(
			service.indexOf("private async syncMeetingSignaturesFromDocusign"),
			service.indexOf("private async loadEnpRow")
		)
		expect(sync).toContain("await this.docusign.getEnvelopeStatus(envelopeId)")
		expect(sync).toContain("recoverPlotCompletionFromSentEnvelope")
		const recovery = service.slice(
			service.indexOf("private async recoverPlotCompletionFromSentEnvelope"),
			service.indexOf("private async syncMeetingSignaturesFromDocusign")
		)
		expect(recovery).not.toContain("getEnvelopeStatus")
	})

	it("only repairs a row that has not already recorded plotting", () => {
		const recovery = service.slice(
			service.indexOf("private async recoverPlotCompletionFromSentEnvelope"),
			service.indexOf("private async syncMeetingSignaturesFromDocusign")
		)
		expect(recovery).toContain("if (!isDocusignEnvelopeAlreadySent(args.envelopeStatus)) return")
		expect(recovery).toContain("if (!qsRow?.id || qsRow.plotCompletedAt) return")
	})

	it("notifies the other participants rather than only writing the row", () => {
		// A repair nobody is told about leaves every other screen on the old state until an
		// unrelated refetch happens to run.
		const recovery = service.slice(
			service.indexOf("private async recoverPlotCompletionFromSentEnvelope"),
			service.indexOf("private async syncMeetingSignaturesFromDocusign")
		)
		expect(recovery).toContain("persistPlotCompleteAndNotify")
	})

	it("treats every DocuSign status that means the envelope left as sent", () => {
		// `sent` is the one the sender view produces; the rest are what it becomes while the
		// recovery is still pending, and each must repair rather than be ignored.
		expect(isDocusignEnvelopeAlreadySent("sent")).toBe(true)
		expect(isDocusignEnvelopeAlreadySent("delivered")).toBe(true)
		expect(isDocusignEnvelopeAlreadySent("completed")).toBe(true)
		expect(isDocusignEnvelopeAlreadySent("signed")).toBe(true)
		// A draft envelope has not been sent: the ENP has not finished the sender view, and
		// marking plotting complete here would let signers onto a document with no fields.
		expect(isDocusignEnvelopeAlreadySent("created")).toBe(false)
		expect(isDocusignEnvelopeAlreadySent(null)).toBe(false)
	})

	it("sends the envelope only from plot confirmation, so `sent` implies plotted", () => {
		// The premise the repair rests on. If a future path ships an envelope before the ENP
		// plots, `sent` stops meaning "fields were placed" and this recovery becomes wrong.
		const sends = service.match(/this\.docusign\.sendEnvelope\(/g) ?? []
		expect(sends).toHaveLength(1)
		const before = service.slice(0, service.indexOf("this.docusign.sendEnvelope("))
		expect(before.lastIndexOf("async markMeetingDocumentPlotComplete")).toBeGreaterThan(
			before.lastIndexOf("async generateMeetingDocumentPlotLink")
		)
	})
})
