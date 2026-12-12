import { readFileSync } from "node:fs"
import { join } from "node:path"

/**
 * Client-chosen notarization length must survive Send Quote when the ENP
 * does not re-send durationMinutes — otherwise 2h requests become the default.
 */
describe("resolveQuoteDurationMinutes wiring", () => {
	it("keeps stored quoteDurationMinutes for notarization when the quote omits duration", () => {
		const source = readFileSync(join(__dirname, "../document-review-requests.service.ts"), "utf8")
		expect(source).toContain("function resolveQuoteDurationMinutes(")
		expect(source).toContain("storedDurationMinutes")
		expect(source).toMatch(
			/resolvedDurationMinutes = resolveQuoteDurationMinutes\(\{\s*inputDurationMinutes: input\.durationMinutes,\s*storedDurationMinutes: row\.quoteDurationMinutes/
		)
		expect(source).toContain("clientRecordingRequested: Boolean(input.clientRecordingRequested)")
		expect(source).not.toMatch(
			/clientRecordingRequested:\s*sessionUsesVideoMeeting\(input\.sessionMode\) && Boolean\(input\.clientRecordingRequested\)/
		)
	})

	it("keeps the client-chosen consultation length even when the quote sends another", () => {
		const source = readFileSync(join(__dirname, "../document-review-requests.service.ts"), "utf8")
		const fn = source.slice(source.indexOf("function resolveQuoteDurationMinutes("))
		const consultationGuard = fn.indexOf("args.isConsultation &&")
		const inputOverride = fn.indexOf("typeof args.inputDurationMinutes === \"number\"")
		expect(consultationGuard).toBeGreaterThan(-1)
		expect(consultationGuard).toBeLessThan(inputOverride)
	})

	it("Send Quote shows the client session duration for notarization", () => {
		const dialog = readFileSync(
			join(
				__dirname,
				"../../../../../../../apps/web/features/document-review/components/send-review-quote-dialog.tsx"
			),
			"utf8"
		)
		expect(dialog).toContain("SessionDurationPicker")
		expect(dialog).toContain("The client requested a")
		expect(dialog).toContain(
			"durationMinutes: quoteDraft.durationMinutes ?? sessionDurationMinutes"
		)
		expect(dialog).toContain("Recording is only available for")
	})
})
