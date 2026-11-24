import * as React from "react"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { MeetingEnbSignatureRequest } from "@repo/contracts"

import {
	ENB_SIGN_ENTRY_BUTTON_LABEL,
	ENB_SIGNER_PAD_INSTRUCTION,
	EnbSigningModal,
} from "./enb-signing-modal"

const padState = vi.hoisted(() => ({ value: null as string | null }))
const prepareMock = vi.hoisted(() => vi.fn())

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

const ATTACHED = "data:image/png;base64,ATTACHEDSIGNATUREDATAURLXXXXXXXXXXXXXXXX"
const DRAWN = "data:image/png;base64,DRAWNSIGNATUREDATAURLXXXXXXXXXXXXXXXXXXX"

const request = {
	id: "req-1",
	entryNumber: "2026-0001",
	documentTitle: "Affidavit",
	signerName: "Juan Dela Cruz",
	signerRole: "principal",
} as unknown as MeetingEnbSignatureRequest

function renderModal(overrides: Partial<React.ComponentProps<typeof EnbSigningModal>> = {}) {
	const onSign = vi.fn()
	const onOpenChange = vi.fn()
	render(
		<EnbSigningModal
			open
			onOpenChange={onOpenChange}
			pending={[request]}
			signingRequestId={null}
			attestationRequired={false}
			notarizationType={"jurat" as never}
			sessionMode={"ren" as never}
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
	})

	it("uses a static Sign ENB title for every act type", () => {
		renderModal({ notarizationType: "jurat" as never })
		expect(screen.getByRole("heading", { name: "Sign ENB" })).toBeVisible()
		expect(screen.getByText(ENB_SIGNER_PAD_INSTRUCTION)).toBeVisible()
		expect(screen.getByRole("button", { name: ENB_SIGN_ENTRY_BUTTON_LABEL })).toBeVisible()
		expect(screen.getByText("ENB entry (Principal)")).toBeVisible()
	})

	it("keeps the Sign once note under the signer instruction for multiple entries", () => {
		renderModal({
			pending: [request, { ...request, id: "req-2", entryNumber: "2026-0002" }],
		})
		expect(screen.getByText(ENB_SIGNER_PAD_INSTRUCTION)).toBeVisible()
		expect(
			screen.getByText("Sign once — your signature applies to all 2 ENB entries.")
		).toBeVisible()
		expect(screen.getByRole("button", { name: ENB_SIGN_ENTRY_BUTTON_LABEL })).toBeVisible()
	})

	it("defaults to drawing and signs with the drawn signature", async () => {
		const { onSign } = renderModal()
		expect(screen.getByRole("radio", { name: "Draw signature" })).toHaveAttribute(
			"aria-checked",
			"true"
		)
		await userEvent.click(screen.getByRole("button", { name: ENB_SIGN_ENTRY_BUTTON_LABEL }))
		expect(screen.getByRole("alert")).toHaveTextContent("Please draw your signature in the pad.")
		expect(onSign).not.toHaveBeenCalled()

		padState.value = DRAWN
		await userEvent.click(screen.getByRole("button", { name: ENB_SIGN_ENTRY_BUTTON_LABEL }))
		expect(onSign).toHaveBeenCalledTimes(1)
		expect(onSign).toHaveBeenCalledWith("req-1", expect.stringContaining("I acknowledge"), DRAWN)
	})

	it("requires an uploaded image when Upload is selected", async () => {
		padState.value = DRAWN
		const { onSign } = renderModal()
		await userEvent.click(screen.getByRole("radio", { name: "Upload signature" }))
		await userEvent.click(screen.getByRole("button", { name: ENB_SIGN_ENTRY_BUTTON_LABEL }))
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
		await userEvent.click(screen.getByRole("button", { name: ENB_SIGN_ENTRY_BUTTON_LABEL }))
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
