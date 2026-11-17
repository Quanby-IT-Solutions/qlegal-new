import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { NOTARIAL_FEE_RENOTARIZATION_REASON } from "@repo/contracts"

import {
	FeeRemarksField,
	quoteLineFeeRemarksForSubmit,
	showSendQuoteFeeRemarks,
	showSendQuoteZeroFeeControls,
} from "./external-paid-quote-statement"

describe("FeeRemarksField", () => {
	it("hides remarks until Other is selected and shows the renamed Re-notarization label", () => {
		const onChange = vi.fn()
		const { rerender } = render(<FeeRemarksField id="enb-remarks" value="" onChange={onChange} />)
		expect(screen.getByRole("combobox", { name: "Rate or reason" })).toBeInTheDocument()
		expect(screen.queryByLabelText("Required remarks")).not.toBeInTheDocument()
		expect(screen.getByText("Choose a rate or reason")).toBeInTheDocument()

		rerender(
			<FeeRemarksField
				id="enb-remarks"
				value={NOTARIAL_FEE_RENOTARIZATION_REASON}
				onChange={onChange}
			/>
		)
		expect(screen.getByRole("combobox", { name: "Rate or reason" })).toHaveTextContent(
			"Re-notarization"
		)
		expect(screen.queryByText(/after the notary/)).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Required remarks")).not.toBeInTheDocument()

		rerender(<FeeRemarksField id="enb-remarks" value="Other" onChange={onChange} />)
		expect(screen.getByLabelText("Required remarks")).toBeRequired()
		expect(screen.getByPlaceholderText("Explain the rate or reason")).toBeInTheDocument()
	})

	it("stores a preset and only shows remarks for Other", async () => {
		const user = userEvent.setup()
		const onChange = vi.fn()
		const { rerender } = render(<FeeRemarksField id="enb-remarks" value="" onChange={onChange} />)
		await user.click(screen.getByRole("combobox", { name: "Rate or reason" }))
		await user.click(await screen.findByRole("option", { name: "Standard Rate" }))
		expect(onChange).toHaveBeenCalledWith("Standard Rate")

		rerender(<FeeRemarksField id="enb-remarks" value="Standard Rate" onChange={onChange} />)
		expect(screen.queryByLabelText("Required remarks")).not.toBeInTheDocument()

		rerender(<FeeRemarksField id="enb-remarks" value="" onChange={onChange} />)
		await user.click(screen.getByRole("combobox", { name: "Rate or reason" }))
		await user.click(await screen.findByRole("option", { name: "Other" }))
		expect(onChange).toHaveBeenCalledWith("Other")

		rerender(<FeeRemarksField id="enb-remarks" value="Other" onChange={onChange} />)
		const field = screen.getByLabelText("Required remarks")
		expect(field).toBeRequired()
		const text = "Original signed copy reviewed.\nCollected at the office."
		fireEvent.change(field, { target: { value: text } })
		expect(onChange).toHaveBeenCalledWith(text)
	})
})

describe("send quote zero-fee controls", () => {
	it("shows remarks for any non-consultation fee and only requires them at ₱0", () => {
		expect(showSendQuoteFeeRemarks(false)).toBe(true)
		expect(showSendQuoteFeeRemarks(true)).toBe(false)
		for (const feePhp of ["", "abc", "0"]) {
			expect(showSendQuoteZeroFeeControls(feePhp, false)).toBe(true)
		}
		expect(showSendQuoteZeroFeeControls("100", false)).toBe(false)
		expect(showSendQuoteZeroFeeControls("0", true)).toBe(false)
		expect(
			quoteLineFeeRemarksForSubmit({
				feePhp: "100",
				feeRemarks: "  Kept for the book  ",
				isConsultation: false,
			})
		).toBe("Kept for the book")
		expect(
			quoteLineFeeRemarksForSubmit({
				feePhp: "0",
				feeRemarks: "  Kept for the book  ",
				isConsultation: false,
			})
		).toBe("Kept for the book")
		expect(
			quoteLineFeeRemarksForSubmit({
				feePhp: "",
				feeRemarks: "Kept for the book",
				isConsultation: false,
			})
		).toBe("Kept for the book")
		expect(
			quoteLineFeeRemarksForSubmit({
				feePhp: "100",
				feeRemarks: "Kept for the book",
				isConsultation: true,
			})
		).toBe("Kept for the book")
		expect(
			quoteLineFeeRemarksForSubmit({
				feePhp: "100",
				feeRemarks: "   ",
				isConsultation: false,
			})
		).toBeNull()
	})
})
