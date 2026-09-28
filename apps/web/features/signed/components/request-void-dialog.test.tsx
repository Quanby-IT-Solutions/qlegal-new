import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { RequestVoidDialog } from "./request-void-dialog"

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "http://api.test" },
}))

function renderDialog(onSubmit = vi.fn()) {
	render(
		<RequestVoidDialog
			open
			onOpenChange={vi.fn()}
			documentTitle="Deed of Sale"
			enpName="Atty. Cruz"
			onSubmit={onSubmit}
		/>
	)
	return onSubmit
}

function pdf(name = "evidence.pdf") {
	return new File(["%PDF-1.4"], name, { type: "application/pdf" })
}

describe("RequestVoidDialog", () => {
	it("submits the reason without an attachment", async () => {
		const user = userEvent.setup()
		const onSubmit = renderDialog()

		await user.type(screen.getByLabelText("Reason"), "Signed under duress")
		await user.click(screen.getByRole("button", { name: "Send void request" }))

		expect(onSubmit).toHaveBeenCalledWith("Signed under duress", null)
	})

	it("passes an attached PDF to onSubmit", async () => {
		const user = userEvent.setup()
		const onSubmit = renderDialog()
		const file = pdf()

		await user.type(screen.getByLabelText("Reason"), "Wrong party")
		await user.upload(screen.getByLabelText("Supporting document (PDF, optional)"), file)
		expect(screen.getByText("evidence.pdf")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Send void request" }))

		expect(onSubmit).toHaveBeenCalledWith("Wrong party", file)
	})

	it("removes an attached PDF", async () => {
		const user = userEvent.setup()
		const onSubmit = renderDialog()

		await user.type(screen.getByLabelText("Reason"), "Wrong party")
		await user.upload(screen.getByLabelText("Supporting document (PDF, optional)"), pdf())
		await user.click(screen.getByRole("button", { name: "Remove" }))

		expect(screen.queryByText("evidence.pdf")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Send void request" }))
		expect(onSubmit).toHaveBeenCalledWith("Wrong party", null)
	})

	it("rejects non-PDF files", async () => {
		const user = userEvent.setup({ applyAccept: false })
		const onSubmit = renderDialog()

		await user.type(screen.getByLabelText("Reason"), "Wrong party")
		await user.upload(
			screen.getByLabelText("Supporting document (PDF, optional)"),
			new File(["png"], "photo.png", { type: "image/png" })
		)

		expect(screen.getByRole("alert")).toHaveTextContent("Attach a PDF file.")
		await user.click(screen.getByRole("button", { name: "Send void request" }))
		expect(onSubmit).toHaveBeenCalledWith("Wrong party", null)
	})
})
