import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QSIGN_ASSENT_WORDING } from "../lib/assent"
import { QsignSignerCeremony } from "./qsign-signer-ceremony"

const signAllSigningFields = vi.fn()
const signSigningField = vi.fn()
const completeSigning = vi.fn()
let rows: Array<Record<string, unknown>> = []

vi.mock("@repo/signing-ui", async importOriginal => {
	const actual = await importOriginal<typeof import("@repo/signing-ui")>()
	return {
		...actual,
		PdfViewerWithOverlay: ({
			fields,
		}: {
			fields: { id: string; highlighted?: boolean; signed?: boolean }[]
		}) => (
			<div
				data-testid="qsign-pdf-viewer"
				data-fields={fields
					.map(f => `${f.id}:${f.highlighted ? "highlight" : "plain"}${f.signed ? ":signed" : ""}`)
					.join(",")}
			/>
		),
	}
})

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		qsignSigning: {
			getSigningDocument: vi.fn(async () => ({ url: "https://files.example/deed.pdf" })),
			getNotarialBackdrop: vi.fn(async () => null),
			listSigningFields: vi.fn(async () => rows),
			signSigningField: (...args: unknown[]) => signSigningField(...args),
			signAllSigningFields: (...args: unknown[]) => signAllSigningFields(...args),
			declineSigning: vi.fn(),
			completeSigning: (...args: unknown[]) => completeSigning(...args),
		},
	},
}))

const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

function field(
	id: string,
	label: string,
	signed = false,
	role = "notary",
	owner = "notary-1",
	type = "signature"
) {
	return {
		id,
		role,
		type,
		quicksignSignerId: owner,
		signerUserId: null,
		label,
		page: 1,
		x: 10,
		y: 10,
		width: 40,
		height: 16,
		rotation: 0,
		signed,
		signatureValue: signed ? "Elena Reyes" : undefined,
	}
}

function renderEnp(otherSignersPending = false, notYourTurn = false, waitingForText?: string) {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
			fieldOwnerId="notary-1"
			otherSignersPending={otherSignersPending}
			notYourTurn={notYourTurn}
			waitingForText={waitingForText}
		/>
	)
}

function viewerFields() {
	return screen.getAllByTestId("qsign-pdf-viewer")[0]?.getAttribute("data-fields")
}

async function signAllButton() {
	return (await screen.findAllByRole("button", { name: /Sign all my fields/ }))[0]!
}

async function typeMark(user: ReturnType<typeof userEvent.setup>) {
	await user.click(await screen.findByRole("tab", { name: "Type" }))
	await user.type(screen.getByLabelText("Type your signature"), "Elena Reyes")
}

describe("Sign all my fields (QUA-620)", () => {
	beforeEach(() => {
		signAllSigningFields.mockReset()
		signSigningField.mockReset()
		completeSigning.mockReset()
		rows = [field("f-1", "Notary signature"), field("f-2", "Signature 3")]
		signAllSigningFields.mockImplementation(async () => {
			rows = rows.map(row => ({ ...row, signed: true, signatureValue: "Elena Reyes" }))
			return {
				batchId: "b-1",
				signedFieldIds: ["f-1", "f-2"],
				alreadySignedFieldIds: [],
				fields: [],
			}
		})
	})
	afterEach(() => cleanup())

	it("offers one action with the field count, and highlights every field before confirming", async () => {
		const user = userEvent.setup()
		renderEnp()
		const button = await signAllButton()
		expect(button).toHaveTextContent("2 fields")
		await waitFor(() => expect(viewerFields()).toBe("f-1:plain,f-2:plain"))

		await user.click(button)
		expect(await screen.findByText("2 fields highlighted on the document")).toBeInTheDocument()
		expect(viewerFields()).toBe("f-1:highlight,f-2:highlight")
		const confirm = screen.getByRole("button", { name: "Confirm and sign 2 fields" })
		expect(confirm).toBeDisabled()
		expect(signAllSigningFields).not.toHaveBeenCalled()
	})

	it("confirms once: one mark, one assent, one request for the whole batch", async () => {
		const user = userEvent.setup()
		renderEnp()
		await user.click(await signAllButton())
		await user.click(screen.getByRole("checkbox", { name: QSIGN_ASSENT_WORDING }))
		await user.click(screen.getByRole("button", { name: "Confirm and sign 2 fields" }))
		expect(await screen.findByText(/applied to all 2 of your fields/)).toBeInTheDocument()
		await typeMark(user)
		await user.click(await screen.findByRole("button", { name: "Sign 2 fields" }))
		await waitFor(() => expect(signAllSigningFields).toHaveBeenCalledTimes(1))
		expect(signAllSigningFields).toHaveBeenCalledWith(
			expect.objectContaining({
				scope,
				signatureType: "typed",
				signatureValue: "Elena Reyes",
				assentVersionId: expect.any(String),
			})
		)
		expect(signSigningField).not.toHaveBeenCalled()
		await waitFor(() => expect(viewerFields()).toBe("f-1:plain:signed,f-2:plain:signed"))
		expect(screen.queryByRole("button", { name: /Sign all my fields/ })).toBeNull()
	})

	it("asks for the email code once and retries the same batch", async () => {
		const user = userEvent.setup()
		const stepUp = Object.assign(new Error("step-up required"), {
			data: { code: "STEP_UP_REQUIRED", stepUp: true },
		})
		signAllSigningFields.mockRejectedValueOnce(stepUp)
		renderEnp()
		await user.click(await signAllButton())
		await user.click(screen.getByRole("checkbox", { name: QSIGN_ASSENT_WORDING }))
		await user.click(screen.getByRole("button", { name: "Confirm and sign 2 fields" }))
		await typeMark(user)
		await user.click(await screen.findByRole("button", { name: "Sign 2 fields" }))
		const dialog = await screen.findByRole("dialog", { name: "Email code" })
		await user.type(within(dialog).getByLabelText("Email code"), "123456")
		await user.click(within(dialog).getByRole("button", { name: "Submit code" }))
		await waitFor(() => expect(signAllSigningFields).toHaveBeenCalledTimes(2))
		expect(signAllSigningFields.mock.calls[1]?.[0]).toMatchObject({ mfaCode: "123456" })
		expect(signAllSigningFields.mock.calls[0]?.[0]).not.toHaveProperty("mfaCode")
	})

	it("leaves fields unsigned and the button available when the batch fails", async () => {
		const user = userEvent.setup()
		signAllSigningFields.mockRejectedValueOnce(new Error("The batch failed"))
		renderEnp()
		await user.click(await signAllButton())
		await user.click(screen.getByRole("checkbox", { name: QSIGN_ASSENT_WORDING }))
		await user.click(screen.getByRole("button", { name: "Confirm and sign 2 fields" }))
		await typeMark(user)
		await user.click(await screen.findByRole("button", { name: "Sign 2 fields" }))
		await waitFor(() => expect(signAllSigningFields).toHaveBeenCalledTimes(1))
		expect(viewerFields()).toContain("f-1:highlight")
		expect(viewerFields()).not.toContain("signed")
	})

	it("hides the batch action from a signer with one field or while not their turn", async () => {
		rows = [field("f-1", "Notary signature")]
		const { unmount } = renderEnp()
		// One field: the signer's name and the type, with nothing to number.
		await screen.findAllByRole("button", { name: "Sign Atty. Elena Reyes — Signature" })
		expect(screen.queryByRole("button", { name: /Sign all my fields/ })).toBeNull()
		unmount()
		rows = [field("f-1", "Notary signature"), field("f-2", "Signature 3")]
		renderEnp(true)
		await screen.findAllByText(/Waiting for earlier signers/)
		expect(screen.queryByRole("button", { name: /Sign all my fields/ })).toBeNull()
	})

	it("hides the batch action, every per-field Sign button and Sign next when it is not their turn", async () => {
		renderEnp(false, true, "Waiting for Maria Santos to sign.")
		const banners = await screen.findAllByText("Waiting for Maria Santos to sign.")
		expect(banners.length).toBeGreaterThan(0)
		expect(screen.queryByRole("button", { name: /Sign all my fields/ })).toBeNull()
		expect(
			screen.queryByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" })
		).toBeNull()
		expect(
			screen.queryByRole("button", { name: "Sign Atty. Elena Reyes — Signature 2" })
		).toBeNull()
		expect(screen.queryByRole("button", { name: "Sign next" })).toBeNull()
		// The fields stay visible, read-only, so the signer can still review the document.
		await waitFor(() => expect(viewerFields()).toBe("f-1:plain,f-2:plain"))
		expect(signSigningField).not.toHaveBeenCalled()
	})

	it("falls back to a generic banner when the roster names nobody", async () => {
		renderEnp(false, true)
		expect((await screen.findAllByText("It is not your turn to sign yet.")).length).toBeGreaterThan(
			0
		)
		expect(
			screen.queryByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" })
		).toBeNull()
	})

	it("shows per-field Sign buttons and no banner once it is their turn", async () => {
		renderEnp(false, false, "Waiting for Maria Santos to sign.")
		expect(
			(await screen.findAllByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" }))
				.length
		).toBeGreaterThan(0)
		expect(screen.queryByText("Waiting for Maria Santos to sign.")).toBeNull()
		expect(screen.queryByText("Not your turn yet")).toBeNull()
	})

	it("labels each field with the signer's name, numbering repeats (QUA-620 labels)", async () => {
		renderEnp()
		expect((await screen.findAllByText("Atty. Elena Reyes — Signature 1")).length).toBeGreaterThan(
			0
		)
		expect(screen.getAllByText("Atty. Elena Reyes — Signature 2").length).toBeGreaterThan(0)
		// The stored placement labels are no longer what the signer reads.
		expect(screen.queryByText("Notary signature")).toBeNull()
		expect(screen.queryByText("Signature 3")).toBeNull()
	})

	it("names the notary on the locked certificate slot", async () => {
		rows = [
			{
				...field("c-1", "Notary signature — certificate"),
				purpose: "notary_certificate_signature",
			},
		]
		renderEnp()
		expect(
			(
				await screen.findAllByRole("button", {
					name: "Sign Notary Atty. Elena Reyes — Certificate",
				})
			).length
		).toBeGreaterThan(0)
	})

	it("works for a principal and keeps signing field by field", async () => {
		const user = userEvent.setup()
		rows = [
			field("p-1", "Signature", false, "principal", "signer-1", "signature"),
			field("p-2", "Initials", false, "principal", "signer-1", "initials"),
			field("p-3", "Date", false, "principal", "signer-1", "date"),
		]
		render(
			<QsignSignerCeremony
				scope={scope}
				signer={{ id: "u-1", name: "Maria Santos", role: "principal" }}
				fieldOwnerId="signer-1"
			/>
		)
		expect(await signAllButton()).toHaveTextContent("3 fields")
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Maria Santos — Initials" }))[0]!
		)
		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeDisabled()
	})
})
