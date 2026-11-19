import { Profiler } from "react"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { IenEnpSigningDialog } from "./ien-enp-signing-dialog"

/**
 * QA (mobile, 390px): tapping the ENP field painted no bottom sheet and the page stopped
 * responding. The sheet sat under the phone shell (fixed z-100) and its dock (z-110).
 */

vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		error: vi.fn(),
		success: vi.fn(),
		info: vi.fn(),
		warning: vi.fn(),
	}),
}))

vi.mock("@repo/signing-ui", async importOriginal => {
	const actual = await importOriginal<typeof import("@repo/signing-ui")>()
	return {
		...actual,
		PdfViewerWithOverlay: ({
			fields,
			onFieldClick,
		}: {
			fields: { id: string; interactive?: boolean }[]
			onFieldClick?: (id: string) => void
		}) => (
			<div data-testid="qsign-pdf-viewer">
				{fields.map(field => (
					<div key={field.id}>
						<button
							type="button"
							data-testid={`signing-field-content-${field.id}`}
							disabled={!field.interactive}
							onClick={() => onFieldClick?.(field.id)}
						>
							field {field.id}
						</button>
					</div>
				))}
			</div>
		),
	}
})

vi.mock("@/features/qsign-signing/api/saved-signature.hooks", async importOriginal => ({
	...(await importOriginal<typeof import("@/features/qsign-signing/api/saved-signature.hooks")>()),
	useSavedSignaturesQuery: () => ({ data: { signature: null, initials: null } }),
	useSaveSavedSignatureMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDeleteSavedSignatureMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

const sessionAttested = vi.hoisted(() => ({ value: false }))
const attestationHooks = vi.hoisted(() => ({
	preview: vi.fn((..._args: unknown[]) => ({
		data: { content: "Before me personally appeared the principal." },
		isPending: false,
	})),
	record: vi.fn(async (..._args: unknown[]) => ({})),
}))

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useListAppointmentIenAttestationsQuery: () => ({
		data: {
			attestations: [],
			requiredRoles: ["enp", "principal"],
			attestationRequired: true,
			signingMode: "live",
			viewerEnpSessionAttested: sessionAttested.value,
		},
		isPending: false,
		refetch: vi.fn(),
	}),
	usePreviewAppointmentIenAttestationQuery: (...args: unknown[]) =>
		attestationHooks.preview(...args),
	useRecordAppointmentIenAttestationMutation: () => ({
		mutateAsync: attestationHooks.record,
		isPending: false,
	}),
}))

vi.mock("@/features/appointments/api/session-presence.hooks", () => ({
	usePresenceStatusQuery: () => ({
		data: { gateOpen: true, self: { livenessPassed: true, locationVerified: true } },
		isPending: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/appointments/components/ien-presence-gate", () => ({
	IenPresenceGate: () => <div>presence gate</div>,
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {},
	orpcClient: {
		qsignSigning: {
			getSigningDocument: vi.fn(async () => ({ url: "https://files.example/deed.pdf" })),
			getNotarialBackdrop: vi.fn(async () => ({
				scope: { kind: "meeting", appointmentId: "apt-1", documentFileObjectId: "file-2" },
				pdfBase64: Buffer.from("%PDF-1.4").toString("base64"),
				pageCount: 2,
				contentPageCount: 1,
			})),
			listSigningFields: vi.fn(async () => [
				{
					id: "field-enp",
					role: "notary",
					type: "signature",
					quicksignSignerId: "notary-1",
					signerUserId: null,
					label: "ENP signature",
					page: 1,
					x: 10,
					y: 10,
					width: 40,
					height: 16,
					rotation: 0,
					signed: false,
				},
			]),
			autoFillSigningFields: vi.fn(),
			acceptSigningAssent: vi.fn(async () => ({})),
			declineSigning: vi.fn(),
			completeSigning: vi.fn(),
		},
	},
}))

function mockPhoneViewport() {
	Object.defineProperty(window, "innerWidth", { configurable: true, value: 390 })
	window.matchMedia = vi.fn().mockImplementation((query: string) => ({
		// Phone: every max-width query matches, every min-width (sm/lg) query does not.
		matches: /max-width/.test(query),
		media: query,
		onchange: null,
		addListener: vi.fn(),
		removeListener: vi.fn(),
		addEventListener: vi.fn(),
		removeEventListener: vi.fn(),
		dispatchEvent: vi.fn(),
	})) as unknown as typeof window.matchMedia
}

function renderDialog(onCommit: () => void) {
	return render(
		<Profiler id="enp-dialog" onRender={onCommit}>
			<IenEnpSigningDialog
				open
				onOpenChange={vi.fn()}
				scope={{ kind: "meeting", appointmentId: "apt-1", documentFileObjectId: "file-2" }}
				signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
				fieldOwnerId="notary-1"
				otherSignersPending={false}
				documentTitle="Live 2"
			/>
		</Profiler>
	)
}

describe("IenEnpSigningDialog on a phone", () => {
	beforeEach(() => {
		mockPhoneViewport()
		sessionAttested.value = false
		vi.stubGlobal(
			"URL",
			Object.assign(URL, {
				createObjectURL: vi.fn(() => "blob:notarial-backdrop"),
				revokeObjectURL: vi.fn(),
			})
		)
	})

	afterEach(() => {
		cleanup()
		vi.unstubAllGlobals()
	})

	it("tapping the ENP field opens the terms + certification as a bottom sheet above the phone shell, without a render loop", async () => {
		const user = userEvent.setup()
		const consoleError = vi.spyOn(console, "error")
		let commits = 0
		renderDialog(() => {
			commits += 1
		})

		const fields = await screen.findAllByTestId("signing-field-content-field-enp")
		await waitFor(() => expect(fields.at(-1)).toBeEnabled())
		await user.click(fields.at(-1)!)

		const sheet = await screen.findByTestId("anchored-field-card")
		await waitFor(() => expect(sheet).toHaveAttribute("data-side", "sheet"))
		// Painted above the phone shell (fixed z-100) and its dock (z-110), on the viewport layer.
		expect(sheet.className).toMatch(/\bz-\[120\]/)
		expect(sheet.className).toMatch(/\bfixed\b/)
		expect(sheet.className).not.toMatch(/\binvisible\b/)
		expect(within(sheet).getByText("Before you sign as notary")).toBeInTheDocument()
		expect(within(sheet).getAllByRole("checkbox")).toHaveLength(2)
		expect(within(sheet).getByRole("button", { name: "Confirm & sign" })).toBeDisabled()

		// Settled: several animation frames later nothing keeps re-rendering.
		const settled = commits
		await new Promise(resolve => setTimeout(resolve, 250))
		expect(commits - settled).toBeLessThanOrEqual(1)
		expect(
			consoleError.mock.calls.some(call => String(call[0]).includes("Maximum update depth"))
		).toBe(false)

		// The sheet answers: checking both boxes enables Confirm & sign.
		for (const box of within(sheet).getAllByRole("checkbox")) await user.click(box)
		expect(within(sheet).getByRole("button", { name: "Confirm & sign" })).toBeEnabled()
	})

	it("after this session's certification, the sheet asks only for the signing terms and the guide says so", async () => {
		sessionAttested.value = true
		const user = userEvent.setup()
		renderDialog(() => {})
		expect(
			screen.getByText(/accept the signing terms \(certification already confirmed this session\)/)
		).toBeInTheDocument()
		expect(screen.queryByText(/confirm the certification \(once per session\)/)).toBeNull()

		const fields = await screen.findAllByTestId("signing-field-content-field-enp")
		await waitFor(() => expect(fields.at(-1)).toBeEnabled())
		await user.click(fields.at(-1)!)
		const sheet = await screen.findByTestId("anchored-field-card")
		expect(within(sheet).getByText("Accept the signing terms")).toBeInTheDocument()
		expect(within(sheet).getAllByRole("checkbox")).toHaveLength(1)
	})

	it("pre-signed (QuickSign copy) with no ENP certification this session: asks for it and records it on the appointment document", async () => {
		attestationHooks.preview.mockClear()
		attestationHooks.record.mockClear()
		const user = userEvent.setup()
		render(
			<IenEnpSigningDialog
				open
				onOpenChange={vi.fn()}
				scope={{ kind: "quicksign", quicksignProjectId: "project-g" }}
				attestationDocument={{ appointmentId: "apt-g", documentFileObjectId: "file-g" }}
				signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
				fieldOwnerId="notary-1"
				otherSignersPending={false}
				documentTitle="Pre-signed deed"
			/>
		)
		expect(screen.getByText(/confirm the certification \(once per session\)/)).toBeInTheDocument()
		expect(screen.queryByText(/already confirmed this session/)).toBeNull()
		expect(attestationHooks.preview).toHaveBeenCalledWith(
			"apt-g",
			"file-g",
			"enp",
			expect.objectContaining({ enabled: true })
		)

		const fields = await screen.findAllByTestId("signing-field-content-field-enp")
		await waitFor(() => expect(fields.at(-1)).toBeEnabled())
		await user.click(fields.at(-1)!)
		const sheet = await screen.findByTestId("anchored-field-card")
		expect(within(sheet).getByText("Before you sign as notary")).toBeInTheDocument()
		expect(within(sheet).getAllByRole("checkbox")).toHaveLength(2)
		for (const box of within(sheet).getAllByRole("checkbox")) await user.click(box)
		await user.click(within(sheet).getByRole("button", { name: "Confirm & sign" }))
		await waitFor(() =>
			expect(attestationHooks.record).toHaveBeenCalledWith(
				expect.objectContaining({ id: "apt-g", documentFileId: "file-g", role: "enp" })
			)
		)
	})

	it("never claims the certification was confirmed when the ceremony has no IEN document", () => {
		render(
			<IenEnpSigningDialog
				open
				onOpenChange={vi.fn()}
				scope={{ kind: "quicksign", quicksignProjectId: "project-ren" }}
				signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
				fieldOwnerId="notary-1"
				otherSignersPending={false}
				documentTitle="Remote deed"
			/>
		)
		expect(screen.getByText("Tap your field: accept the signing terms")).toBeInTheDocument()
		expect(screen.queryByText(/already confirmed this session/)).toBeNull()
	})

	it.each([
		["individual", undefined],
		["multiple", "multiple"],
	] as const)(
		"previews and records the %s certification text for the document's principals",
		async (expected, prop) => {
			attestationHooks.preview.mockClear()
			attestationHooks.record.mockClear()
			const user = userEvent.setup()
			render(
				<IenEnpSigningDialog
					open
					onOpenChange={vi.fn()}
					scope={{ kind: "meeting", appointmentId: "apt-1", documentFileObjectId: "file-2" }}
					signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
					fieldOwnerId="notary-1"
					otherSignersPending={false}
					documentTitle="Live 2"
					{...(prop ? { attestationSignerCount: prop } : {})}
				/>
			)
			expect(attestationHooks.preview).toHaveBeenCalledWith(
				"apt-1",
				"file-2",
				"enp",
				expect.objectContaining({ signerCount: expected })
			)
			const fields = await screen.findAllByTestId("signing-field-content-field-enp")
			await waitFor(() => expect(fields.at(-1)).toBeEnabled())
			await user.click(fields.at(-1)!)
			const sheet = await screen.findByTestId("anchored-field-card")
			for (const box of within(sheet).getAllByRole("checkbox")) await user.click(box)
			await user.click(within(sheet).getByRole("button", { name: "Confirm & sign" }))
			await waitFor(() =>
				expect(attestationHooks.record).toHaveBeenCalledWith(
					expect.objectContaining({ role: "enp", signerCount: expected })
				)
			)
		}
	)

	it.each(["Cancel", "Escape", "Escape outside the sheet", "the dialog close button"])(
		"%s on the sheet closes only the sheet: no leave prompt, the dialog stays open",
		async how => {
			const user = userEvent.setup()
			const onOpenChange = vi.fn()
			render(
				<IenEnpSigningDialog
					open
					onOpenChange={onOpenChange}
					scope={{ kind: "meeting", appointmentId: "apt-1", documentFileObjectId: "file-2" }}
					signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
					fieldOwnerId="notary-1"
					otherSignersPending={false}
					documentTitle="Live 2"
				/>
			)
			const fields = await screen.findAllByTestId("signing-field-content-field-enp")
			await waitFor(() => expect(fields.at(-1)).toBeEnabled())
			await user.click(fields.at(-1)!)
			const sheet = await screen.findByTestId("anchored-field-card")
			if (how === "Cancel") {
				await user.click(within(sheet).getByRole("button", { name: "Cancel" }))
			} else if (how === "Escape") {
				await user.keyboard("{Escape}")
			} else if (how === "Escape outside the sheet") {
				// Focus left the sheet (e.g. a tap on the PDF): the dialog's document-level Escape.
				fields.at(-1)!.focus()
				await user.keyboard("{Escape}")
			} else {
				await user.click(screen.getByRole("button", { name: "Close" }))
			}
			await waitFor(() => expect(screen.queryByTestId("anchored-field-card")).toBeNull())
			expect(screen.queryByText("Leave notary signing?")).toBeNull()
			expect(onOpenChange).not.toHaveBeenCalled()
			expect(
				screen.getByRole("dialog", { name: "Sign & seal as notary (ENP)" })
			).toBeInTheDocument()
		}
	)
})
