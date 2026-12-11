import { describe, expect, it } from "vitest"

import { deriveGuidedSteps, type DeriveGuidedStepsInput } from "./guided-upload-steps"
import { createInitialNotarizationDocumentDetails } from "./notarization-request-details"
import { createUploadDocumentDraft } from "./upload-document-draft"

const uploader = {
	name: "Ana Reyes",
	firstName: "Ana",
	lastName: "Reyes",
	email: "ana@example.com",
}

function input(patch: Partial<DeriveGuidedStepsInput> = {}): DeriveGuidedStepsInput {
	return {
		needsPhone: false,
		needsNotary: false,
		notaryPicked: false,
		fileCount: 1,
		uploading: false,
		needsOfflineSlot: false,
		offlineSlotPicked: false,
		docs: [
			{
				fileObjectId: "a",
				info: createInitialNotarizationDocumentDetails(),
				draft: createUploadDocumentDraft(uploader, null),
			},
		],
		lockedMode: null,
		uploaderEmail: uploader.email,
		autofillAllDocuments: false,
		scheduledAt: "",
		...patch,
	}
}

describe("deriveGuidedSteps clientMinimal", () => {
	it("leaves the notarial act and document type to the notary", () => {
		const steps = deriveGuidedSteps(input({ clientMinimal: true }))
		const details = steps.filter(step => step.wizard === "details")
		expect(details.map(step => step.id)).toEqual(["a:purpose", "a:party", "appointment"])
		expect(details.find(step => step.id === "a:party")!.label).toBe("Number of signers")
	})

	it("keeps the act and document type steps for the full upload", () => {
		const ids = deriveGuidedSteps(input())
			.filter(step => step.wizard === "details")
			.map(step => step.id)
		expect(ids).toContain("a:act")
		expect(ids).toContain("a:doc-type")
	})
})
