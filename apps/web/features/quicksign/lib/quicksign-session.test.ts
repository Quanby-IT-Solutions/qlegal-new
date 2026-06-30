import { describe, expect, it } from "vitest"

import type { QuicksignProject } from "@repo/contracts"

import { resolveIenReviewWizardStep } from "./quicksign-session"

function stubProject(overrides: Partial<QuicksignProject> = {}): QuicksignProject {
	return {
		id: "qs-1",
		title: "Affidavit",
		description: null,
		status: "draft",
		signingMode: "pre_signed",
		sessionMode: "in_person",
		documentFileId: "file-1",
		doconchainProjectUuid: null,
		appointmentId: null,
		plotCompletedAt: null,
		signatories: [{ email: "a@b.com", name: "A B", role: "principal", signedAt: null }],
		documentTypes: [],
		signingComplete: false,
		registrySynced: false,
		...overrides,
	} as QuicksignProject
}

describe("resolveIenReviewWizardStep", () => {
	it("routes pre-signed review without DC uuid to assign_signer", () => {
		expect(resolveIenReviewWizardStep(stubProject(), "pre_signed")).toBe("assign_signer")
	})

	it("routes pre-signed review with DC uuid to create_meeting", () => {
		expect(
			resolveIenReviewWizardStep(
				stubProject({ doconchainProjectUuid: "dc-uuid" }),
				"pre_signed"
			)
		).toBe("create_meeting")
	})
})
