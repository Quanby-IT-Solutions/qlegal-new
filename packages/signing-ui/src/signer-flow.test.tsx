import { useState } from "react"
import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { SignerFlow, type SignerIdentity } from "./signer-flow.js"
import type { SigningUiDataSource, SigningUiField, SigningUiSubmitInput } from "./types.js"

const principal: SignerIdentity = { id: "principal-1", name: "Elena Cruz", role: "principal" }
const enp: SignerIdentity = { id: "enp-1", name: "Juan Dela Cruz", role: "enp" }

function field(id: string, label: string): SigningUiField {
	return {
		id,
		type: "SIGNATURE",
		label,
		pageNumber: 1,
		x: 72,
		y: 140,
		width: 160,
		height: 48,
		signed: false,
		recipientId: id,
	}
}

function memorySource() {
	const signed: string[] = []
	const submits: SigningUiSubmitInput[] = []
	let completions = 0
	const source: SigningUiDataSource = {
		loadDocument: async () => ({ url: "memory://session.pdf" }),
		listFields: async () => [],
		saveField: async () => {},
		signField: async (_documentId, fieldId) => {
			signed.push(fieldId)
		},
		decline: async () => {},
		submit: async (_documentId, input) => {
			if (completions === 1 && !input?.mfaCode) {
				throw new Error("step-up required")
			}
			completions += 1
			submits.push(input ?? {})
			return { ok: true }
		},
	}
	return { source, signed, submits }
}

function HostEmbed({ events, source }: { events: string[]; source: SigningUiDataSource }) {
	const [phase, setPhase] = useState<"principal" | "waiting" | "enp">("principal")
	const signer = phase === "principal" ? principal : enp
	const fields =
		phase === "principal"
			? [field("p-field", "Principal signature")]
			: [field("e-field", "ENP signature")]
	return (
		<div>
			<section aria-label="Video">Live session</section>
			{phase === "waiting" ? (
				<button type="button" onClick={() => setPhase("enp")}>
					Signers finished
				</button>
			) : null}
			<SignerFlow
				key={signer.id}
				documentId="doc-1"
				dataSource={source}
				signer={signer}
				fields={fields}
				otherSignersPending={phase === "waiting"}
				assentSlot={({ accept, acceptedVersionId }) => (
					<button type="button" onClick={() => accept("policy-v3")}>
						{acceptedVersionId ? `Accepted ${acceptedVersionId}` : "Accept policy-v3"}
					</button>
				)}
				stepUpSlot={async () => "123456"}
				isStepUp={error => error instanceof Error && /step-up/i.test(error.message)}
				certificateSlot={
					signer.role === "enp"
						? ({ onReady }) => (
								<button
									type="button"
									onClick={() => onReady({ p12Base64: "CERT-BYTES", passphrase: "phrase-value" })}
								>
									Use certificate
								</button>
							)
						: undefined
				}
				onFieldSigned={event => events.push(`signed:${event.signerId}:${event.fieldId}`)}
				onDeclined={event => events.push(`declined:${event.signerId}:${event.reason}`)}
				onCompleted={event => {
					events.push(`completed:${event.signerId}:${event.assentVersionId}`)
					if (event.signerId === principal.id) setPhase("waiting")
				}}
			/>
		</div>
	)
}

describe("SignerFlow host embed", () => {
	it("a principal and then the ENP sign on one page, in order", async () => {
		const user = userEvent.setup()
		const events: string[] = []
		const { source, submits } = memorySource()
		render(<HostEmbed events={events} source={source} />)
		expect(screen.getByRole("region", { name: "Video" })).toHaveTextContent("Live session")

		await user.click(screen.getByRole("button", { name: "Sign Principal signature" }))
		await user.click(screen.getByRole("button", { name: "Accept policy-v3" }))
		await user.click(screen.getByRole("button", { name: "Complete signature" }))

		expect(await screen.findByRole("status")).toHaveTextContent("Waiting for signers")
		expect(screen.getByRole("button", { name: "Sign ENP signature" })).toBeDisabled()

		await user.click(screen.getByRole("button", { name: "Signers finished" }))
		expect(screen.queryByRole("status")).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Use certificate" }))
		await user.click(screen.getByRole("button", { name: "Accept policy-v3" }))
		await user.click(screen.getByRole("button", { name: "Sign ENP signature" }))
		await user.click(screen.getByRole("button", { name: "Complete signature" }))

		await waitFor(() =>
			expect(events).toEqual([
				"signed:principal-1:p-field",
				"completed:principal-1:policy-v3",
				"signed:enp-1:e-field",
				"completed:enp-1:policy-v3",
			])
		)
		expect(submits[0]).toEqual({ assentVersionId: "policy-v3" })
		expect(submits[0]).not.toHaveProperty("assentPresentationId")
		expect(submits[1]).toMatchObject({
			mfaCode: "123456",
			p12Base64: "CERT-BYTES",
			passphrase: "phrase-value",
			assentVersionId: "policy-v3",
		})
		expect(submits[1]).not.toHaveProperty("assentPresentationId")
	})

	it("drops the certificate after the completion request, including a step-up retry", async () => {
		const user = userEvent.setup()
		const submits: SigningUiSubmitInput[] = []
		const source: SigningUiDataSource = {
			loadDocument: async () => ({ url: "memory://session.pdf" }),
			listFields: async () => [],
			saveField: async () => {},
			signField: async () => {},
			submit: async (_documentId, input) => {
				submits.push(input ?? {})
				if (submits.length === 1) throw new Error("step-up required")
				return { ok: true }
			},
		}
		render(
			<SignerFlow
				documentId="doc-1"
				dataSource={source}
				signer={enp}
				fields={[field("e-field", "ENP signature")]}
				assentSlot={({ accept }) => (
					<button type="button" onClick={() => accept("policy-v3")}>
						Accept policy-v3
					</button>
				)}
				stepUpSlot={async () => "654321"}
				isStepUp={error => error instanceof Error && /step-up/i.test(error.message)}
				certificateSlot={({ onReady }) => (
					<button
						type="button"
						onClick={() => onReady({ p12Base64: "CERT-BYTES", passphrase: "phrase-value" })}
					>
						Use certificate
					</button>
				)}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Use certificate" }))
		await user.click(screen.getByRole("button", { name: "Accept policy-v3" }))
		await user.click(screen.getByRole("button", { name: "Complete signature" }))
		await waitFor(() => expect(submits).toHaveLength(2))
		expect(submits[0]).toMatchObject({
			p12Base64: "CERT-BYTES",
			passphrase: "phrase-value",
			assentVersionId: "policy-v3",
		})
		expect(submits[1]).toMatchObject({
			mfaCode: "654321",
			p12Base64: "CERT-BYTES",
			passphrase: "phrase-value",
			assentVersionId: "policy-v3",
		})
		expect(submits[1]).not.toHaveProperty("assentPresentationId")
		await user.click(screen.getByRole("button", { name: "Complete signature" }))
		await waitFor(() => expect(submits).toHaveLength(3))
		expect(submits[2]).toEqual({ assentVersionId: "policy-v3" })
		expect(submits[2]).not.toHaveProperty("p12Base64")
		expect(submits[2]).not.toHaveProperty("passphrase")
	})

	it("declines with a reason through the adapter only", async () => {
		const user = userEvent.setup()
		const decline = vi.fn(async () => {})
		const onDeclined = vi.fn()
		const source: SigningUiDataSource = {
			loadDocument: async () => ({ url: "memory://session.pdf" }),
			listFields: async () => [],
			saveField: async () => {},
			signField: async () => {},
			decline,
			submit: vi.fn(async () => ({ ok: true })),
		}
		render(
			<SignerFlow
				documentId="doc-1"
				dataSource={source}
				signer={principal}
				fields={[field("p-field", "Principal signature")]}
				onDeclined={onDeclined}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Decline to sign" }))
		expect(screen.getByRole("dialog", { name: "Decline to sign?" })).toHaveAttribute(
			"aria-modal",
			"true"
		)
		await user.keyboard("{Escape}")
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Decline to sign" })).toHaveFocus()
		await user.click(screen.getByRole("button", { name: "Decline to sign" }))
		await user.type(screen.getByLabelText("Reason for declining"), "Wrong terms")
		await user.click(screen.getByRole("button", { name: "Confirm decline" }))
		await waitFor(() =>
			expect(decline).toHaveBeenCalledWith({ documentId: "doc-1", reason: "Wrong terms" })
		)
		expect(onDeclined).toHaveBeenCalledWith({
			documentId: "doc-1",
			signerId: "principal-1",
			reason: "Wrong terms",
		})
		expect(source.submit).not.toHaveBeenCalled()
	})

	it("does not fetch, beacon, or write storage outside the data source", async () => {
		const user = userEvent.setup()
		const fetchSpy = vi.spyOn(globalThis, "fetch")
		const xhrSpy = vi.spyOn(XMLHttpRequest.prototype, "open")
		const beacon = vi.fn(() => true)
		Object.defineProperty(navigator, "sendBeacon", { configurable: true, value: beacon })
		const storageSpy = vi.spyOn(Storage.prototype, "setItem")
		const signField = vi.fn(async () => {})
		const source: SigningUiDataSource = {
			loadDocument: async () => ({ url: "memory://session.pdf" }),
			listFields: async () => [],
			saveField: async () => {},
			signField,
			submit: async () => ({ ok: true }),
		}
		render(
			<SignerFlow
				documentId="doc-1"
				dataSource={source}
				signer={principal}
				fields={[field("p-field", "Principal signature")]}
			/>
		)
		await user.click(screen.getByRole("button", { name: "Sign Principal signature" }))
		await waitFor(() => expect(signField).toHaveBeenCalled())
		expect(fetchSpy).not.toHaveBeenCalled()
		expect(xhrSpy).not.toHaveBeenCalled()
		expect(beacon).not.toHaveBeenCalled()
		expect(storageSpy).not.toHaveBeenCalled()
		fetchSpy.mockRestore()
		xhrSpy.mockRestore()
		storageSpy.mockRestore()
	})
})
