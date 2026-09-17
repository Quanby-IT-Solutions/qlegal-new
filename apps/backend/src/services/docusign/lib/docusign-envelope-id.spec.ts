import {
	describeUnusableDocusignEnvelopeId,
	isDocusignEnvelopeIdShape,
} from "./docusign-envelope-id"

describe("a DocOnChain project id is not a DocuSign envelope", () => {
	// Real shapes from the live data: DocuSign mints GUIDs, DocOnChain mints short slugs.
	const envelope = "a0af2520-593e-8953-8049-834b3e90104d"
	const doconchainProject = "WluRAATl97QrmUk"

	it("recognises a real envelope id", () => {
		expect(isDocusignEnvelopeIdShape(envelope)).toBe(true)
		expect(describeUnusableDocusignEnvelopeId(envelope)).toBeNull()
	})

	it("refuses a DocOnChain slug and says which vendor owns the document", () => {
		expect(isDocusignEnvelopeIdShape(doconchainProject)).toBe(false)

		const message = describeUnusableDocusignEnvelopeId(doconchainProject)
		expect(message).toContain("created with DocOnChain")
		expect(message).toContain("DOCUMENT_SIGNING_PROVIDER=doconchain")
		expect(message).toContain("start a new document")
	})

	it("says plainly when nothing is recorded at all", () => {
		expect(describeUnusableDocusignEnvelopeId("")).toBe(
			"No DocuSign envelope is recorded for this document."
		)
	})

	it("is the mirror of the DocOnChain guard, not a copy of it", () => {
		// Each vendor's guard rejects exactly what the other one mints.
		expect(isDocusignEnvelopeIdShape(doconchainProject)).toBe(false)
		expect(isDocusignEnvelopeIdShape(envelope)).toBe(true)
	})
})
