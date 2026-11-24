import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CreateTransactionPage } from "./create-transaction-page"

const state = vi.hoisted(() => ({ query: "", form: vi.fn() }))
vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
	useSearchParams: () => new URLSearchParams(state.query),
}))
vi.mock("@/core/components/enotarization-ph-notice", () => ({
	PageNoticeButton: () => null,
	showPhNoticeOnFirstCreateVisit: vi.fn(),
}))
vi.mock("@/features/enp-client-invite/lib/enp-client-invite-target", () => ({
	resolveLockedEnpFromSearchParams: () => null,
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
