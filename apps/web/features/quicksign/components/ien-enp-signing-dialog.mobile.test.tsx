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
			viewerEnpSessionAttested: false,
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
		attestationHooks.preview.mockClear()
		attestationHooks.record.mockClear()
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

	it("tapping the ENP field opens the signature dialog directly, without a terms checkbox or render loop", async () => {
		const user = userEvent.setup()
		const consoleError = vi.spyOn(console, "error")
		let commits = 0
		renderDialog(() => {
			commits += 1
		})

		const fields = await screen.findAllByTestId("signing-field-content-field-enp")
		await waitFor(() => expect(fields.at(-1)).toBeEnabled())
		await user.click(fields.at(-1)!)

		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
		expect(screen.queryByText(/accept the signing terms/i)).toBeNull()
		expect(screen.queryByText(/I accept the terms of use/i)).toBeNull()
		expect(screen.queryByTestId("anchored-field-card")).toBeNull()

		const settled = commits
		await new Promise(resolve => setTimeout(resolve, 250))
		expect(commits - settled).toBeLessThanOrEqual(1)
		expect(
			consoleError.mock.calls.some(call => String(call[0]).includes("Maximum update depth"))
		).toBe(false)
	})

	it("pre-signed QuickSign copy opens signing without a certification sheet", async () => {
		attestationHooks.preview.mockClear()
		attestationHooks.record.mockClear()
		const user = userEvent.setup()
		render(
			<IenEnpSigningDialog
				open
				onOpenChange={vi.fn()}
				scope={{ kind: "quicksign", quicksignProjectId: "project-g" }}
				signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
				fieldOwnerId="notary-1"
				otherSignersPending={false}
				documentTitle="Pre-signed deed"
			/>
		)
		const fields = await screen.findAllByTestId("signing-field-content-field-enp")
		await waitFor(() => expect(fields.at(-1)).toBeEnabled())
		await user.click(fields.at(-1)!)
		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
		expect(attestationHooks.preview).not.toHaveBeenCalled()
		expect(attestationHooks.record).not.toHaveBeenCalled()
	})

	it.each(["Cancel", "Escape", "the dialog close button"])(
		"%s on the signature dialog closes only that dialog: no leave prompt, the ceremony stays open",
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
			expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
			if (how === "Cancel") {
				await user.click(screen.getByRole("button", { name: "Cancel" }))
			} else if (how === "Escape") {
				await user.keyboard("{Escape}")
			} else {
				await user.click(screen.getByRole("button", { name: "Close" }))
			}
			await waitFor(() =>
				expect(screen.queryByRole("button", { name: "Provide signature" })).toBeNull()
			)
			expect(screen.queryByText("Leave notary signing?")).toBeNull()
			expect(onOpenChange).not.toHaveBeenCalled()
			expect(
				screen.getByRole("dialog", { name: "Sign & seal as notary (ENP)" })
			).toBeInTheDocument()
		}
	)
})
