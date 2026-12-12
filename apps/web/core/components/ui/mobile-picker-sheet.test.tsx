import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { DocumentInstrumentSelect } from "@/core/components/document-instrument-select"
import {
	SearchableSelectScope,
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
} from "@/core/components/ui/select"

const OPTIONS = [
	{ value: "poa", label: "Powers of Attorney (POAs)" },
	{ value: "sworn", label: "Sworn Statements" },
	{ value: "deed", label: "Real Estate Deeds" },
]

function setWidth(value: number) {
	Object.defineProperty(window, "innerWidth", { configurable: true, value })
	window.dispatchEvent(new Event("resize"))
}

function tap(element: HTMLElement) {
	fireEvent.pointerDown(element, { pointerId: 1, button: 0, clientX: 10, clientY: 10 })
	fireEvent.pointerUp(element, { pointerId: 1, button: 0, clientX: 10, clientY: 10 })
}

function renderDocumentType(onSelectedChange = vi.fn(), mobileSheet = true) {
	render(
		<SearchableSelectScope mobileSheet={mobileSheet}>
			<DocumentInstrumentSelect
				id="doc-type"
				label=""
				selected=""
				customTitle=""
				onSelectedChange={onSelectedChange}
				onCustomTitleChange={vi.fn()}
				options={OPTIONS}
			/>
		</SearchableSelectScope>
	)
	return onSelectedChange
}

describe("mobile picker sheet", () => {
	const width = window.innerWidth
	beforeEach(() => {
		setWidth(390)
		// cmdk scrolls the active option into view; jsdom has no layout.
		Element.prototype.scrollIntoView = vi.fn()
	})
	afterEach(() => setWidth(width))

	it("opens document type as a bottom sheet without focusing the search", async () => {
		const onSelectedChange = renderDocumentType()
		fireEvent.click(screen.getByRole("combobox"))
		const sheet = await screen.findByRole("dialog", { name: "Select document type" })
		const search = within(sheet).getByRole("searchbox", { name: "Search document types…" })
		await waitFor(() => expect(sheet.contains(document.activeElement)).toBe(true))
		expect(search).not.toHaveFocus()
		expect(within(sheet).getByRole("button", { name: "Close" })).toBeInTheDocument()

		fireEvent.change(search, { target: { value: "sworn" } })
		expect(within(sheet).getAllByRole("option")).toHaveLength(1)
		tap(within(sheet).getByRole("option", { name: "Sworn Statements" }))
		expect(onSelectedChange).toHaveBeenCalledWith("sworn")
		await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
	})

	it("picks on one tap while the search keeps focus, and a scroll picks nothing", async () => {
		const onSelectedChange = renderDocumentType()
		fireEvent.click(screen.getByRole("combobox"))
		const sheet = await screen.findByRole("dialog", { name: "Select document type" })
		const search = within(sheet).getByRole("searchbox")
		search.focus()
		const option = within(sheet).getByRole("option", { name: "Real Estate Deeds" })

		fireEvent.pointerDown(option, { pointerId: 2, button: 0, clientX: 10, clientY: 10 })
		fireEvent.pointerMove(option, { pointerId: 2, clientX: 10, clientY: 60 })
		fireEvent.pointerUp(option, { pointerId: 2, button: 0, clientX: 10, clientY: 60 })
		expect(onSelectedChange).not.toHaveBeenCalled()

		const down = fireEvent.pointerDown(option, { pointerId: 3, button: 0 })
		expect(down).toBe(false)
		expect(search).toHaveFocus()
		fireEvent.pointerUp(option, { pointerId: 3, button: 0 })
		expect(onSelectedChange).toHaveBeenCalledWith("deed")
	})

	it("opens a searchable select as a sheet titled by its field", async () => {
		const onValueChange = vi.fn()
		render(
			<SearchableSelectScope mobileSheet>
				<Select value="acknowledgment" onValueChange={onValueChange}>
					<SelectTrigger aria-label="Notarial act">Acknowledgment</SelectTrigger>
					<SelectContent>
						<SelectItem value="acknowledgment">Acknowledgment</SelectItem>
						<SelectItem value="jurat">Jurat</SelectItem>
					</SelectContent>
				</Select>
			</SearchableSelectScope>
		)
		fireEvent.click(screen.getByRole("combobox", { name: "Notarial act" }))
		const sheet = await screen.findByRole("dialog", { name: "Notarial act" })
		expect(within(sheet).getByRole("searchbox", { name: "Search options…" })).toBeInTheDocument()
		expect(within(sheet).getByRole("option", { name: "Acknowledgment" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		tap(within(sheet).getByRole("option", { name: "Jurat" }))
		expect(onValueChange).toHaveBeenCalledWith("jurat")
	})

	it("keeps the popover on desktop and on pages that did not opt in", async () => {
		setWidth(1280)
		renderDocumentType()
		fireEvent.click(screen.getByRole("combobox"))
		expect(await screen.findByPlaceholderText("Search document types…")).toBeInTheDocument()
		expect(screen.queryByTestId("mobile-picker-sheet")).not.toBeInTheDocument()
	})

	it("keeps the popover on mobile when the page did not opt in", async () => {
		renderDocumentType(vi.fn(), false)
		fireEvent.click(screen.getByRole("combobox"))
		expect(await screen.findByPlaceholderText("Search document types…")).toBeInTheDocument()
		expect(screen.queryByTestId("mobile-picker-sheet")).not.toBeInTheDocument()
	})
})
