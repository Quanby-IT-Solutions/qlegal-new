import { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import {
	FeeRemarksField,
	quoteLineFeeRemarksForSubmit,
	showSendQuoteFeeRemarks,
	showSendQuoteZeroFeeControls,
} from "./external-paid-quote-statement"

function ControlledRemarks({ required = false }: { required?: boolean }) {
	const [remarks, setRemarks] = useState("")
	return (
		<FeeRemarksField id="enb-remarks" value={remarks} onChange={setRemarks} required={required} />
	)
}

describe("FeeRemarksField", () => {
	it("offers a remarks editor for charged transactions and preserves multiline text", () => {
		const onChange = vi.fn()
		render(<FeeRemarksField id="enb-remarks" value="" onChange={onChange} required={false} />)
		const field = screen.getByLabelText("Remarks")
		expect(field).not.toBeRequired()
		const text = "Original signed copy reviewed.\nCollected at the office."
		fireEvent.change(field, { target: { value: text } })
		expect(onChange).toHaveBeenCalledWith(text)
	})

	it("distinguishes required free-service remarks and retains the waiver presets", () => {
		render(<ControlledRemarks required />)
		expect(screen.getByLabelText("Required remarks")).toBeRequired()
		expect(screen.getByLabelText("Waiver reason")).toBeInTheDocument()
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
