import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnbPrincipalHandoffPanel } from "./enb-principal-handoff-panel"

vi.mock("./meeting-payment-qr", () => ({
	MeetingPaymentQrCanvas: ({
		label,
		payload,
	}: {
		label?: string
		payload: string
	}) => <div role="img" aria-label={label} data-payload={payload} />,
}))

const SIGN_URL = "https://notario.ph/sign/very-long-principal-acknowledgement-token"
const writeText = vi.fn().mockResolvedValue(undefined)

describe("EnbPrincipalHandoffPanel", () => {
	beforeEach(() => {
		writeText.mockClear()
		Object.defineProperty(navigator, "clipboard", {
			configurable: true,
			value: { writeText },
		})
	})

	it("renders a stacked layout with a full, copyable signing link", async () => {
		const { container } = render(
			<EnbPrincipalHandoffPanel signUrl={SIGN_URL} principalLabel="the principal" />
		)

		expect(screen.getByText("Sign without opening email")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Open signing page" })).toBeInTheDocument()
		expect(
			screen.getByRole("img", { name: "QR code for the principal to sign the notarial book" })
		).toBeInTheDocument()

		const input = screen.getByRole("textbox", { name: "Signing link" })
		expect(input).toHaveValue(SIGN_URL)
		expect(input).toHaveAttribute("title", SIGN_URL)
		expect(input).toHaveClass("truncate")

		const layout = container.querySelector('[data-slot="enb-handoff-layout"]')
		expect(layout).toHaveClass("flex-col")
		expect(layout?.className.split(/\s+/)).not.toContain("sm:flex-row")

		fireEvent.click(screen.getByRole("button", { name: "Copy signing link" }))
		await waitFor(() => {
			expect(writeText).toHaveBeenCalledWith(SIGN_URL)
		})
		expect(screen.getByRole("button", { name: "Signing link copied" })).toBeInTheDocument()
	})

	it("hides the open button when showOpenButton is false", () => {
		render(
			<EnbPrincipalHandoffPanel
				signUrl={SIGN_URL}
				principalLabel="the principal"
				showOpenButton={false}
			/>
		)

		expect(screen.queryByRole("button", { name: "Open signing page" })).not.toBeInTheDocument()
		expect(screen.getByRole("textbox", { name: "Signing link" })).toHaveValue(SIGN_URL)
	})

	it("opens the signing page with noopener and noreferrer", () => {
		const open = vi.spyOn(window, "open").mockReturnValue(null)
		render(<EnbPrincipalHandoffPanel signUrl={SIGN_URL} principalLabel="the principal" />)
		fireEvent.click(screen.getByRole("button", { name: "Open signing page" }))
		expect(open).toHaveBeenCalledWith(SIGN_URL, "_blank", "noopener,noreferrer")
		open.mockRestore()
	})

	it("renders nothing without a signing URL", () => {
		const { container } = render(<EnbPrincipalHandoffPanel signUrl="" />)
		expect(container).toBeEmptyDOMElement()
	})
})
