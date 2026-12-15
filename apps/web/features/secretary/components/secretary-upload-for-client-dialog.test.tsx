import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	hasCompleteOnBehalfDocumentPayloads,
	SecretaryUploadForClientDialog,
} from "./secretary-upload-for-client-dialog"

const mutate = vi.fn()

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}))

vi.mock("@/features/document-review/components/documents-upload-step", () => ({
	DocumentsUploadStep: () => <div>Documents</div>,
}))

const validate = vi.fn(() => true)
const buildDocuments = vi.fn(() => [
	{
		fileObjectId: "file_1",
		displayName: "SPA.pdf",
		purposeOfNotarization: "Bank requirement",
		notarizationType: "acknowledgment",
		signingDetails: {
			mode: "live",
			partyStructure: "individual",
			principalCapacity: "individual",
			parties: [],
		},
	},
])

vi.mock("@/features/document-review/components/on-behalf-upload-document-details-step", () => ({
	OnBehalfUploadDocumentDetailsStep: ({
		ref,
		hideUploaderNotSigner,
	}: {
		hideUploaderNotSigner?: boolean
		ref?: React.Ref<{
			validate: () => boolean
			buildDocuments: () => unknown[]
			collectErrors: () => string[]
		}>
	}) => {
		if (typeof ref === "object" && ref) {
			ref.current = {
				validate,
				buildDocuments,
				collectErrors: () => [],
			}
		}
		return (
			<div>
				Document details form
				{hideUploaderNotSigner ? <span>not-signer hidden</span> : null}
			</div>
		)
	},
}))

vi.mock("@/features/secretary/api/secretary.hooks", () => ({
	useCreateSecretaryDocumentReviewMutation: () => ({
		mutate,
		isPending: false,
		reset: vi.fn(),
		error: null,
	}),
	useSecretaryAssignedEnpsQuery: () => ({
		data: [{ id: "enp_1", name: "Atty. Rivera" }],
		isPending: false,
	}),
	useSecretaryFirmClientsQuery: () => ({
		data: [{ id: "client_1", name: "clients Testing", email: "client@example.com" }],
		isPending: false,
	}),
}))

vi.mock("@/features/document-review/lib/group-uploaded-documents-by-type", async importOriginal => {
	const actual =
		await importOriginal<
			typeof import("@/features/document-review/lib/group-uploaded-documents-by-type")
		>()
	return {
		...actual,
		canSubmitDocumentUpload: () => true,
	}
})

describe("hasCompleteOnBehalfDocumentPayloads", () => {
	it("rejects bare file-only payloads that skip document details", () => {
		expect(
			hasCompleteOnBehalfDocumentPayloads([
				{ fileObjectId: "file_1", displayName: "SPA.pdf" } as never,
			])
		).toBe(false)
	})

	it("accepts payloads with purpose, notarial act, and signing details", () => {
		expect(
			hasCompleteOnBehalfDocumentPayloads([
				{
					fileObjectId: "file_1",
					purposeOfNotarization: "Bank requirement",
					notarizationType: "acknowledgment",
					signingDetails: {
						mode: "live",
						partyStructure: "individual",
						principalCapacity: "individual",
						parties: [],
					},
				} as never,
			])
		).toBe(true)
	})
})

describe("SecretaryUploadForClientDialog", () => {
	beforeEach(() => {
		mutate.mockClear()
		validate.mockClear()
		buildDocuments.mockClear()
	})

	it("has no admission-mode picker on the upload step", async () => {
		const user = userEvent.setup()
		render(<SecretaryUploadForClientDialog />)
		await user.click(screen.getByRole("button", { name: "Upload for client" }))

		expect(screen.getByText("All signers join one shared session.")).toBeVisible()
		expect(screen.queryByLabelText("Signer admission (REN)")).not.toBeInTheDocument()
		expect(screen.queryByText(/queued one-at-a-time/i)).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next" })).toBeEnabled()
		expect(screen.queryByRole("button", { name: "Create request" })).not.toBeInTheDocument()
	})

	it("opens Document details after Next and only then offers Create request", async () => {
		const user = userEvent.setup()
		render(<SecretaryUploadForClientDialog />)
		await user.click(screen.getByRole("button", { name: "Upload for client" }))

		await user.click(screen.getByRole("combobox", { name: /ENP/i }))
		await user.click(await screen.findByRole("option", { name: "Atty. Rivera" }))
		await user.click(screen.getByRole("option", { name: /clients Testing/i }))

		const next = screen.getByRole("button", { name: "Next" })
		expect(next).toBeEnabled()
		expect(screen.queryByRole("heading", { name: "Document details" })).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Create request" })).not.toBeInTheDocument()

		await user.click(next)

		expect(screen.getByRole("heading", { name: "Document details" })).toBeVisible()
		expect(
			screen.getByText(
				/Fill in the same document type, notarial act, purpose, and signing parties/i
			)
		).toBeVisible()
		expect(screen.getByText("Document details form")).toBeVisible()
		// The client's "I'm not a signer" choice is not offered to the secretary.
		expect(screen.getByText("not-signer hidden")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Create request" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Back to upload" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Next" })).not.toBeInTheDocument()
	})
})
