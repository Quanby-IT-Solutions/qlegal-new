import { describe, expect, it } from "vitest"

import {
	deriveGuidedSteps,
	type DeriveGuidedStepsInput,
	type GuidedDocInput,
} from "./guided-upload-steps"
import { createInitialNotarizationDocumentDetails } from "./notarization-request-details"
import {
	changePartyType,
	createEmptySigner,
	createUploadDocumentDraft,
	type UploadDocumentDraft,
} from "./upload-document-draft"

const uploader = {
	name: "Ana Reyes",
	firstName: "Ana",
	lastName: "Reyes",
	email: "ana@example.com",
}

function doc(
	id: string,
	patch: {
		draft?: (draft: UploadDocumentDraft) => UploadDocumentDraft
		info?: Partial<ReturnType<typeof createInitialNotarizationDocumentDetails>>
		lockedMode?: "remote" | null
	} = {}
): GuidedDocInput {
	const base = createUploadDocumentDraft(uploader, patch.lockedMode ?? null)
	return {
		fileObjectId: id,
		info: { ...createInitialNotarizationDocumentDetails(), ...patch.info },
		draft: patch.draft ? patch.draft(base) : base,
	}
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
		docs: [doc("a")],
		lockedMode: null,
		uploaderEmail: uploader.email,
		autofillAllDocuments: false,
		scheduledAt: "",
		...patch,
	}
}

const ids = (patch?: Partial<DeriveGuidedStepsInput>) =>
	deriveGuidedSteps(input(patch)).map(step => step.id)

describe("deriveGuidedSteps", () => {
	it("starts with files, limit and next on step 1, then the document fields in page order", () => {
		const steps = deriveGuidedSteps(input())
		expect(steps.filter(s => s.wizard === "request").map(s => s.id)).toEqual([
			"files",
			"limit",
			"next",
		])
		expect(steps.filter(s => s.wizard === "details").map(s => s.id)).toEqual([
			"a:act",
			"a:doc-type",
			"a:purpose",
			"a:party",
			"appointment",
		])
	})

	it("adds the mobile and firm notary steps before the file step", () => {
		expect(ids({ needsPhone: true, needsNotary: true }).slice(0, 3)).toEqual([
			"phone",
			"notary",
			"files",
		])
	})

	it("adds the client step before files for on-behalf upload", () => {
		expect(
			ids({ needsClient: true, clientPicked: false, includeLimit: false }).filter(id =>
				["client", "files", "limit", "next"].includes(id)
			)
		).toEqual(["client", "files", "next"])
		expect(
			deriveGuidedSteps(input({ needsClient: true, clientPicked: true })).find(s => s.id === "client")!
				.valid
		).toBe(true)
	})

	it("adds session mode between client and files when includeSessionMode is true", () => {
		expect(
			ids({
				needsClient: true,
				clientPicked: true,
				includeLimit: false,
				includeSessionMode: true,
			}).filter(id => ["client", "session-mode", "files", "next"].includes(id))
		).toEqual(["client", "session-mode", "files", "next"])
		const session = deriveGuidedSteps(
			input({ includeSessionMode: true, includeLimit: false })
		).find(s => s.id === "session-mode")!
		expect(session.kind).toBe("confirm")
		expect(session.prefilled).toBe(true)
		expect(session.canContinue).toBe(true)
		expect(session.valid).toBe(true)
		expect(ids({ needsClient: true, includeLimit: false })).not.toContain("session-mode")
	})

	it("skips limit and appointment when include flags are false", () => {
		const steps = deriveGuidedSteps(input({ includeLimit: false, includeAppointment: false }))
		expect(steps.map(s => s.id)).not.toContain("limit")
		expect(steps.map(s => s.id)).not.toContain("appointment")
		expect(steps.filter(s => s.wizard === "request").map(s => s.id)).toEqual(["files", "next"])
	})

	it("adds the offline slot step first on step 2 and marks it valid once picked", () => {
		// Helper still supports the step; firm notarization upload no longer sets needsOfflineSlot.
		const steps = deriveGuidedSteps(input({ needsOfflineSlot: true, offlineSlotPicked: true }))
		const slot = steps.find(s => s.id === "offline-slot")!
		expect(slot.wizard).toBe("details")
		expect(slot.valid).toBe(true)
		expect(steps.filter(s => s.wizard === "details")[0]).toBe(slot)
	})

	it("skips the offline slot step when needsOfflineSlot is false (firm immediate send)", () => {
		const steps = deriveGuidedSteps(input({ needsOfflineSlot: false, offlineSlotPicked: false }))
		expect(steps.map(s => s.id)).not.toContain("offline-slot")
	})

	it("walks single party IEN: name, capacity, already-signed, no hybrid method", () => {
		const d = doc("a", {
			draft: draft => ({ ...changePartyType(draft, "individual"), mode: "in_person" }),
		})
		expect(ids({ docs: [d] }).filter(id => id.startsWith("a:s0"))).toEqual([
			"a:s0-name",
			"a:s0-capacity",
			"a:s0-signed",
		])
	})

	it("REN locks the capacity, so there is no capacity step", () => {
		const d = doc("a", {
			draft: draft => ({ ...changePartyType(draft, "individual"), mode: "remote" }),
		})
		expect(ids({ docs: [d] })).not.toContain("a:s0-capacity")
	})

	it("lockedMode skips the meeting-mode question", () => {
		const d = doc("a", {
			lockedMode: "remote",
			draft: draft => changePartyType(draft, "individual"),
		})
		expect(ids({ docs: [d], lockedMode: "remote" })).not.toContain("a:mode")
		expect(
			ids({ docs: [doc("a", { draft: draft => changePartyType(draft, "individual") })] })
		).toContain("a:mode")
	})

	it("Jurat hides the already-signed question", () => {
		const d = doc("a", {
			info: { notarizationType: "jurat" },
			draft: draft => ({ ...changePartyType(draft, "individual"), mode: "in_person" }),
		})
		expect(ids({ docs: [d] }).some(id => id.endsWith("-signed"))).toBe(false)
	})

	it("pre-signed adds one date and place step", () => {
		const d = doc("a", {
			draft: draft => {
				const next = { ...changePartyType(draft, "individual"), mode: "in_person" as const }
				return { ...next, signers: [{ ...next.signers[0]!, signingType: "pre_signed" as const }] }
			},
		})
		expect(ids({ docs: [d] })).toContain("a:s0-signed-details")
	})

	it("multiple signers add name, role and email for each extra signer", () => {
		const d = doc("a", {
			draft: draft => ({ ...changePartyType(draft, "multiple"), mode: "in_person" }),
		})
		const list = ids({ docs: [d] })
		expect(list).toEqual(expect.arrayContaining(["a:s1-name", "a:s1-role", "a:s1-email"]))
		expect(list).not.toContain("a:s0-role")
	})

	it("an extra signer's email step comes before their name and role (QUA-762)", () => {
		const d = doc("a", {
			draft: draft => ({ ...changePartyType(draft, "multiple"), mode: "in_person" }),
		})
		const list = ids({ docs: [d] })
		expect(list.indexOf("a:s1-email")).toBeLessThan(list.indexOf("a:s1-name"))
		expect(list.indexOf("a:s1-name")).toBeLessThan(list.indexOf("a:s1-role"))
		expect(list).not.toContain("a:s0-email")
	})

	it("a witness has no capacity step", () => {
		const d = doc("a", {
			draft: draft => {
				const next = { ...changePartyType(draft, "multiple"), mode: "in_person" as const }
				const witness = { ...createEmptySigner(), role: "witness" as const }
				return { ...next, signers: [next.signers[0]!, witness] }
			},
		})
		expect(ids({ docs: [d] })).not.toContain("a:s1-capacity")
	})

	it("hybrid adds a join-method step per signer", () => {
		const d = doc("a", {
			draft: draft => ({ ...changePartyType(draft, "multiple"), mode: "hybrid" }),
		})
		const list = ids({ docs: [d] })
		expect(list).toEqual(expect.arrayContaining(["a:s0-method", "a:s1-method"]))
	})

	it("'Others' has no auto-advance key, a listed type does", () => {
		const find = (selection: string) =>
			deriveGuidedSteps(
				input({ docs: [doc("a", { info: { documentTypeSelection: selection } })] })
			).find(s => s.id === "a:doc-type")!
		expect(find("other").autoKey).toBeUndefined()
		expect(find("other").valid).toBe(false)
	})

	it("marks prefilled steps so they need a confirm", () => {
		const steps = deriveGuidedSteps(input())
		expect(steps.find(s => s.id === "limit")!.prefilled).toBe(true)
		expect(steps.find(s => s.id === "a:act")!.prefilled).toBe(true)
		expect(steps.find(s => s.id === "a:purpose")!.prefilled).toBe(false)
		expect(steps.find(s => s.id === "appointment")!.prefilled).toBe(false)
	})

	it("marks appointment prefilled when a booked time was handed off", () => {
		const steps = deriveGuidedSteps(input({ scheduledAt: "2099-11-16T10:00" }))
		const appointment = steps.find(s => s.id === "appointment")!
		expect(appointment.prefilled).toBe(true)
		expect(appointment.valid).toBe(true)
	})

	it("labels carry the document number only when there are several documents", () => {
		const one = deriveGuidedSteps(input()).find(s => s.id === "a:purpose")!
		expect(one.label).toBe("Purpose of notarization")
		const two = deriveGuidedSteps(input({ docs: [doc("a"), doc("b")] })).find(
			s => s.id === "b:purpose"
		)!
		expect(two.label).toBe("Document 2: Purpose of notarization")
		expect(two.docIndex).toBe(1)
	})

	describe("autofill all documents", () => {
		const filled = (id: string) =>
			doc(id, {
				info: { documentTypeSelection: "affidavit", purposeOfNotarization: "Visa" },
				draft: draft => {
					const next = { ...changePartyType(draft, "individual"), mode: "in_person" as const }
					return {
						...next,
						signers: [
							{
								...next.signers[0]!,
								capacity: "individual" as const,
								signingType: "to_sign" as const,
							},
						],
					}
				},
			})

		it("an autofilled, fully valid later document is one confirm step", () => {
			const list = ids({ docs: [filled("a"), filled("b")], autofillAllDocuments: true })
			expect(list).toContain("b:autofilled")
			expect(list.some(id => id.startsWith("b:") && id !== "b:autofilled")).toBe(false)
			expect(list).toContain("a:purpose")
		})

		it("an incomplete later document still walks field by field, covered by the autofill confirm", () => {
			const steps = deriveGuidedSteps(
				input({ docs: [filled("a"), doc("b")], autofillAllDocuments: true })
			)
			expect(steps.find(s => s.id === "b:autofilled")).toBeUndefined()
			expect(steps.find(s => s.id === "b:purpose")!.coveredBy).toBe("b:autofilled")
		})

		it("without autofill every document is walked", () => {
			const list = ids({ docs: [filled("a"), filled("b")] })
			expect(list).not.toContain("b:autofilled")
			expect(list).toContain("b:purpose")
		})
	})
})
