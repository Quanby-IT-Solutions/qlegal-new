import { describe, expect, it } from "vitest"

import { deriveGuidedSteps, type DeriveGuidedStepsInput } from "./guided-upload-steps"
import { createInitialNotarizationDocumentDetails } from "./notarization-request-details"
import {
	createUploadDocumentDraft,
	setUploaderNotSignerForClient,
	setUploadSignerCount,
	type UploadDocumentDraft,
} from "./upload-document-draft"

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

	function detailSteps(draft: UploadDocumentDraft) {
		return deriveGuidedSteps(
			input({
				clientMinimal: true,
				docs: [{ fileObjectId: "a", info: createInitialNotarizationDocumentDetails(), draft }],
			})
		).filter(step => step.wizard === "details")
	}

	it("stops after the number of signers and meeting mode: no signer or 'already signed?' steps", () => {
		const draft = {
			...setUploadSignerCount(createUploadDocumentDraft(uploader, null), 3),
			mode: "in_person" as const,
		}
		const steps = detailSteps(draft)
		expect(steps.map(step => step.id)).toEqual(["a:purpose", "a:party", "a:mode", "appointment"])
		const purpose = steps.find(step => step.id === "a:purpose")!
		expect(purpose.label).toBe("Purpose of notarization (optional)")
		expect(purpose.valid).toBe(true)
		const party = steps.find(step => step.id === "a:party")!
		expect(party.kind).toBe("confirm")
		expect(party.valid).toBe(true)
	})

	it("has no signer steps when the uploader is not a signer either", () => {
		const draft = {
			...setUploaderNotSignerForClient(
				setUploadSignerCount(createUploadDocumentDraft(uploader, null), 3),
				true
			),
			mode: "in_person" as const,
		}
		const steps = detailSteps(draft)
		expect(steps.map(step => step.id)).toEqual(["a:purpose", "a:party", "a:mode", "appointment"])
		expect(steps.every(step => step.valid || step.id === "appointment")).toBe(true)
	})
})
