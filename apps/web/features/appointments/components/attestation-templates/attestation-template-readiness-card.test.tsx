import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { AttestationTemplateReadinessCard } from "./attestation-template-readiness-card"

vi.mock("./attestation-template-editor-dialog", () => ({
	AttestationTemplateEditorDialog: ({ open }: { open: boolean }) =>
		open ? <div>Set attestation editor</div> : null,
}))

describe("AttestationTemplateReadinessCard", () => {
	it("blocks with Set attestation template and opens the editor", async () => {
		const user = userEvent.setup()
		render(
			<AttestationTemplateReadinessCard
				compact
				readiness={{
					ready: false,
					missing: [
						{
							notarizationType: "jurat",
							role: "enp",
							sessionMode: "remote",
							signingMode: "live",
							label: "Jurat (ENP)",
						},
					],
				}}
			/>
		)

		expect(screen.getByText("Missing attestation template")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Set attestation template" }))
		expect(screen.getByText("Set attestation editor")).toBeInTheDocument()
	})
})
