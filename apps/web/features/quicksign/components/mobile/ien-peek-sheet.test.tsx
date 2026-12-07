import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it } from "vitest"

import { IenPeekSheet } from "./ien-peek-sheet"

afterEach(cleanup)

function renderSheet(extra: Partial<React.ComponentProps<typeof IenPeekSheet>> = {}) {
	return render(
		<IenPeekSheet
			title="Documents"
			meta="1 document · Affidavit.pdf"
			footer={<button type="button">Sign document</button>}
			floatingAction={<button type="button">Open QChat</button>}
			data-testid="sheet"
			{...extra}
		>
			<p>Sheet body</p>
		</IenPeekSheet>
	)
}

describe("IenPeekSheet", () => {
	it("peeks with title, meta, footer and the floating action; body closed", () => {
		renderSheet()
		expect(screen.getByTestId("sheet")).toHaveTextContent("Documents")
		expect(screen.getByTestId("sheet")).toHaveTextContent("1 document · Affidavit.pdf")
		expect(screen.getByRole("button", { name: "Sign document" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Open QChat" })).toBeInTheDocument()
		expect(screen.queryByText("Sheet body")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-peek-sheet-scrim")).not.toBeInTheDocument()
	})

	it("a tap on the header opens it: body and scrim show, the floating action hides", async () => {
		const user = userEvent.setup()
		renderSheet()
		await user.click(screen.getByTestId("ien-peek-sheet-header"))
		expect(screen.getByText("Sheet body")).toBeVisible()
		expect(screen.getByTestId("ien-peek-sheet-scrim")).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Open QChat" })).not.toBeInTheDocument()
		// The footer stays sticky while open.
		expect(screen.getByRole("button", { name: "Sign document" })).toBeInTheDocument()

		await user.click(screen.getByTestId("ien-peek-sheet-scrim"))
		expect(screen.queryByText("Sheet body")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Open QChat" })).toBeInTheDocument()
	})

	it("Escape closes an open sheet", async () => {
		const user = userEvent.setup()
		renderSheet()
		await user.click(screen.getByTestId("ien-peek-sheet-header"))
		await user.keyboard("{Escape}")
		expect(screen.queryByText("Sheet body")).not.toBeInTheDocument()
	})

	it("a swipe up on the header opens it and a swipe down closes it", () => {
		renderSheet()
		const header = screen.getByTestId("ien-peek-sheet-header")
		fireEvent.pointerDown(header, { pointerId: 1, button: 0, clientY: 300 })
		fireEvent.pointerUp(header, { pointerId: 1, button: 0, clientY: 240 })
		fireEvent.click(header)
		expect(screen.getByText("Sheet body")).toBeVisible()

		fireEvent.pointerDown(header, { pointerId: 2, button: 0, clientY: 240 })
		fireEvent.pointerUp(header, { pointerId: 2, button: 0, clientY: 320 })
		fireEvent.click(header)
		expect(screen.queryByText("Sheet body")).not.toBeInTheDocument()
	})
})
