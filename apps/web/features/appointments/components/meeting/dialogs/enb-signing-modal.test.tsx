import * as React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { MeetingEnbSignatureRequest, SavedSignatures } from "@repo/contracts"

import { EnbSigningModal } from "./enb-signing-modal"

const padState = vi.hoisted(() => ({ value: null as string | null }))
const prepareMock = vi.hoisted(() => vi.fn())
const savedState = vi.hoisted(() => ({
	data: undefined as SavedSignatures | undefined,
	isLoading: false,
}))
const saveMutate = vi.hoisted(() => vi.fn())
const typedImage = "data:image/png;base64,TYPEDSIGNATUREDATAURLXXXXXXXXXXXXXXXXX"

vi.mock("../enb-signature-pad", () => ({
	EnbSignaturePad: React.forwardRef(function MockPad(_props, ref) {
		React.useImperativeHandle(ref, () => ({
			getSignatureDataUrl: () => padState.value,
			clear: () => {
				padState.value = null
			},
		}))
		return <div data-testid="signature-pad">Draw your signature in the box below.</div>
	}),
}))

vi.mock("@/features/appointments/lib/normalize-enb-signature-image", () => ({
	prepareUploadedLedgerSignature: prepareMock,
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
			mutateAsync: saveMutate,
			isPending: false,
		}),
	}
})

const ATTACHED = "data:image/png;base64,ATTACHEDSIGNATUREDATAURLXXXXXXXXXXXXXXXX"
const DRAWN = "data:image/png;base64,DRAWNSIGNATUREDATAURLXXXXXXXXXXXXXXXXXXX"
const SAVED = "data:image/png;base64,SAVEDSIGNATUREDATAURLXXXXXXXXXXXXXXXXXXX"

function request(
	overrides: Partial<MeetingEnbSignatureRequest> = {}
): MeetingEnbSignatureRequest {
	return {
		id: "req-1",
		appointmentId: "apt-1",
		registryActId: "act-1",
		signerUserId: "user-1",
		signerRole: "principal",
		signerName: "Juan Dela Cruz",
		entryNumber: "2026-0001",
		documentTitle: "Affidavit",
		status: "pending",
		signatureAcknowledgment: null,
		signatureImageData: null,
		signedAt: null,
		preSignedForSigner: false,
		...overrides,
	}
}

function renderModal(overrides: Partial<React.ComponentProps<typeof EnbSigningModal>> = {}) {
	const onSign = vi.fn()
	const onOpenChange = vi.fn()
	render(
		<EnbSigningModal
			open
			onOpenChange={onOpenChange}
			pending={[request()]}
			signingRequestId={null}
			attestationRequired={false}
			notarizationType={"jurat" as never}
			sessionMode={"ren" as never}
			renderTypedSignature={() => typedImage}
			onSign={onSign}
			{...overrides}
		/>
	)
	return { onSign, onOpenChange }
}

function attachFile(name = "sig.png", type = "image/png") {
	const input = screen.getByTestId("enb-signature-file-input") as HTMLInputElement
	fireEvent.change(input, { target: { files: [new File(["x"], name, { type })] } })
}

describe("EnbSigningModal signature methods", () => {
	beforeEach(() => {
		padState.value = null
		prepareMock.mockReset()
		saveMutate.mockReset()
		savedState.data = undefined
		savedState.isLoading = false
	})

	it("uses a static Sign ENB title for every act type", () => {
		renderModal({ notarizationType: "jurat" as never })
		expect(screen.getByRole("heading", { name: "Sign ENB" })).toBeVisible()
		expect(
			screen.getByText(
				"Review your Electronic Notarial Book (ENB) entry, then draw or upload your signature to sign it."
			)
		).toBeVisible()
		expect(screen.getByText("ENB entry (Principal)")).toBeVisible()
	})

	it("defaults to drawing and signs with the drawn signature", async () => {
		const { onSign } = renderModal()
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveAttribute(
			"aria-checked",
			"true"
		)
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveTextContent("Draw")
		expect(screen.getByRole("radio", { name: "Upload signature" })).toHaveTextContent("Upload")
		expect(screen.queryByRole("radio", { name: "Use saved signature" })).not.toBeInTheDocument()
		expect(screen.queryByRole("radio", { name: "Type signature" })).not.toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(screen.getByRole("alert")).toHaveTextContent("Please draw your signature in the pad.")
		expect(onSign).not.toHaveBeenCalled()

		padState.value = DRAWN
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledTimes(1)
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), DRAWN)
	})

	it("requires an uploaded image when Upload is selected", async () => {
		padState.value = DRAWN
		const { onSign } = renderModal()
		await userEvent.click(screen.getByRole("radio", { name: "Upload signature" }))
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(screen.getByRole("alert")).toHaveTextContent("Please upload an image of your signature.")
		expect(onSign).not.toHaveBeenCalled()
	})

	it("previews, replaces, removes and signs once with the attached image", async () => {
		prepareMock.mockResolvedValueOnce(ATTACHED).mockResolvedValueOnce(`${ATTACHED}2`)
		const { onSign } = renderModal()
		await userEvent.click(screen.getByRole("radio", { name: "Upload signature" }))

		attachFile()
		const preview = await screen.findByAltText("Uploaded signature preview")
		expect(preview).toHaveAttribute("src", ATTACHED)

		attachFile("sig2.jpg", "image/jpeg")
		await waitFor(() =>
			expect(screen.getByAltText("Uploaded signature preview")).toHaveAttribute(
				"src",
				`${ATTACHED}2`
			)
		)

		await userEvent.click(screen.getByRole("button", { name: "Remove" }))
		expect(screen.queryByAltText("Uploaded signature preview")).not.toBeInTheDocument()

		prepareMock.mockResolvedValueOnce(ATTACHED)
		attachFile()
		await screen.findByAltText("Uploaded signature preview")
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledTimes(1)
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), ATTACHED)
	})

	it("shows the existing upload error for unsupported or oversized files", async () => {
		prepareMock.mockRejectedValueOnce(
			new Error("Upload a PNG, JPEG, or WebP image of your signature.")
		)
		const { onSign } = renderModal()
		await userEvent.click(screen.getByRole("radio", { name: "Upload signature" }))
		attachFile("sig.gif", "image/gif")
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Upload a PNG, JPEG, or WebP image of your signature."
		)
		expect(screen.queryByAltText("Uploaded signature preview")).not.toBeInTheDocument()
		expect(onSign).not.toHaveBeenCalled()
	})

	it("Later closes without submitting", async () => {
		prepareMock.mockResolvedValueOnce(ATTACHED)
		const { onSign, onOpenChange } = renderModal()
		await userEvent.click(screen.getByRole("radio", { name: "Upload signature" }))
		attachFile()
		await screen.findByAltText("Uploaded signature preview")
		await userEvent.click(screen.getByRole("button", { name: "Later" }))
		expect(onOpenChange).toHaveBeenCalledWith(false)
		expect(onSign).not.toHaveBeenCalled()
	})
})

describe("EnbSigningModal saved signature prefill", () => {
	beforeEach(() => {
		padState.value = null
		prepareMock.mockReset()
		saveMutate.mockReset()
		saveMutate.mockResolvedValue({})
		savedState.data = undefined
		savedState.isLoading = false
	})

	it("prefills the saved image when the ENP confirmed the document is pre-signed", async () => {
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "uploaded",
				value: SAVED,
				updatedAt: "2026-11-20T00:00:00.000Z",
			},
			initials: null,
		}
		const { onSign } = renderModal({ pending: [request({ preSignedForSigner: true })] })
		expect(
			screen.getByText(
				"Review your Electronic Notarial Book (ENB) entry, then use your saved signature, draw, upload, or type to sign it."
			)
		).toBeVisible()
		expect(screen.getByRole("radio", { name: "Use saved signature" })).toHaveAttribute(
			"aria-checked",
			"true"
		)
		expect(screen.getByRole("radio", { name: "Use saved signature" })).toHaveTextContent("Saved")
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveTextContent("Draw")
		expect(screen.getByRole("radio", { name: "Upload signature" })).toHaveTextContent("Upload")
		expect(screen.getByRole("radio", { name: "Type signature" })).toHaveTextContent("Type")
		expect(screen.getByAltText("Saved signature preview")).toHaveAttribute("src", SAVED)
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), SAVED)
	})

	it("does not prefill when the ENP has not marked the document pre-signed", () => {
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "uploaded",
				value: SAVED,
				updatedAt: "2026-11-20T00:00:00.000Z",
			},
			initials: null,
		}
		renderModal({ pending: [request({ preSignedForSigner: false })] })
		expect(screen.queryByRole("radio", { name: "Use saved signature" })).not.toBeInTheDocument()
		expect(screen.queryByAltText("Saved signature preview")).not.toBeInTheDocument()
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveAttribute(
			"aria-checked",
			"true"
		)
	})

	it("keeps the empty pad when the document is pre-signed but the signer has no saved mark", () => {
		savedState.data = { signature: null, initials: null }
		renderModal({ pending: [request({ preSignedForSigner: true })] })
		expect(screen.queryByRole("radio", { name: "Use saved signature" })).not.toBeInTheDocument()
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveAttribute(
			"aria-checked",
			"true"
		)
	})

	it("lets the signer change the mark and revert to the saved signature", async () => {
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "drawn",
				value: SAVED,
				updatedAt: "2026-11-20T00:00:00.000Z",
			},
			initials: null,
		}
		padState.value = DRAWN
		const { onSign } = renderModal({ pending: [request({ preSignedForSigner: true })] })

		await userEvent.click(screen.getByRole("radio", { name: "Draw signature" }))
		expect(screen.getByTestId("signature-pad")).toBeVisible()
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), DRAWN)

		onSign.mockClear()
		await userEvent.click(screen.getByRole("radio", { name: "Use saved signature" }))
		expect(screen.getByAltText("Saved signature preview")).toBeVisible()
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), SAVED)
	})

	it("renders a saved typed name and submits the rasterized image", async () => {
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "typed",
				value: "Elena Reyes",
				updatedAt: "2026-11-20T00:00:00.000Z",
			},
			initials: null,
		}
		const { onSign } = renderModal({ pending: [request({ preSignedForSigner: true })] })
		expect(screen.getByTestId("enb-saved-typed-preview")).toHaveTextContent("Elena Reyes")
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), typedImage)
	})

	it("submits a newly typed name and can save it to the profile", async () => {
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "uploaded",
				value: SAVED,
				updatedAt: "2026-11-20T00:00:00.000Z",
			},
			initials: null,
		}
		const { onSign } = renderModal({ pending: [request({ preSignedForSigner: true })] })
		await userEvent.click(screen.getByRole("radio", { name: "Type signature" }))
		await userEvent.type(screen.getByLabelText("Typed signature name"), "New Name")
		// Profile already has a mark, so the save checkbox stays checked.
		expect(screen.getByLabelText("Save this signature to my profile")).toBeChecked()
		await userEvent.click(screen.getByRole("button", { name: "Sign entry" }))
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), typedImage)
		expect(saveMutate).toHaveBeenCalledWith({
			kind: "signature",
			signatureType: "typed",
			value: "New Name",
		})
	})

	it("pre-checks Save to profile when a signature is already saved", async () => {
		savedState.data = {
			signature: {
				kind: "signature",
				signatureType: "uploaded",
				value: SAVED,
				updatedAt: "2026-11-20T00:00:00.000Z",
			},
			initials: null,
		}
		renderModal({ pending: [request({ preSignedForSigner: true })] })
		await userEvent.click(screen.getByRole("radio", { name: "Draw signature" }))
		expect(screen.getByLabelText("Save this signature to my profile")).toBeChecked()
	})
})
