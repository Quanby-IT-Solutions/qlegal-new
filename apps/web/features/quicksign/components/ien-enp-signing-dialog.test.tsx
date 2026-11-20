import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { EnpSigningTermsCard } from "./ien-enp-signing-dialog"

vi.mock("@/services/orpc/client", () => ({ orpc: {}, orpcClient: {} }))

afterEach(() => cleanup())

describe("EnpSigningTermsCard", () => {
	it("keeps Confirm & sign off until the ENP accepts the signing terms", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {})
		render(
			<EnpSigningTermsCard
				fieldLabel="Notary — Signature"
				needsAssent
				pending={false}
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)
		expect(screen.getByText("Notary — Signature")).toBeInTheDocument()
		const confirm = screen.getByRole("button", { name: "Confirm & sign" })
		expect(confirm).toBeDisabled()
		await user.click(screen.getByRole("checkbox"))
		expect(confirm).toBeEnabled()
		await user.click(confirm)
		await waitFor(() => expect(onConfirm).toHaveBeenCalledWith())
	})

	it("shows a signing-terms refusal inline instead of a toast", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {
			throw new Error("Could not accept the signing terms")
		})
		render(
			<EnpSigningTermsCard
				fieldLabel="Notary — Signature"
				needsAssent
				pending={false}
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)
		await user.click(screen.getByRole("checkbox"))
		await user.click(screen.getByRole("button", { name: "Confirm & sign" }))
		expect(await screen.findByRole("alert")).toHaveTextContent(/signing terms/)
	})

	it("does not duplicate the location card's certification prompt in the seal ceremony", () => {
		render(
			<EnpSigningTermsCard
				fieldLabel="Notary — Signature"
				needsAssent
				pending={false}
				onCancel={vi.fn()}
				onConfirm={vi.fn(async () => {})}
			/>
		)
		expect(screen.getAllByRole("checkbox")).toHaveLength(1)
		expect(screen.getByText("Accept the signing terms")).toBeInTheDocument()
		expect(
			screen.queryByText(/notarial certification once for this session/i)
		).not.toBeInTheDocument()
	})

	it("shows only the terms after the location card recorded the session certification", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {})
		render(
			<EnpSigningTermsCard
				fieldLabel="Notary — Signature"
				needsAssent
				pending={false}
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)
		expect(screen.getAllByRole("checkbox")).toHaveLength(1)
		expect(screen.getByText("Accept the signing terms")).toBeInTheDocument()
		await user.click(screen.getByRole("checkbox"))
		await user.click(screen.getByRole("button", { name: "Confirm & sign" }))
		await waitFor(() => expect(onConfirm).toHaveBeenCalled())
	})

	it("Cancel hands control back", async () => {
		const user = userEvent.setup()
		const onCancel = vi.fn()
		render(
			<EnpSigningTermsCard
				fieldLabel="Notary — Signature"
				pending={false}
				onCancel={onCancel}
				onConfirm={vi.fn(async () => {})}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Cancel" }))
		expect(onCancel).toHaveBeenCalled()
	})
})
