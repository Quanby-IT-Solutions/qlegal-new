import { cleanup, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"

import { EnpCertificationCard } from "./ien-enp-signing-dialog"

vi.mock("@/services/orpc/client", () => ({ orpc: {}, orpcClient: {} }))

afterEach(() => cleanup())

describe("EnpCertificationCard", () => {
	it("keeps Confirm & sign off until the ENP checks the certification, then records the (edited) text", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {})
		render(
			<EnpCertificationCard
				fieldLabel="Notary — Signature"
				notarizationType="acknowledgment"
				attestationText="Before me personally appeared the principal."
				loading={false}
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
		await waitFor(() =>
			expect(onConfirm).toHaveBeenCalledWith("Before me personally appeared the principal.")
		)
	})

	it("shows the server's refusal inline instead of a toast", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {
			throw new Error("Set required notarial attestation template text")
		})
		render(
			<EnpCertificationCard
				fieldLabel="Notary — Signature"
				attestationText="Text"
				loading={false}
				pending={false}
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)
		await user.click(screen.getByRole("checkbox"))
		await user.click(screen.getByRole("button", { name: "Confirm & sign" }))
		expect(await screen.findByRole("alert")).toHaveTextContent(/attestation template/)
	})

	it("asks for the signing terms and the certification in the same card", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {})
		render(
			<EnpCertificationCard
				fieldLabel="Notary — Signature"
				needsAssent
				needsCertification
				attestationText="Text"
				loading={false}
				pending={false}
				onCancel={vi.fn()}
				onConfirm={onConfirm}
			/>
		)
		const boxes = screen.getAllByRole("checkbox")
		expect(boxes).toHaveLength(2)
		const confirm = screen.getByRole("button", { name: "Confirm & sign" })
		await user.click(boxes[0]!)
		expect(confirm).toBeDisabled()
		await user.click(boxes[1]!)
		expect(confirm).toBeEnabled()
		await user.click(confirm)
		await waitFor(() => expect(onConfirm).toHaveBeenCalled())
	})

	it("shows only the terms when the ENP already certified this session", async () => {
		const user = userEvent.setup()
		const onConfirm = vi.fn(async () => {})
		render(
			<EnpCertificationCard
				fieldLabel="Notary — Signature"
				needsAssent
				needsCertification={false}
				attestationText="Text"
				loading={false}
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
			<EnpCertificationCard
				fieldLabel="Notary — Signature"
				attestationText="Text"
				loading={false}
				pending={false}
				onCancel={onCancel}
				onConfirm={vi.fn(async () => {})}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Cancel" }))
		expect(onCancel).toHaveBeenCalled()
	})
})
