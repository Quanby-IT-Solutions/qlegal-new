import * as React from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AppointmentEdstDocument } from "@repo/contracts"

import {
	EDST_PAID_AT_REQUIRED_ERROR,
	EDST_TXN_REQUIRED_ERROR,
} from "@/features/edst/lib/edst-paid-at-datetime"

import { EnpConfirmedEdstSheet } from "./enp-confirmed-edst-sheet"

const mutateAsync = vi.hoisted(() => vi.fn())
const queryState = vi.hoisted(() => ({
	data: undefined as
		| {
				editable: boolean
				documents: AppointmentEdstDocument[]
		  }
		| undefined,
}))

vi.mock("@/features/edst/api/edst.hooks", () => ({
	useEdstDocumentsQuery: () => queryState,
	useUpdateEdstDocumentMutation: () => ({
		mutateAsync,
		isPending: false,
	}),
}))

const unsavedDocument: AppointmentEdstDocument = {
	fileObjectId: "file-1",
	displayName: "Affidavit-of-Loss.pdf",
	documentType: "Affidavit of Loss",
	edstCount: 1,
	quotedAmountPhp: 30,
	amountPhp: 30,
	atcCode: "DS114",
	transactionNo: null,
	paidAt: null,
	entryNumber: "70-058-12-2026",
	entryNumberLocked: true,
}

beforeEach(() => {
	mutateAsync.mockReset()
	mutateAsync.mockResolvedValue({
		...unsavedDocument,
		transactionNo: "25-0000184-0000417",
		paidAt: "2026-12-05T08:23:00.000Z",
		entryNumberLocked: true,
	})
	queryState.data = { editable: true, documents: [unsavedDocument] }
	Element.prototype.scrollIntoView = vi.fn()
})

describe("EnpConfirmedEdstSheet", () => {
	it("opens as a sheet with the compact fields and a datetime-local payment input capped at now", () => {
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={() => {}}
			/>
		)

		expect(screen.getByTestId("enp-confirmed-edst-sheet")).toBeVisible()
		expect(screen.getByText("BIR eDST receipt details")).toBeVisible()
		expect(screen.getByText("Needs details")).toBeVisible()
		expect(screen.getByText("1 Affidavit-of-Loss.pdf")).toBeVisible()
		expect(screen.getByLabelText("Amount paid (PHP)")).toHaveValue("30")
		expect(screen.getByLabelText("ATC code")).toHaveValue("DS114")
		expect(screen.getByLabelText("eDST transaction no.")).toHaveValue("")
		const paidAt = screen.getByLabelText("BIR payment date & time (PHT)")
		expect(paidAt).toHaveAttribute("type", "datetime-local")
		expect(paidAt.getAttribute("max")).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
		expect(screen.getByRole("button", { name: "Save eDST details" })).toBeEnabled()
		expect(screen.queryByText(/enter the BIR eDST receipt payment details for each document type/)).not.toBeInTheDocument()
		expect(screen.queryByLabelText("BIR payment date")).not.toBeInTheDocument()
	})

	it("scrolls to and focuses the first missing field, and shows inline errors", async () => {
		const user = userEvent.setup()
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={() => {}}
			/>
		)

		await user.click(screen.getByRole("button", { name: "Save eDST details" }))

		expect(screen.getByText(EDST_TXN_REQUIRED_ERROR)).toBeVisible()
		expect(screen.getByText(EDST_PAID_AT_REQUIRED_ERROR)).toBeVisible()
		const txn = screen.getByLabelText("eDST transaction no.")
		expect(txn).toHaveAttribute("aria-invalid", "true")
		expect(screen.getByLabelText("BIR payment date & time (PHT)")).toHaveAttribute(
			"aria-invalid",
			"true"
		)
		expect(txn).toHaveFocus()
		expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
		expect(mutateAsync).not.toHaveBeenCalled()
	})

	it("converts the datetime-local value into the existing PHT paidAt payload on save", async () => {
		const user = userEvent.setup()
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={() => {}}
			/>
		)

		await user.type(screen.getByLabelText("eDST transaction no."), "25-0000184-0000417")
		const paidAt = screen.getByLabelText("BIR payment date & time (PHT)")
		await user.clear(paidAt)
		await user.type(paidAt, "2026-12-05T16:23")
		await user.click(screen.getByRole("button", { name: "Save eDST details" }))

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
		expect(mutateAsync).toHaveBeenCalledWith(
			expect.objectContaining({
				id: "apt-1",
				fileObjectId: "file-1",
				transactionNo: "25-0000184-0000417",
				paidAt: "2026-12-05T16:23:00+08:00",
				amountPhp: 30,
				atcCode: "DS114",
			})
		)
	})

	const savedDocument: AppointmentEdstDocument = {
		...unsavedDocument,
		transactionNo: "25-0000184-0000417",
		paidAt: "2026-12-05T08:23:00.000Z",
		entryNumberLocked: true,
	}

	async function fillAndSave(user: ReturnType<typeof userEvent.setup>) {
		await user.type(screen.getByLabelText("eDST transaction no."), "25-0000184-0000417")
		const paidAt = screen.getByLabelText("BIR payment date & time (PHT)")
		await user.clear(paidAt)
		await user.type(paidAt, "2026-12-05T16:23")
		await user.click(screen.getByRole("button", { name: "Save eDST details" }))
	}

	function ControlledSheet({
		onOpenChange,
	}: {
		onOpenChange: (open: boolean) => void
	}) {
		const [open, setOpen] = React.useState(true)
		return (
			<>
				<button type="button" onClick={() => setOpen(true)}>
					Reopen eDST
				</button>
				<EnpConfirmedEdstSheet
					source="appointment"
					id="apt-1"
					open={open}
					onOpenChange={next => {
						onOpenChange(next)
						setOpen(next)
					}}
				/>
			</>
		)
	}

	it("closes the sheet after a successful save, and can be closed again after reopening with the saved values", async () => {
		const user = userEvent.setup()
		const onOpenChange = vi.fn()
		render(<ControlledSheet onOpenChange={onOpenChange} />)

		await fillAndSave(user)

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
		await waitFor(() =>
			expect(screen.queryByTestId("enp-confirmed-edst-sheet")).not.toBeInTheDocument()
		)

		queryState.data = { editable: true, documents: [savedDocument] }
		await user.click(screen.getByRole("button", { name: "Reopen eDST" }))

		expect(screen.getByTestId("enp-confirmed-edst-sheet")).toBeVisible()
		expect(screen.getByLabelText("eDST transaction no.")).toHaveValue("25-0000184-0000417")
		await user.click(screen.getByRole("button", { name: "Close" }))
		expect(onOpenChange).toHaveBeenLastCalledWith(false)
		await waitFor(() =>
			expect(screen.queryByTestId("enp-confirmed-edst-sheet")).not.toBeInTheDocument()
		)
	})

	it("can still be closed after a failed save", async () => {
		mutateAsync.mockRejectedValue(new Error("Could not save eDST details."))
		const user = userEvent.setup()
		const onOpenChange = vi.fn()
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={onOpenChange}
			/>
		)

		await fillAndSave(user)

		await waitFor(() => expect(mutateAsync).toHaveBeenCalledTimes(1))
		expect(screen.getByText("Could not save eDST details.")).toBeVisible()
		expect(screen.getByTestId("enp-confirmed-edst-sheet")).toBeVisible()
		expect(onOpenChange).not.toHaveBeenCalled()
		await user.click(screen.getByRole("button", { name: "Close" }))
		expect(onOpenChange.mock.calls.at(-1)?.[0]).toBe(false)
	})

	it("scrolls the focused field into view after the keyboard has time to open", async () => {
		const user = userEvent.setup()
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={() => {}}
			/>
		)

		const txn = screen.getByLabelText("eDST transaction no.")
		vi.mocked(Element.prototype.scrollIntoView).mockClear()
		await user.click(txn)
		expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled()
		await waitFor(() =>
			expect(Element.prototype.scrollIntoView).toHaveBeenCalledWith({ block: "center" })
		)
	})

	it("caps the sheet and makes the fields scroll independently of the Save footer", () => {
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={() => {}}
			/>
		)

		expect(screen.getByTestId("enp-confirmed-edst-sheet")).toHaveClass("max-h-[90dvh]")
		expect(screen.getByTestId("enp-confirmed-edst-sheet-body")).toHaveClass(
			"overflow-y-auto",
			"overscroll-contain"
		)
	})

	it("collapses the preview to a Show preview toggle while a field is focused and restores it on blur, keeping the header", async () => {
		const user = userEvent.setup()
		render(
			<EnpConfirmedEdstSheet
				source="appointment"
				id="apt-1"
				open
				onOpenChange={() => {}}
			/>
		)

		expect(screen.getByText("Notarial certificate eDST preview")).toBeVisible()
		expect(screen.queryByRole("button", { name: "Show preview" })).not.toBeInTheDocument()

		await user.click(screen.getByLabelText("eDST transaction no."))
		expect(screen.queryByText("Notarial certificate eDST preview")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Show preview" })).toBeVisible()
		expect(screen.getByText("BIR eDST receipt details")).toBeVisible()
		expect(screen.getByRole("button", { name: "Close" })).toBeVisible()
		expect(screen.getByRole("button", { name: "Save eDST details" })).toBeVisible()

		// Moving to another field keeps it collapsed (the blur is debounced).
		await user.click(screen.getByLabelText("BIR payment date & time (PHT)"))
		expect(screen.queryByText("Notarial certificate eDST preview")).not.toBeInTheDocument()

		await user.click(screen.getByText("BIR eDST receipt details"))
		await waitFor(() =>
			expect(screen.getByText("Notarial certificate eDST preview")).toBeVisible()
		)
		expect(screen.queryByRole("button", { name: "Show preview" })).not.toBeInTheDocument()
	})

	it("pins the sheet to the visual viewport while the keyboard is open", async () => {
		const viewport = Object.assign(new EventTarget(), { height: 800, offsetTop: 0 })
		const innerHeight = Object.getOwnPropertyDescriptor(window, "innerHeight")
		Object.defineProperty(window, "visualViewport", { configurable: true, value: viewport })
		Object.defineProperty(window, "innerHeight", { configurable: true, value: 800 })
		try {
			render(
				<EnpConfirmedEdstSheet
					source="appointment"
					id="apt-1"
					open
					onOpenChange={() => {}}
				/>
			)
			const sheet = screen.getByTestId("enp-confirmed-edst-sheet")
			expect(sheet.style.height).toBe("")
			expect(sheet.style.maxHeight).toBe("720px")

			viewport.height = 420
			viewport.offsetTop = 30
			viewport.dispatchEvent(new Event("resize"))
			await waitFor(() => expect(sheet.style.height).toBe("412px"))
			expect(sheet.style.top).toBe("38px")
			expect(sheet.style.bottom).toBe("auto")
			expect(sheet.style.maxHeight).toBe("412px")

			viewport.height = 800
			viewport.offsetTop = 0
			viewport.dispatchEvent(new Event("resize"))
			await waitFor(() => expect(sheet.style.height).toBe(""))
			expect(sheet.style.top).toBe("")
		} finally {
			delete (window as { visualViewport?: unknown }).visualViewport
			if (innerHeight) Object.defineProperty(window, "innerHeight", innerHeight)
		}
	})
})
