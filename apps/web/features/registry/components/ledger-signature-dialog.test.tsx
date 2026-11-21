import * as React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { EnpLedgerSignature, SavedSignatures } from "@repo/contracts"

import { LedgerSignatureDialog } from "./ledger-signature-dialog"

const padState = vi.hoisted(() => ({ value: null as string | null }))
const prepareMock = vi.hoisted(() => vi.fn())
const typedImage = "data:image/png;base64,TYPEDSIGNATUREDATAURLXXXXXXXXXXXXXXXXX"
const renderTypedMock = vi.hoisted(() => vi.fn(() => typedImage))

const ledgerState = vi.hoisted(() => ({
	data: undefined as EnpLedgerSignature | undefined,
	isLoading: false,
}))
const savedState = vi.hoisted(() => ({
	data: undefined as SavedSignatures | undefined,
	isLoading: false,
}))
const saveLedgerMutate = vi.hoisted(() => vi.fn())
const saveProfileMutate = vi.hoisted(() => vi.fn())

vi.mock("@/features/appointments/components/meeting/enb-signature-pad", () => ({
	EnbSignaturePad: React.forwardRef(function MockPad(
		props: { variant?: string },
		ref: React.Ref<{ getSignatureDataUrl: () => string | null; clear: () => void }>
	) {
		React.useImperativeHandle(ref, () => ({
			getSignatureDataUrl: () => padState.value,
			clear: () => {
				padState.value = null
			},
		}))
		return (
			<div data-testid="signature-pad" data-variant={props.variant}>
				Draw your signature in the box below.
			</div>
		)
	}),
}))

vi.mock("@/features/appointments/lib/normalize-enb-signature-image", () => ({
	prepareUploadedLedgerSignature: prepareMock,
}))

vi.mock("@/features/appointments/lib/render-typed-signature-image", () => ({
	renderTypedSignatureImage: renderTypedMock,
}))

vi.mock("../api/registry.hooks", () => ({
	useLedgerSignatureQuery: () => ({
		data: ledgerState.data,
		isLoading: ledgerState.isLoading,
		isError: false,
	}),
	useSaveLedgerSignatureMutation: () => ({
		mutateAsync: saveLedgerMutate,
		isPending: false,
	}),
}))

vi.mock("@/features/qsign-signing/api/saved-signature.hooks", async () => {
	const actual = await vi.importActual<
		typeof import("@/features/qsign-signing/api/saved-signature.hooks")
	>("@/features/qsign-signing/api/saved-signature.hooks")
	return {
		...actual,
		useSavedSignaturesQuery: () => ({
			data: savedState.data,
			isLoading: savedState.isLoading,
			isError: false,
		}),
		useSaveSavedSignatureMutation: () => ({
			mutateAsync: saveProfileMutate,
			isPending: false,
		}),
	}
})

const LEDGER = "data:image/png;base64,LEDGERSIGNATUREDATAURLXXXXXXXXXXXXXXXXXX"
const PROFILE = "data:image/png;base64,PROFILESIGNATUREDATAURLXXXXXXXXXXXXXXXX"
const DRAWN = "data:image/png;base64,DRAWNSIGNATUREDATAURLXXXXXXXXXXXXXXXXXXX"
const UPLOADED = "data:image/png;base64,UPLOADEDSignatureDATAURLXXXXXXXXXXXXXXX"

function ledger(
	overrides: Partial<EnpLedgerSignature> = {}
): EnpLedgerSignature {
	return {
		imageData: LEDGER,
		updatedAt: "2026-11-21T13:00:00.000Z",
		profileImageData: null,
		resolvedImageData: LEDGER,
		resolvedSource: "ledger",
		...overrides,
	}
}

function renderDialog(open = true) {
	const onOpenChange = vi.fn()
	render(<LedgerSignatureDialog open={open} onOpenChange={onOpenChange} />)
	return { onOpenChange }
}

describe("LedgerSignatureDialog", () => {
	beforeEach(() => {
		padState.value = null
		prepareMock.mockReset()
		renderTypedMock.mockClear()
		saveLedgerMutate.mockReset()
		saveProfileMutate.mockReset()
		saveLedgerMutate.mockResolvedValue(ledger())
		saveProfileMutate.mockResolvedValue({})
		ledgerState.data = undefined
		ledgerState.isLoading = false
		savedState.data = undefined
		savedState.isLoading = false
	})

	it("preloads the ledger signature and still offers the profile signature", async () => {
		ledgerState.data = ledger({
			profileImageData: PROFILE,
			resolvedImageData: LEDGER,
			resolvedSource: "ledger",
		})
		savedState.data = {
			signature: { kind: "signature", signatureType: "uploaded", value: PROFILE, updatedAt: "2026-11-21T13:00:00.000Z" },
			initials: null,
		}
		renderDialog()
		expect(await screen.findByAltText("Saved register signature")).toHaveAttribute("src", LEDGER)
		expect(screen.getByRole("button", { name: "Use profile signature" })).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Use profile signature" }))
		expect(await screen.findByAltText("Profile signature")).toHaveAttribute("src", PROFILE)
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		await waitFor(() => expect(saveLedgerMutate).toHaveBeenCalledWith(PROFILE))
	})

	it("preloads the profile signature when no register signature is saved", async () => {
		ledgerState.data = ledger({
			imageData: null,
			updatedAt: null,
			profileImageData: PROFILE,
			resolvedImageData: PROFILE,
			resolvedSource: "profile",
		})
		savedState.data = {
			signature: { kind: "signature", signatureType: "drawn", value: PROFILE, updatedAt: "2026-11-21T13:00:00.000Z" },
			initials: null,
		}
		renderDialog()
		expect(await screen.findByAltText("Profile signature")).toHaveAttribute("src", PROFILE)
		expect(screen.queryByRole("button", { name: "Use profile signature" })).not.toBeInTheDocument()
		expect(screen.getByText("From your profile signature")).toBeInTheDocument()
	})

	it("preloads a typed profile signature as serif text", async () => {
		ledgerState.data = ledger({
			imageData: null,
			updatedAt: null,
			resolvedSource: "profile",
		})
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "typed",
				value: "Atty. Ana Cruz",
				updatedAt: "2026-11-21T13:00:00.000Z",
			},
			initials: null,
		}
		renderDialog()
		expect(await screen.findByTestId("ledger-saved-typed-preview")).toHaveTextContent("Atty. Ana Cruz")
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		await waitFor(() => expect(renderTypedMock).toHaveBeenCalledWith("Atty. Ana Cruz"))
		expect(saveLedgerMutate).toHaveBeenCalledWith(typedImage)
	})

	it("uses a light draw pad and can save a newly drawn signature", async () => {
		renderDialog()
		expect(await screen.findByTestId("signature-pad")).toHaveAttribute("data-variant", "light")
		padState.value = DRAWN
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		await waitFor(() => expect(saveLedgerMutate).toHaveBeenCalledWith(DRAWN))
		expect(saveProfileMutate).not.toHaveBeenCalled()
	})

	it("keeps short equal-width method labels and can upload or type a new signature", async () => {
		prepareMock.mockResolvedValue(UPLOADED)
		renderDialog()
		expect(screen.getByRole("radio", { name: "Use saved signature" })).toHaveTextContent("Saved")
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveTextContent("Draw")
		expect(screen.getByRole("radio", { name: "Upload signature" })).toHaveTextContent("Upload")
		expect(screen.getByRole("radio", { name: "Type signature" })).toHaveTextContent("Type")

		await userEvent.click(screen.getByRole("radio", { name: "Upload signature" }))
		const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement
		const file = new File(["sig"], "signature.png", { type: "image/png" })
		fireEvent.change(fileInput, { target: { files: [file] } })
		await waitFor(() => expect(prepareMock).toHaveBeenCalled())
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		await waitFor(() => expect(saveLedgerMutate).toHaveBeenCalledWith(UPLOADED))
	})

	it("saves a typed signature and can also update the profile", async () => {
		const { onOpenChange } = renderDialog()
		await userEvent.click(screen.getByRole("radio", { name: "Type signature" }))
		await userEvent.type(screen.getByLabelText("Typed signature name"), "Atty. Ana Cruz")
		await userEvent.click(screen.getByLabelText("Also update my profile signature"))
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		await waitFor(() => expect(saveLedgerMutate).toHaveBeenCalledWith(typedImage))
		expect(saveProfileMutate).toHaveBeenCalledWith({
			kind: "signature",
			signatureType: "typed",
			value: "Atty. Ana Cruz",
		})
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})
})
