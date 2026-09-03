import "@testing-library/jest-dom/vitest"

import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AttestationTemplateProfileCard } from "./attestation-template-profile-card"

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	asAttestationTemplateList: (data: unknown) => data ?? { templates: [] },
	useIenAttestationTemplatesQuery: () => ({
		data: {
			templates: [
				{
					notarizationType: "jurat",
					sessionMode: "hybrid",
					role: "enp",
					signingMode: "live",
					content: "Custom jurat text",
					customized: true,
				},
			],
		},
		isLoading: false,
	}),
}))

vi.mock(
	"@/features/appointments/components/attestation-templates/attestation-template-editor-dialog",
	() => ({
		AttestationTemplateEditorDialog: ({
			open,
			initialNotarizationType,
			initialSessionMode,
		}: {
			open: boolean
			initialNotarizationType?: string
			initialSessionMode?: string
		}) =>
			open ? (
				<div role="dialog">
					Set attestation template for {initialNotarizationType} / {initialSessionMode}
				</div>
			) : null,
	})
)

describe("AttestationTemplateProfileCard", () => {
	it("opens an act editor for the selected session tab", async () => {
		const user = userEvent.setup()

		render(<AttestationTemplateProfileCard />)

		expect(screen.getByText("Attestation Template")).toBeInTheDocument()
		expect(screen.getByText("Acknowledgment")).toBeInTheDocument()

		await user.click(screen.getByRole("tab", { name: "Hybrid" }))
		const editButtons = within(document.body).getAllByRole("button", { name: "Edit" })
		await user.click(editButtons[1]!)

		expect(screen.getByRole("dialog")).toHaveTextContent(
			"Set attestation template for jurat / hybrid"
		)
	})
})
