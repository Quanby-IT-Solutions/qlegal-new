import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { SigningUiField } from "@repo/signing-ui"

import { CeremonySignatureDialog } from "./ceremony-signature-dialog"

const query = vi.hoisted(() => ({ data: {} as Record<string, unknown>, isLoading: false }))
vi.mock("../api/saved-signature.hooks", () => ({
	useSavedSignaturesQuery: () => query,
	useSaveSavedSignatureMutation: () => ({ mutateAsync: vi.fn() }),
	useDeleteSavedSignatureMutation: () => ({ mutate: vi.fn(), isPending: false }),
	savedSignatureKindForField: (field: SigningUiField | null) => {
		if (field?.type === "INITIAL") return "initials"
		if (field?.type === "SIGNATURE") return "signature"
		return null
	},
	savedPadImage: (saved: { signatureType?: string; value: string } | null) =>
		saved && saved.signatureType !== "typed" ? saved.value : null,
	savedTypedText: (saved: { signatureType?: string; value: string } | null) =>
		saved?.signatureType === "typed" ? saved.value : null,
}))

const savedImage = "data:image/png;base64,c2F2ZWQ="
const field: SigningUiField = {
	id: "field-1",
	type: "SIGNATURE",
	label: "Signature",
	pageNumber: 1,
	x: 10,
	y: 10,
	width: 100,
	height: 40,
	rotation: 0,
	signed: false,
}

describe("ceremony automatic saved signature selection", () => {
	beforeEach(() => {
		query.data = {}
		query.isLoading = false
		vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null)
	})

	it("applies a saved typed signature immediately", async () => {
		const user = userEvent.setup()
		query.data = { signature: { signatureType: "typed", value: "Elena Reyes" } }
		const onApply = vi.fn(async () => {})
		render(
			<CeremonySignatureDialog open field={field} onOpenChange={vi.fn()} onApply={onApply} />
		)
		const apply = await screen.findByRole("button", { name: "Apply signature" })
		await waitFor(() => expect(apply).toBeEnabled())
		expect(screen.getByText("Elena Reyes")).toBeInTheDocument()
		await user.click(apply)
		expect(onApply).toHaveBeenCalledWith(
			expect.objectContaining({ type: "typed", dataUrl: "Elena Reyes" })
		)
	})

	it.each([
		["ENP", "drawn", "SIGNATURE"],
		["ENP", "uploaded", "SIGNATURE"],
		["principal", "drawn", "SIGNATURE"],
		["principal", "uploaded", "SIGNATURE"],
	] as const)(
		"%s can immediately apply a saved %s %s without Use default",
		async (role, signatureType, type) => {
			const user = userEvent.setup()
			query.data = { signature: { signatureType, value: savedImage } }
			const onApply = vi.fn(async () => {})
			render(
				<CeremonySignatureDialog
					open
					field={{ ...field, type, label: `${role} signature` }}
					onOpenChange={vi.fn()}
					onApply={onApply}
				/>
			)
			const apply = await screen.findByRole("button", { name: "Apply signature" })
			await waitFor(() => expect(apply).toBeEnabled())
			expect(screen.queryByRole("button", { name: /^use default$/i })).not.toBeInTheDocument()
			await user.click(apply)
			expect(onApply).toHaveBeenCalledWith(
				expect.objectContaining({ type: "default", dataUrl: savedImage })
			)
		}
	)

	it("enables Apply when the saved signature arrives after the dialog opens", async () => {
		query.isLoading = true
		const props = {
			open: true,
			field,
			onOpenChange: vi.fn(),
			onApply: vi.fn(async () => {}),
		}
		const { rerender } = render(<CeremonySignatureDialog {...props} />)
		expect(screen.getByRole("button", { name: "Provide signature" })).toBeDisabled()
		query.data = {
			signature: {
				signatureType: "drawn",
				value: savedImage,
			},
		}
		query.isLoading = false
		rerender(<CeremonySignatureDialog {...props} />)
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Apply signature" })).toBeEnabled()
		)
	})

	it("keeps Save to profile checked when a signature is already on the profile", async () => {
		query.data = { signature: { signatureType: "drawn", value: savedImage } }
		render(
			<CeremonySignatureDialog open field={field} onOpenChange={vi.fn()} onApply={vi.fn(async () => {})} />
		)
		const box = await screen.findByLabelText(/save this signature to my profile/i)
		await waitFor(() => expect(box).toBeChecked())
	})

	it("leaves Save to profile unchecked when the profile has no saved mark", async () => {
		query.data = {}
		render(
			<CeremonySignatureDialog open field={field} onOpenChange={vi.fn()} onApply={vi.fn(async () => {})} />
		)
		expect(await screen.findByLabelText(/save this signature to my profile/i)).not.toBeChecked()
	})
})

describe("ceremony text, initials, and date fields", () => {
	beforeEach(() => {
		query.data = {}
		query.isLoading = false
	})

	it("accepts plain text only for TEXT fields", async () => {
		const user = userEvent.setup()
		const onApply = vi.fn(async () => {})
		render(
			<CeremonySignatureDialog
				open
				field={{ ...field, id: "text-1", type: "TEXT", label: "Text" }}
				onOpenChange={vi.fn()}
				onApply={onApply}
			/>
		)
		expect(screen.queryByRole("tab", { name: /draw/i })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Enter text" })).toBeDisabled()
		await user.type(screen.getByLabelText("Text"), "Affidavit of support")
		await user.click(screen.getByRole("button", { name: "Apply text" }))
		expect(onApply).toHaveBeenCalledWith(
			expect.objectContaining({ type: "typed", dataUrl: "Affidavit of support" })
		)
	})

	it("prefills Name fields from the signer name and keeps them editable", async () => {
		const user = userEvent.setup()
		const onApply = vi.fn(async () => {})
		render(
			<CeremonySignatureDialog
				open
				signerName="Elena Reyes"
				field={{ ...field, id: "name-1", type: "NAME", label: "Elena Reyes — Name" }}
				onOpenChange={vi.fn()}
				onApply={onApply}
			/>
		)
		const input = screen.getByLabelText("Elena Reyes — Name")
		expect(input).toHaveValue("Elena Reyes")
		expect(screen.getByRole("button", { name: "Apply name" })).toBeEnabled()
		await user.clear(input)
		await user.type(input, "Elena M. Reyes")
		await user.click(screen.getByRole("button", { name: "Apply name" }))
		expect(onApply).toHaveBeenCalledWith(
			expect.objectContaining({ type: "typed", dataUrl: "Elena M. Reyes" })
		)
	})

	it("does not prefill free-form TEXT fields from the signer name", () => {
		render(
			<CeremonySignatureDialog
				open
				signerName="Elena Reyes"
				field={{ ...field, id: "text-1", type: "TEXT", label: "Elena Reyes — Text" }}
				onOpenChange={vi.fn()}
				onApply={vi.fn(async () => {})}
			/>
		)
		expect(screen.getByLabelText("Elena Reyes — Text")).toHaveValue("")
		expect(screen.getByRole("button", { name: "Enter text" })).toBeDisabled()
	})

	it("forces initials to bold capitals and rejects draw/upload tabs", async () => {
		const user = userEvent.setup()
		const onApply = vi.fn(async () => {})
		render(
			<CeremonySignatureDialog
				open
				field={{ ...field, id: "ini-1", type: "INITIAL", label: "Initials" }}
				onOpenChange={vi.fn()}
				onApply={onApply}
			/>
		)
		expect(screen.queryByRole("tab", { name: /draw/i })).not.toBeInTheDocument()
		const input = screen.getByLabelText("Initials")
		await user.type(input, "jd")
		expect(input).toHaveValue("JD")
		await user.click(screen.getByRole("button", { name: "Apply initials" }))
		expect(onApply).toHaveBeenCalledWith(expect.objectContaining({ type: "typed", dataUrl: "JD" }))
	})

	it("prefills typed saved initials", async () => {
		query.data = { initials: { signatureType: "typed", value: "er" } }
		const onApply = vi.fn(async () => {})
		render(
			<CeremonySignatureDialog
				open
				field={{ ...field, id: "ini-2", type: "INITIAL", label: "Initials" }}
				onOpenChange={vi.fn()}
				onApply={onApply}
			/>
		)
		await waitFor(() => expect(screen.getByLabelText("Initials")).toHaveValue("ER"))
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Apply initials" })).toBeEnabled()
		)
	})

	it("defaults DATE fields to today and applies a readable date", async () => {
		vi.useFakeTimers({ shouldAdvanceTime: true })
		vi.setSystemTime(new Date(2026, 11, 1, 12, 0, 0))
		const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
		const onApply = vi.fn(async () => {})
		render(
			<CeremonySignatureDialog
				open
				field={{ ...field, id: "date-1", type: "DATE", label: "Date" }}
				onOpenChange={vi.fn()}
				onApply={onApply}
			/>
		)
		expect(screen.queryByRole("tab", { name: /draw/i })).not.toBeInTheDocument()
		expect(screen.getByLabelText("Date")).toHaveValue("2026-12-01")
		await user.click(screen.getByRole("button", { name: "Apply date" }))
		expect(onApply).toHaveBeenCalledWith(
			expect.objectContaining({
				type: "typed",
				dataUrl: expect.stringMatching(/December.*2026/),
			})
		)
		vi.useRealTimers()
	})
})
