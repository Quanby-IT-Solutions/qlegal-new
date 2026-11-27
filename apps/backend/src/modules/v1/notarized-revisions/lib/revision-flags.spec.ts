import { isDocumentRevisionsEnabled, isStampTextFieldsEnabled } from "./revision-flags"

const mockEnv: Record<string, string | undefined> = {}
// Lazy getter: the import above is hoisted, so the env object is read at call time.
jest.mock("@/config/env.config", () => ({
	get env() {
		return mockEnv
	},
}))

describe("T-015 flags", () => {
	afterEach(() => {
		delete mockEnv.QSIGN_STAMP_TEXT_FIELDS
		delete mockEnv.QSIGN_DOCUMENT_REVISIONS_ENABLED
	})

	it("QSIGN_STAMP_TEXT_FIELDS is off unless explicitly 'true' (standard seals unchanged)", () => {
		expect(isStampTextFieldsEnabled()).toBe(false)
		mockEnv.QSIGN_STAMP_TEXT_FIELDS = "false"
		expect(isStampTextFieldsEnabled()).toBe(false)
		mockEnv.QSIGN_STAMP_TEXT_FIELDS = "true"
		expect(isStampTextFieldsEnabled()).toBe(true)
	})

	it("QSIGN_DOCUMENT_REVISIONS_ENABLED is off unless explicitly 'true'", () => {
		expect(isDocumentRevisionsEnabled()).toBe(false)
		mockEnv.QSIGN_DOCUMENT_REVISIONS_ENABLED = "false"
		expect(isDocumentRevisionsEnabled()).toBe(false)
		mockEnv.QSIGN_DOCUMENT_REVISIONS_ENABLED = "true"
		expect(isDocumentRevisionsEnabled()).toBe(true)
	})
})
