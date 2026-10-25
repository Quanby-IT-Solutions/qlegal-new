import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EnterpriseRegistrationContent } from "./enterprise-registration-content"

vi.mock("@/features/home/notarioph-logo", () => ({
	NotarioPhLogo: () => <span>NotarioPH home</span>,
}))
vi.mock("@/features/home/quanby-legal-attribution", () => ({
	QuanbyLegalAttribution: () => <span>Quanby Legal</span>,
}))

async function fillBusinessInformation(user: ReturnType<typeof userEvent.setup>) {
	await user.type(
		screen.getByLabelText(/Registered business \/ organization name/),
		"Example Holdings"
	)
	await user.selectOptions(screen.getByLabelText(/Business registration type/), "Corporation")
	await user.selectOptions(
		screen.getByLabelText(/Industry \/ sector/),
		"Banking and financial services"
	)
	await user.type(screen.getByLabelText(/Business address/), "1 Example Street, Singapore")
	await user.clear(screen.getByLabelText(/Country of registration/))
	await user.type(screen.getByLabelText(/Country of registration/), "Singapore")
	await user.type(screen.getByLabelText(/First name/), "Jane")
	await user.type(screen.getByLabelText(/Last name/), "Tan")
	await user.type(screen.getByLabelText(/Job title \/ designation/), "Operations Director")
	await user.type(screen.getByLabelText(/Official business email/), "jane@example.com")
	await user.type(screen.getByLabelText(/Contact number/), "+65 6123 4567")
}

describe("EnterpriseRegistrationContent", () => {
	it("explains the preview and focuses the first missing business field", async () => {
		const user = userEvent.setup()
		render(<EnterpriseRegistrationContent />)
		expect(
			screen.getByRole("heading", { name: "Enterprise Account Registration" })
		).toBeInTheDocument()
		expect(screen.getByRole("note")).toHaveTextContent(
			"This is a preview. Your details will not be submitted."
		)
		await user.click(screen.getByRole("button", { name: "Continue to requirements" }))
		expect(
			screen.getByText("Registered business / organization name is required.")
		).toBeInTheDocument()
		expect(screen.getByLabelText(/Registered business \/ organization name/)).toHaveFocus()
		await user.type(
			screen.getByLabelText(/Registered business \/ organization name/),
			"Corrected business name"
		)
		expect(screen.getByLabelText(/Registered business \/ organization name/)).toHaveValue(
			"Corrected business name"
		)
		expect(screen.getByLabelText(/Registered business \/ organization name/)).toHaveFocus()
		expect(screen.queryByLabelText("Estimated monthly document volume")).not.toBeInTheDocument()
	})

	it("validates email and website and preserves international business details when navigating back", async () => {
		const user = userEvent.setup()
		render(<EnterpriseRegistrationContent />)
		await fillBusinessInformation(user)
		await user.type(screen.getByLabelText(/Company website/), "ftp://example.com")
		await user.clear(screen.getByLabelText(/Official business email/))
		await user.type(screen.getByLabelText(/Official business email/), "not-an-email")
		await user.click(screen.getByRole("button", { name: "Continue to requirements" }))
		expect(
			screen.getByText("Enter a complete website address starting with https:// or http://.")
		).toBeInTheDocument()
		expect(screen.getByText("Enter a valid business email address.")).toBeInTheDocument()
		await user.clear(screen.getByLabelText(/Company website/))
		await user.type(screen.getByLabelText(/Company website/), "https://example.com")
		await user.clear(screen.getByLabelText(/Official business email/))
		await user.type(screen.getByLabelText(/Official business email/), "jane@example.com")
		await user.click(screen.getByRole("button", { name: "Continue to requirements" }))
		expect(screen.getByRole("heading", { name: "Requirements and consent" })).toHaveFocus()
		await user.click(screen.getByRole("button", { name: "Back", exact: true }))
		expect(screen.getByLabelText(/Registered business \/ organization name/)).toHaveValue(
			"Example Holdings"
		)
		expect(screen.getByLabelText(/Country of registration/)).toHaveValue("Singapore")
		expect(screen.getByLabelText(/Contact number/)).toHaveValue("+65 6123 4567")
		expect(screen.getByLabelText(/Company website/)).toHaveValue("https://example.com")
	})

	it("requires requirements and every consent, then shows an editable preview without sending or storing details", async () => {
		const user = userEvent.setup()
		const fetchSpy = vi.spyOn(globalThis, "fetch")
		const storageSpy = vi.spyOn(Storage.prototype, "setItem")
		render(<EnterpriseRegistrationContent />)
		await fillBusinessInformation(user)
		await user.click(screen.getByRole("button", { name: "Continue to requirements" }))
		await user.click(screen.getByRole("button", { name: "Preview registration" }))
		expect(screen.getByText("Select an estimated monthly volume.")).toBeInTheDocument()
		expect(screen.getByText("Select at least one notarization use case.")).toBeInTheDocument()
		expect(
			screen.getByText("Please agree to the Privacy Policy and Terms of Use.")
		).toBeInTheDocument()
		await user.selectOptions(
			screen.getByLabelText(/Estimated monthly document volume/),
			"51–200 documents"
		)
		await user.click(screen.getByRole("checkbox", { name: "Contracts and agreements" }))
		await user.click(screen.getByRole("checkbox", { name: "API integration" }))
		await user.selectOptions(screen.getByLabelText(/Billing preference/), "Discuss with our team")
		expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("target", "_blank")
		expect(screen.getByRole("link", { name: "Terms of Use" })).toHaveAttribute("target", "_blank")
		await user.click(screen.getByRole("checkbox", { name: /I have read and agree/ }))
		await user.click(screen.getByRole("button", { name: "Preview registration" }))
		expect(
			screen.getByText("Please confirm that you are authorized to represent your organization.")
		).toBeInTheDocument()
		expect(
			screen.getByText("Please acknowledge that review is separate from approval and activation.")
		).toBeInTheDocument()
		await user.click(screen.getByRole("checkbox", { name: /I confirm that I am authorized/ }))
		await user.click(
			screen.getByRole("checkbox", { name: /I understand that an enterprise inquiry/ })
		)
		await user.click(screen.getByRole("button", { name: "Preview registration" }))
		expect(screen.getByRole("heading", { name: "Review your registration preview" })).toHaveFocus()
		expect(
			screen.getByText(
				"No inquiry has been sent. Email verification and enterprise review will be available when submissions open."
			)
		).toBeInTheDocument()
		expect(screen.getByText("Example Holdings")).toBeInTheDocument()
		expect(screen.getByText("jane@example.com")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Edit requirements and consent" }))
		expect(screen.getByRole("checkbox", { name: "API integration" })).toBeChecked()
		expect(screen.getByRole("checkbox", { name: /I confirm that I am authorized/ })).toBeChecked()
		expect(fetchSpy).not.toHaveBeenCalled()
		expect(storageSpy).not.toHaveBeenCalled()
		fetchSpy.mockRestore()
		storageSpy.mockRestore()
	})
})
