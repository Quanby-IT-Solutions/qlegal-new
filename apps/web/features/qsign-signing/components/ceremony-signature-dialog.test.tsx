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
	savedSignatureKindForField: (field: SigningUiField | null) =>
		field?.type === "INITIAL" ? "initials" : "signature",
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
		["ENP", "drawn", "INITIAL"],
		["principal", "uploaded", "INITIAL"],
	] as const)(
		"%s can immediately apply a saved %s %s without Use default",
		async (role, signatureType, type) => {
			const user = userEvent.setup()
			const kind = type === "INITIAL" ? "initials" : "signature"
			query.data = { [kind]: { signatureType, value: savedImage } }
			const onApply = vi.fn(async () => {})
			render(
				<CeremonySignatureDialog
					open
					field={{ ...field, type, label: `${role} ${kind}` }}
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

	it.each(["SIGNATURE", "INITIAL"] as const)(
		"enables Apply when the saved %s arrives after the dialog opens",
		async type => {
			query.isLoading = true
			const props = {
				open: true,
				field: { ...field, type },
				onOpenChange: vi.fn(),
				onApply: vi.fn(async () => {}),
			}
			const { rerender } = render(<CeremonySignatureDialog {...props} />)
			expect(screen.getByRole("button", { name: "Provide signature" })).toBeDisabled()
			query.data = {
				[type === "INITIAL" ? "initials" : "signature"]: {
					signatureType: "drawn",
					value: savedImage,
				},
			}
			query.isLoading = false
			rerender(<CeremonySignatureDialog {...props} />)
			await waitFor(() =>
				expect(screen.getByRole("button", { name: "Apply signature" })).toBeEnabled()
			)
		}
	)

	it("selects the correct saved mark again when moving from a signature to initials", async () => {
		const user = userEvent.setup()
		const initialsImage = "data:image/png;base64,aW5pdGlhbHM="
		query.data = { signature: { value: savedImage }, initials: { value: initialsImage } }
		const onApply = vi.fn(async () => {})
		const props = { open: true, onOpenChange: vi.fn(), onApply }
		const { rerender } = render(<CeremonySignatureDialog {...props} field={field} />)
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Apply signature" })).toBeEnabled()
		)
		rerender(
			<CeremonySignatureDialog {...props} field={{ ...field, id: "initials-1", type: "INITIAL" }} />
		)
		await waitFor(() =>
			expect(screen.getByRole("button", { name: "Apply signature" })).toBeEnabled()
		)
		await user.click(screen.getByRole("button", { name: "Apply signature" }))
		expect(onApply).toHaveBeenCalledWith(
			expect.objectContaining({ type: "default", dataUrl: initialsImage })
		)
	})
})
