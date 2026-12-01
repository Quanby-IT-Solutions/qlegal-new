import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { EdstQuoteAttach, resizeEdstStampDrafts } from "./edst-quote-attach"

describe("resizeEdstStampDrafts", () => {
	it("copies the last stamp amount and ATC when quantity increases", () => {
		const next = resizeEdstStampDrafts([{ amountPhp: "30", atcCode: "DS114" }], 2)
		expect(next).toEqual([
			{ amountPhp: "30", atcCode: "DS114" },
			{ amountPhp: "30", atcCode: "DS114" },
		])
		expect(next.reduce((sum, stamp) => sum + Number(stamp.amountPhp || 0), 0)).toBe(60)
	})

	it("seeds empty stamps when growing from an empty list", () => {
		expect(resizeEdstStampDrafts([], 1)).toEqual([{ amountPhp: "", atcCode: "" }])
	})

	it("trims stamps when quantity decreases", () => {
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

	it("copies amount and ATC onto the new stamp when quantity increases", async () => {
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
		expect(onStampsChange).toHaveBeenCalledWith([
			{ amountPhp: "30", atcCode: "DS114" },
			{ amountPhp: "30", atcCode: "DS114" },
		])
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

		const input = screen.getByLabelText("ATC code")
		expect(input).toHaveAttribute("placeholder", "e.g. DS2114")
		expect(
			screen.getByText("Letters and numbers only; no spaces or special characters.")
		).toBeVisible()
		fireEvent.change(input, { target: { value: "ds 21-14" } })
		expect(onStampsChange).toHaveBeenLastCalledWith([{ amountPhp: "30", atcCode: "DS2114" }])
	})
})
