import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EdstQuoteAttach, resizeEdstStampDrafts } from "./edst-quote-attach"

describe("resizeEdstStampDrafts", () => {
	it("keeps one shared per-stamp amount/ATC row when quantity increases", () => {
		const next = resizeEdstStampDrafts([{ amountPhp: "30", atcCode: "DS114" }], 2)
		expect(next).toEqual([{ amountPhp: "30", atcCode: "DS114" }])
	})

	it("seeds an empty shared stamp when growing from an empty list", () => {
		expect(resizeEdstStampDrafts([], 1)).toEqual([{ amountPhp: "", atcCode: "" }])
	})

	it("keeps the first per-stamp amount when collapsing multiple rows", () => {
		expect(
			resizeEdstStampDrafts(
				[
					{ amountPhp: "30", atcCode: "DS114" },
					{ amountPhp: "30", atcCode: "DS114" },
				],
				1
			)
		).toEqual([{ amountPhp: "30", atcCode: "DS114" }])
	})
})

describe("EdstQuoteAttach", () => {
	it("disables removing stamps below minCount", async () => {
		const user = userEvent.setup()
		const onCountChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				minCount={1}
				stamps={[{ amountPhp: "30", atcCode: "DS200" }]}
				onCountChange={onCountChange}
			/>
		)

		const remove = screen.getByRole("button", { name: "Remove eDST stamp" })
		expect(remove).toBeDisabled()
		await user.click(remove)
		expect(onCountChange).not.toHaveBeenCalled()
	})

	it("allows removing stamps down to zero when minCount is 0", async () => {
		const user = userEvent.setup()
		const onCountChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				minCount={0}
				stamps={[{ amountPhp: "30", atcCode: "DS200" }]}
				onCountChange={onCountChange}
			/>
		)

		await user.click(screen.getByRole("button", { name: "Remove eDST stamp" }))
		expect(onCountChange).toHaveBeenCalledWith(0)
	})

	it("increments quantity through onCountChange only", async () => {
		const user = userEvent.setup()
		const onCountChange = vi.fn()
		const onStampsChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				stamps={[{ amountPhp: "30", atcCode: "DS114" }]}
				onCountChange={onCountChange}
				onStampsChange={onStampsChange}
			/>
		)

		await user.click(screen.getByRole("button", { name: "Add eDST stamp" }))
		expect(onCountChange).toHaveBeenCalledWith(2)
		expect(onStampsChange).not.toHaveBeenCalled()
	})

	it("shows amount × quantity as the charged DST total", () => {
		render(<EdstQuoteAttach editable count={3} stamps={[{ amountPhp: "30", atcCode: "DS114" }]} />)

		expect(screen.getByText("Includes ₱90 DST in the notarial fee (₱30 × 3 stamps).")).toBeVisible()
	})

	it("accepts letters and numbers and explains the expected format", async () => {
		const onStampsChange = vi.fn()
		render(
			<EdstQuoteAttach
				editable
				count={1}
				stamps={[{ amountPhp: "30", atcCode: "" }]}
				onStampsChange={onStampsChange}
			/>
		)

		const input = screen.getByLabelText("Amount per stamp (PHP)")
		expect(input).toBeVisible()
		expect(screen.getByLabelText("ATC code")).toHaveAttribute("placeholder", "e.g. DS2114")
		expect(
			screen.getByText("Letters and numbers only; no spaces or special characters.")
		).toBeVisible()
		fireEvent.change(screen.getByLabelText("ATC code"), { target: { value: "ds 21-14" } })
		expect(onStampsChange).toHaveBeenLastCalledWith([{ amountPhp: "30", atcCode: "DS2114" }])
	})

	it("says the DST is added to the quote total when charged separately (RON-223 CTC)", () => {
		render(
			<EdstQuoteAttach
				editable
				chargedSeparately
				count={2}
				stamps={[{ amountPhp: "30", atcCode: "DS114" }]}
			/>
		)

		expect(screen.getByText("Adds ₱60 DST to the quote total (₱30 × 2 stamps).")).toBeVisible()
	})
})
