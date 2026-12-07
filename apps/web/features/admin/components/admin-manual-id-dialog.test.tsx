import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { AdminManualIdentitySummary, AdminUser } from "@repo/contracts"

import { AdminManualIdDialog } from "./admin-manual-id-dialog"

const state = vi.hoisted(() => ({
	summary: null as AdminManualIdentitySummary | null,
	mutateAsync: vi.fn(),
	upload: vi.fn(),
	isMobile: false,
	toastError: vi.fn(),
	toastSuccess: vi.fn(),
}))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useAdminUserManualIdentityQuery: () => ({
		data: state.summary,
		isPending: false,
		isError: false,
	}),
	useSaveUserManualIdentityMutation: () => ({ mutateAsync: state.mutateAsync, isPending: false }),
}))
vi.mock("@/features/admin/lib/upload-manual-id-image", async importOriginal => ({
	...(await importOriginal<typeof import("@/features/admin/lib/upload-manual-id-image")>()),
	uploadManualIdImage: state.upload,
}))
vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => state.isMobile }))
vi.mock("sonner", () => ({ toast: { error: state.toastError, success: state.toastSuccess } }))

const user = {
	id: "u1",
	name: "Juan Dela Cruz",
	email: "juan@example.test",
	identityStatus: "rejected",
	kycBypass: false,
} as unknown as AdminUser

const emptySummary: AdminManualIdentitySummary = {
	userId: "u1",
	userName: "Juan Dela Cruz",
	userEmail: "juan@example.test",
	identityStatus: "rejected",
	kycBypass: false,
	latestHyperverge: { status: "fail", at: "2026-12-01T02:00:00.000Z" },
	manual: null,
}

function renderDialog(onOpenChange = vi.fn()) {
	render(<AdminManualIdDialog user={user} open onOpenChange={onOpenChange} />)
	return onOpenChange
}

describe("AdminManualIdDialog", () => {
	beforeEach(() => {
		state.summary = emptySummary
		state.isMobile = false
		state.mutateAsync.mockReset().mockResolvedValue(emptySummary)
		state.upload.mockReset().mockResolvedValue({ fileObjectId: "fo-front" })
		state.toastError.mockReset()
		state.toastSuccess.mockReset()
		globalThis.URL.createObjectURL = vi.fn(() => "blob:preview")
		globalThis.URL.revokeObjectURL = vi.fn()
	})

	it("shows the upload form with the default reason and liveness skip on", () => {
		renderDialog()
		expect(screen.getByText("Upload manual ID")).toBeTruthy()
		expect((screen.getByLabelText("Reason") as HTMLInputElement).value).toBe(
			"ID type not supported by HyperVerge"
		)
		expect(screen.getByText(/Last HyperVerge attempt failed/)).toBeTruthy()
		expect(screen.getByRole("checkbox").getAttribute("aria-checked")).toBe("true")
	})

	it("checks the fields before uploading anything", async () => {
		renderDialog()
		fireEvent.click(screen.getByRole("button", { name: "Save and verify identity" }))
		expect(await screen.findByText("Upload the front of the ID.")).toBeTruthy()
		expect(screen.getByText("Choose the ID type.")).toBeTruthy()
		expect(state.upload).not.toHaveBeenCalled()
		expect(state.mutateAsync).not.toHaveBeenCalled()
	})

	it("prefills the issuing authority, uploads the image, then saves", async () => {
		const onOpenChange = renderDialog()
		const file = new File(["x"], "postal.jpg", { type: "image/jpeg" })
		fireEvent.change(screen.getByLabelText("Front of ID"), { target: { files: [file] } })
		fireEvent.change(screen.getByLabelText("ID type"), {
			target: { value: "Philippine Postal ID" },
		})
		expect(
			(screen.getByLabelText("Place of issue / issuing authority") as HTMLInputElement).value
		).toBe("PHLPost")
		fireEvent.change(screen.getByLabelText("ID number"), { target: { value: "PRN-5521" } })
		fireEvent.change(screen.getByLabelText("Date of issue"), { target: { value: "2023-03-14" } })
		fireEvent.change(screen.getByLabelText("Expiry date"), { target: { value: "2099-03-14" } })
		fireEvent.click(screen.getByRole("button", { name: "Save and verify identity" }))

		await waitFor(() => expect(state.mutateAsync).toHaveBeenCalled())
		expect(state.upload).toHaveBeenCalledWith({ userId: "u1", file })
		expect(state.mutateAsync.mock.calls[0]?.[0]).toMatchObject({
			userId: "u1",
			idType: "Philippine Postal ID",
			idNumber: "PRN-5521",
			dateOfIssue: "2023-03-14",
			placeOfIssue: "PHLPost",
			expiryKind: "dated",
			validUntil: "2099-03-14",
			frontFileObjectId: "fo-front",
			skipLiveness: true,
		})
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
		expect(state.toastSuccess).toHaveBeenCalled()
	})

	it("prefills an existing manual ID for replacing, keeping the stored image", async () => {
		state.summary = {
			...emptySummary,
			identityStatus: "verified",
			manual: {
				txnId: "m1",
				idTypeLabel: "Barangay ID",
				idType: "other",
				idTypeOther: "Barangay ID",
				idNumber: "BRGY-1",
				dateOfIssue: "2024-01-02",
				placeOfIssue: "Barangay 5, Legazpi",
				expiryKind: "none",
				validUntil: null,
				dateOfBirth: null,
				reason: "ID type not supported by HyperVerge",
				notes: null,
				verifiedAt: "2026-12-07T03:00:00.000Z",
				verifiedByName: "Ken",
				front: {
					fileObjectId: "fo-old",
					url: "https://signed.invalid/fo-old",
					mime: "image/jpeg",
					sizeBytes: 9,
				},
				back: null,
			},
		}
		renderDialog()
		expect(screen.getByText("View or replace manual ID")).toBeTruthy()
		await waitFor(() =>
			expect((screen.getByLabelText("ID type name") as HTMLInputElement).value).toBe("Barangay ID")
		)
		fireEvent.click(screen.getByRole("button", { name: "Save and verify identity" }))
		await waitFor(() => expect(state.mutateAsync).toHaveBeenCalled())
		expect(state.upload).not.toHaveBeenCalled()
		expect(state.mutateAsync.mock.calls[0]?.[0]).toMatchObject({
			idType: "other",
			idTypeOther: "Barangay ID",
			expiryKind: "none",
			frontFileObjectId: "fo-old",
		})
	})

	it("uses a bottom sheet on narrow screens", () => {
		state.isMobile = true
		renderDialog()
		expect(document.querySelector('[data-side="bottom"]')).toBeTruthy()
	})
})
