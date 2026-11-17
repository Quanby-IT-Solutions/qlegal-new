import { act, fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminEnpCommissionCertificate } from "@repo/contracts"

import { AdminCertificateUploadError } from "@/features/enp-commission-certificate/lib/upload-enp-commission-certificate"

import { AdminUploadCertificateDialog } from "./admin-upload-certificate-dialog"

type MutateOptions = {
	onSuccess?: (result: unknown) => void
	onError?: (error: unknown) => void
	onSettled?: () => void
}

const state = vi.hoisted(() => ({ isPending: false, mutate: vi.fn() }))

vi.mock("@/features/enp-commission-certificate/api/enp-commission-certificate.hooks", () => ({
	useAdminUploadEnpCommissionCertificateMutation: () => ({
		mutate: state.mutate,
		isPending: state.isPending,
	}),
}))
vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "http://api.test" } }))

const base = {
	userId: "law_1",
	fullName: "Atty. Lito Reyes",
	email: "lito@example.test",
	phone: null,
	status: "none",
	fileObjectId: null,
	submittedAt: null,
	reviewedAt: null,
	reviewedByEmail: null,
	rejectionReason: null,
	rollNo: null,
	npnCommissionNo: null,
	commissionValidUntil: null,
	scCommissionStatus: null,
	servicesProvided: [],
	revision: "0",
	revokedAt: null,
	revokedByEmail: null,
	revocationReason: null,
	revokedLineage: false,
}
const row = (overrides: Record<string, unknown> = {}) =>
	({ ...base, ...overrides }) as unknown as AdminEnpCommissionCertificate

const pdf = () => new File(["%PDF"], "certificate.pdf", { type: "application/pdf" })

function renderDialog(r = row()) {
	const props = { row: r, onClose: vi.fn(), onUploaded: vi.fn() }
	render(<AdminUploadCertificateDialog {...props} />)
	return props
}

const fileInput = () => screen.getByLabelText("Commission status certificate")
const choose = (file: File) => fireEvent.change(fileInput(), { target: { files: [file] } })

describe("AdminUploadCertificateDialog (T-007 upload on behalf)", () => {
	beforeEach(() => {
		state.isPending = false
		state.mutate.mockReset()
	})

	it("needs only the file, and says it's approved at once", () => {
		renderDialog()
		expect(screen.getByText("Upload certificate for Atty. Lito Reyes")).toBeInTheDocument()
		expect(
			screen.getByText(
				"It's approved as soon as it uploads. Atty. Lito Reyes gets an email and a dashboard notice."
			)
		).toBeInTheDocument()
		const submit = screen.getByRole("button", { name: "Upload and approve" })
		expect(submit).toBeDisabled()
		choose(pdf())
		expect(submit).toBeEnabled()
		fireEvent.click(submit)
		expect(state.mutate).toHaveBeenCalledWith(
			{ userId: "law_1", file: expect.any(File), replace: false, expectedRevision: "0" },
			expect.any(Object)
		)
	})

	it("rejects a file type the certificate upload doesn't take", () => {
		renderDialog()
		choose(new File(["x"], "notes.txt", { type: "text/plain" }))
		expect(screen.getByRole("alert")).toHaveTextContent("Upload a PDF, PNG, JPG, or WEBP file.")
		expect(screen.getByRole("button", { name: "Upload and approve" })).toBeDisabled()
	})

	it("says what still pauses notarization", () => {
		renderDialog()
		expect(screen.getByTestId("admin-upload-still-paused")).toHaveTextContent(
			"They'll show as approved but notarization stays paused. Can't notarize: missing Roll number, NPN number, Validity date."
		)
	})

	it.each([
		["approved", "an approved"],
		["pending", "a pending"],
	])("asks to confirm replacing a %s certificate and sends replace", (status, article) => {
		renderDialog(
			row({ status, revision: "4", submittedAt: "2026-11-10T01:00:00.000Z", rollNo: "1" })
		)
		expect(screen.getByText(`Replace the ${status} certificate?`)).toBeInTheDocument()
		expect(screen.getByTestId("admin-upload-replace-confirm")).toHaveTextContent(
			`Atty. Lito Reyes already has ${article} certificate, submitted 10 Nov 2026, 9:00 AM (PHT).`
		)
		choose(pdf())
		const submit = screen.getByRole("button", { name: "Replace and approve" })
		expect(submit).toBeDisabled()
		fireEvent.click(screen.getByRole("checkbox", { name: "Replace the current certificate" }))
		expect(submit).toBeEnabled()
		fireEvent.click(submit)
		expect(state.mutate).toHaveBeenCalledWith(
			expect.objectContaining({ replace: true, expectedRevision: "4" }),
			expect.any(Object)
		)
	})

	it("shows a 409 and asks for the confirm again", () => {
		renderDialog(row({ status: "approved", revision: "4" }))
		choose(pdf())
		fireEvent.click(screen.getByRole("checkbox", { name: "Replace the current certificate" }))
		fireEvent.click(screen.getByRole("button", { name: "Replace and approve" }))
		const options = state.mutate.mock.calls[0]![1] as MutateOptions
		act(() => {
			options.onError?.(
				new AdminCertificateUploadError(
					"This certificate changed since you opened it. Review the row again before uploading.",
					409,
					"commission_certificate_changed"
				)
			)
			options.onSettled?.()
		})
		expect(
			screen.getByText(
				"This certificate changed since you opened it. Review the row again before uploading."
			)
		).toBeInTheDocument()
		expect(
			screen.getByRole("checkbox", { name: "Replace the current certificate" })
		).not.toBeChecked()
		expect(screen.getByRole("button", { name: "Replace and approve" })).toBeDisabled()
	})

	it("notes that it ends an active revocation", () => {
		renderDialog(row({ status: "revoked", revokedLineage: true }))
		expect(
			screen.getByText(
				"This ends the active revocation, like a superadmin re-approval. The revocation stays in history."
			)
		).toBeInTheDocument()
		expect(screen.queryByTestId("admin-upload-replace-confirm")).not.toBeInTheDocument()
	})

	it("hands the result to the page on success", () => {
		const props = renderDialog()
		choose(pdf())
		fireEvent.click(screen.getByRole("button", { name: "Upload and approve" }))
		const result = { certificate: row({ status: "approved" }), replaced: false }
		;(state.mutate.mock.calls[0]![1] as MutateOptions).onSuccess?.(result)
		expect(props.onUploaded).toHaveBeenCalledWith(result)
	})
})
