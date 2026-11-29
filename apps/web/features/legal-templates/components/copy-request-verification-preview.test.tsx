import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { buildCopyRequestLetterModel } from "@repo/contracts"

import { defaultCopyRequestVerification } from "@/features/legal-templates/types"

import {
	CTC_LETTERHEAD_LOGOS,
	CopyRequestVerificationPreview,
} from "./copy-request-verification-form-dialog"

describe("Copy Request preview (RON-140)", () => {
	const data = {
		...defaultCopyRequestVerification,
		dateOfRequest: "November 29, 2026",
		requestingPartyName: "Juan Dela Cruz",
		enpName: "Atty. Ana Santos",
		purpose: "due diligence",
	}

	it("shows the branded letterhead (NotarioPH left, Quanby Legal right)", () => {
		render(<CopyRequestVerificationPreview data={data} />)
		const logos = screen.getByTestId("ctc-letterhead").querySelectorAll("img")
		expect([...logos].map(img => img.getAttribute("src"))).toEqual([
			CTC_LETTERHEAD_LOGOS.notario,
			CTC_LETTERHEAD_LOGOS.quanby,
		])
	})

	it("renders every line of the shared model the signed PDF uses", () => {
		const { container } = render(<CopyRequestVerificationPreview data={data} />)
		const text = container.textContent ?? ""
		const model = buildCopyRequestLetterModel(data)
		for (const line of [
			model.subject,
			model.salutation,
			model.intro,
			model.confirmationsIntro,
			...model.confirmations,
			...model.paragraphs,
			model.valediction,
			model.signatory.name,
			...model.details.map(row => `${row.label}: ${row.value}`),
		]) {
			expect(text).toContain(line)
		}
	})
})