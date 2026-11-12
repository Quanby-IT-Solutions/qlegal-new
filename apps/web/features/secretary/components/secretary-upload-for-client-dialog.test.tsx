import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SecretaryUploadForClientDialog } from "./secretary-upload-for-client-dialog"

vi.mock("@/features/document-review/components/documents-upload-step", () => ({
	DocumentsUploadStep: () => <div>Documents</div>,
}))

vi.mock("@/features/document-review/components/on-behalf-upload-document-details-step", () => ({
	OnBehalfUploadDocumentDetailsStep: () => <div>Document details form</div>,
}))

vi.mock("@/features/secretary/api/secretary.hooks", () => ({
	useCreateSecretaryDocumentReviewMutation: () => ({ mutate: vi.fn(), isPending: false }),
	useSecretaryAssignedEnpsQuery: () => ({ data: [], isPending: false }),
	useSecretaryFirmClientsQuery: () => ({ data: [], isPending: false }),
}))

describe("SecretaryUploadForClientDialog", () => {
	it("has no admission-mode picker", async () => {
		const user = userEvent.setup()
		render(<SecretaryUploadForClientDialog />)
		await user.click(screen.getByRole("button", { name: "Upload for client" }))

		expect(screen.getByText("All signers join one shared session.")).toBeVisible()
		expect(screen.queryByLabelText("Signer admission (REN)")).not.toBeInTheDocument()
		expect(screen.queryByText(/queued one-at-a-time/i)).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Next: Document details" })).toBeDisabled()
	})
})
