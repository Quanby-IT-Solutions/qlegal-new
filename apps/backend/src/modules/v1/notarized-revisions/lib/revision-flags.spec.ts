import { isDocumentRevisionsEnabled, isStampTextFieldsEnabled } from "./revision-flags"

const mockEnv: Record<string, string | undefined> = {}
jest.mock("@/config/env.config", () => ({ env: mockEnv }))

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

	it("QSIGN_DOCUMENT_REVISIONS_ENABLED is off by default", () => {
		expect(isDocumentRevisionsEnabled()).toBe(false)
	})
})
