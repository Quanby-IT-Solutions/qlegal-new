import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { CreateTransactionPage } from "./create-transaction-page"

const state = vi.hoisted(() => ({ query: "", form: vi.fn(), push: vi.fn() }))
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: state.push }),
	useSearchParams: () => new URLSearchParams(state.query),
}))
vi.mock("@/core/components/enotarization-ph-notice", () => ({
	PageNoticeButton: () => null,
	showPhNoticeOnFirstCreateVisit: vi.fn(),
}))
vi.mock("@/features/enp-client-invite/lib/enp-client-invite-target", () => ({
	resolveLockedEnpFromSearchParams: () => null,
	clearEnpClientInviteTarget: vi.fn(),
}))
vi.mock("./gated-upload-document-dialog", () => ({
	GatedUploadDocumentDialog: ({
		renderUpload,
	}: {
		renderUpload: (callback: () => void) => unknown
	}) => renderUpload(() => {}),
}))
vi.mock("./principal-upload-document-form", () => ({
	PrincipalUploadDocumentForm: (props: unknown) => {
		state.form(props)
		return null
	},
}))

describe("DMS handoff on the create transaction page", () => {
	beforeEach(() => state.form.mockClear())
	it("passes the document token to the page form and keeps notarization purpose", () => {
		const token = `qlh_${"a".repeat(43)}`
		state.query = `rmsHandoff=${token}&purpose=consultation`
		render(<CreateTransactionPage />)
		expect(state.form).toHaveBeenCalledWith(
			expect.objectContaining({
				pageLayout: true,
				rmsHandoffToken: token,
				lockedPurpose: "notarization",
			})
		)
	})
	it("does not pass malformed tokens to the upload form", () => {
		state.query = "rmsHandoff=invalid&purpose=consultation"
		render(<CreateTransactionPage />)
		expect(state.form).toHaveBeenCalledWith(
			expect.objectContaining({ rmsHandoffToken: undefined, lockedPurpose: "consultation" })
		)
	})
})

describe("create transaction page header on mobile", () => {
	const width = window.innerWidth
	beforeEach(() => {
		state.query = "purpose=notarization"
		state.push.mockClear()
		// Skip the first-visit "Take a quick tour?" prompt so the page stays reachable.
		localStorage.setItem("create-page-spotlight-v1:transaction", "dismissed")
		Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
	})
	afterEach(() => {
		Object.defineProperty(window, "innerWidth", { configurable: true, value: width })
	})
	it("puts Cancel as a back icon beside the title and leaves the page", () => {
		render(<CreateTransactionPage />)
		const back = screen.getByRole("button", { name: "Cancel" })
		expect(back.nextElementSibling).toBe(
			screen.getByRole("heading", { name: "Create transaction" })
		)
		fireEvent.click(back)
		expect(state.push).toHaveBeenCalledWith("/transactions")
	})
	it("on Document details the back icon returns to upload documents instead of cancelling", () => {
		state.form.mockClear()
		render(<CreateTransactionPage />)
		const props = state.form.mock.calls.at(-1)![0] as {
			onBackToUploadChange: (back: (() => void) | null) => void
		}
		const back = vi.fn()
		act(() => props.onBackToUploadChange(back))
		fireEvent.click(screen.getByRole("button", { name: "Back to upload documents" }))
		expect(back).toHaveBeenCalledTimes(1)
		expect(state.push).not.toHaveBeenCalled()
		act(() => props.onBackToUploadChange(null))
		expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument()
	})
	it("moves the start guide into the header and hides the subtitle", () => {
		render(<CreateTransactionPage />)
		const header = document.querySelector("header")
		expect(header?.querySelector('[aria-label="Start onboarding guide"]')).not.toBeNull()
		expect(
			screen.getByText(
				"Upload your documents, review the preview and complete your request details."
			)
		).toHaveClass("max-md:hidden")
	})
})
