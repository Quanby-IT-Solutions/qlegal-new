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

	it("asks 'already signed?' once, with no per-signer role or capacity steps", () => {
		const draft = {
			...setUploadSignerCount(createUploadDocumentDraft(uploader, null), 3),
			mode: "in_person" as const,
		}
		const ids = detailSteps(draft).map(step => step.id)
		expect(ids).toEqual([
			"a:purpose",
			"a:party",
			"a:mode",
			"a:signed",
			"a:s0-name",
			"a:s1-email",
			"a:s1-name",
			"a:s2-email",
			"a:s2-name",
			"appointment",
		])
		expect(ids.some(id => /role|capacity/.test(id))).toBe(false)
	})

	it("numbers the first remaining signer 'Signer 1' when the uploader is not a signer", () => {
		const draft = {
			...setUploaderNotSignerForClient(
				setUploadSignerCount(createUploadDocumentDraft(uploader, null), 3),
				true
			),
			mode: "in_person" as const,
		}
		const labels = detailSteps(draft).map(step => step.label)
		expect(labels).toContain("Signer 1: email")
		expect(labels).toContain("Signer 2: email")
		expect(labels.some(label => label.startsWith("You"))).toBe(false)
	})
})
