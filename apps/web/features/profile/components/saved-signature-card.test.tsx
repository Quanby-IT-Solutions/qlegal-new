import * as React from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { SavedSignature, SavedSignatures } from "@repo/contracts"
import type { SignaturePadRef, SignatureType } from "@repo/signing-ui"

import { SavedSignatureCard } from "./saved-signature-card"

const query = vi.hoisted(() => ({
	data: null as SavedSignatures | null,
	isLoading: false,
	isError: false,
}))
const saveMutate = vi.hoisted(() => vi.fn())
const deleteMutate = vi.hoisted(() => vi.fn())
const padState = vi.hoisted(() => ({
	type: null as SignatureType | null,
	data: "",
	text: "",
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }))

vi.mock("@/features/qsign-signing/api/saved-signature.hooks", async () => {
	const actual = await vi.importActual<
		typeof import("@/features/qsign-signing/api/saved-signature.hooks")
	>("@/features/qsign-signing/api/saved-signature.hooks")
	return {
		...actual,
		useSavedSignaturesQuery: () => query,
		useSaveSavedSignatureMutation: () => ({ mutate: saveMutate, isPending: false }),
		useDeleteSavedSignatureMutation: () => ({ mutate: deleteMutate, isPending: false }),
	}
})

vi.mock("@repo/signing-ui", () => ({
	SignaturePad: React.forwardRef(function MockPad(
		props: { onSignatureChange?: (hasSignature: boolean) => void },
		ref: React.Ref<SignaturePadRef>
	) {
		React.useImperativeHandle(ref, () => ({
			clear: vi.fn(),
			isEmpty: () => !padState.type,
			getSignatureData: () => padState.data || null,
			getSignatureText: () => padState.text,
			getSignatureType: () => padState.type,
		}))
		return (
			<div>
				<button
					type="button"
					onClick={() => {
						padState.type = "uploaded"
						padState.data = "data:image/png;base64,UPLOAD"
						padState.text = ""
						props.onSignatureChange?.(true)
					}}
				>
					Mock upload
				</button>
				<button
					type="button"
					onClick={() => {
						padState.type = "drawn"
						padState.data = "data:image/png;base64,DRAWN"
						padState.text = ""
						props.onSignatureChange?.(true)
					}}
				>
					Mock draw
				</button>
				<button
					type="button"
					onClick={() => {
						padState.type = "typed"
						padState.data = ""
						padState.text = "Elena Reyes"
						props.onSignatureChange?.(true)
					}}
				>
					Mock type
				</button>
			</div>
		)
	}),
}))

const uploaded: SavedSignature = {
	kind: "signature",
	signatureType: "uploaded",
	value: "data:image/png;base64,SAVED",
	updatedAt: "2026-11-20T02:00:00.000Z",
}

const typed: SavedSignature = {
	kind: "signature",
	signatureType: "typed",
	value: "Elena Reyes",
	updatedAt: "2026-11-20T02:00:00.000Z",
}

describe("SavedSignatureCard", () => {
	beforeEach(() => {
		query.data = { signature: null, initials: null }
		query.isLoading = false
		query.isError = false
		saveMutate.mockReset()
		deleteMutate.mockReset()
		padState.type = null
		padState.data = ""
		padState.text = ""
	})

	it("shows an empty preview when nothing is saved", () => {
		render(<SavedSignatureCard />)
		expect(screen.getAllByText("No signature saved yet").length).toBeGreaterThan(0)
		expect(screen.getAllByRole("button", { name: "Add" }).length).toBeGreaterThan(0)
	})

	it("previews an uploaded signature and can replace it", async () => {
		query.data = { signature: uploaded, initials: null }
		render(<SavedSignatureCard />)
		expect(screen.getByAltText("Your saved signature")).toHaveAttribute(
			"src",
			"data:image/png;base64,SAVED"
		)
		expect(screen.getByText(/Uploaded/)).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Replace" }))
		await userEvent.click(screen.getByRole("button", { name: "Mock upload" }))
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		expect(saveMutate).toHaveBeenCalledWith(
			{ kind: "signature", signatureType: "uploaded", value: "data:image/png;base64,UPLOAD" },
			expect.any(Object)
		)
	})

	it("saves a drawn signature from the pad", async () => {
		render(<SavedSignatureCard />)
		await userEvent.click(screen.getAllByRole("button", { name: "Add" })[0]!)
		await userEvent.click(screen.getByRole("button", { name: "Mock draw" }))
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		expect(saveMutate).toHaveBeenCalledWith(
			{ kind: "signature", signatureType: "drawn", value: "data:image/png;base64,DRAWN" },
			expect.any(Object)
		)
	})

	it("previews a typed name in a signature-style font and can save a new one", async () => {
		query.data = { signature: typed, initials: null }
		render(<SavedSignatureCard />)
		expect(screen.getByText("Elena Reyes")).toBeInTheDocument()
		expect(screen.getByText(/Typed/)).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Replace" }))
		await userEvent.click(screen.getByRole("button", { name: "Mock type" }))
		await userEvent.click(screen.getByRole("button", { name: "Save signature" }))
		expect(saveMutate).toHaveBeenCalledWith(
			{ kind: "signature", signatureType: "typed", value: "Elena Reyes" },
			expect.any(Object)
		)
	})

	it("removes the saved signature", async () => {
		query.data = { signature: uploaded, initials: null }
		render(<SavedSignatureCard />)
		await userEvent.click(screen.getByRole("button", { name: "Remove" }))
		expect(deleteMutate).toHaveBeenCalledWith({ kind: "signature" }, expect.any(Object))
	})
})
