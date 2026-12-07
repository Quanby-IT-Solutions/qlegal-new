import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { IenMobileHowSigningWorks, IenMobilePartyLinkRow } from "./ien-parties-mobile"

vi.mock("@/features/appointments/components/meeting/enb-principal-handoff-panel", () => ({
	EnbPrincipalHandoffPanel: ({
		signUrl,
		principalLabel,
		showOpenButton,
	}: {
		signUrl: string
		principalLabel: string
		showOpenButton?: boolean
	}) => (
		<div data-testid="handoff" data-open-button={String(showOpenButton)}>
			Sign without opening email · {principalLabel} · {signUrl}
		</div>
	),
}))

vi.mock("../ien-document-preview", () => ({ IenDocumentPreview: () => null }))

afterEach(cleanup)

const URL = "https://notario.ph/appointments/apt-1/ien-sign?documentFileId=f1&role=principal"

describe("IenMobilePartyLinkRow", () => {
	it("waiting: shows the chip, the link, copy and a QR button that opens the QR sheet", async () => {
		const user = userEvent.setup()
		render(
			<IenMobilePartyLinkRow
				roleLabel="Principal"
				name="clients Testing"
				status="waiting"
				signUrl={URL}
				qrLabel="QR code for clients Testing to sign the document"
			/>
		)

		const row = screen.getByTestId("ien-mobile-party-row")
		expect(row).toHaveTextContent("Principal: clients Testing")
		expect(within(row).getByText("Waiting")).toBeInTheDocument()
		expect(within(row).getByRole("textbox", { name: "Signing link" })).toHaveValue(URL)
		expect(within(row).getByRole("button", { name: "Copy signing link" })).toBeInTheDocument()
		expect(screen.queryByTestId("handoff")).not.toBeInTheDocument()

		await user.click(within(row).getByRole("button", { name: "Show QR code for clients Testing" }))
		const sheet = await screen.findByTestId("ien-mobile-qr-sheet")
		const handoff = within(sheet).getByTestId("handoff")
		expect(handoff).toHaveTextContent("Sign without opening email · clients Testing")
		expect(handoff).toHaveAttribute("data-open-button", "false")
	})

	it("signed: Signed chip and no link", () => {
		render(
			<IenMobilePartyLinkRow
				roleLabel="Principal"
				name="clients Testing"
				status="signed"
				signUrl={URL}
				qrLabel="QR"
			/>
		)

		expect(screen.getByText("Signed")).toBeInTheDocument()
		expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /QR code/ })).not.toBeInTheDocument()
	})

	it("locked witness: Locked chip with the short unlock line and no link", () => {
		render(
			<IenMobilePartyLinkRow
				roleLabel="Witness"
				name="Ana Reyes"
				status="locked"
				signUrl={URL}
				qrLabel="QR"
			/>
		)

		expect(screen.getByText("Witness: Ana Reyes")).toBeInTheDocument()
		expect(screen.getByText("Locked")).toBeInTheDocument()
		expect(screen.getByText("Unlocks after the principal finishes")).toBeInTheDocument()
		expect(screen.queryByRole("textbox")).not.toBeInTheDocument()
	})
})

describe("IenMobileHowSigningWorks", () => {
	it("keeps the explainer collapsed until opened", async () => {
		const user = userEvent.setup()
		render(
			<IenMobileHowSigningWorks>
				<p>Order: parties sign their assigned documents</p>
			</IenMobileHowSigningWorks>
		)

		const trigger = screen.getByRole("button", { name: "How signing works" })
		expect(trigger).toHaveAttribute("aria-expanded", "false")
		await user.click(trigger)
		expect(trigger).toHaveAttribute("aria-expanded", "true")
		expect(screen.getByText(/Order: parties sign/)).toBeInTheDocument()
	})
})
