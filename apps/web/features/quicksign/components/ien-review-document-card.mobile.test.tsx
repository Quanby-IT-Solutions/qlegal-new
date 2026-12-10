import { cleanup, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { IenReviewDocumentCard } from "./ien-review-document-card"

/** Mobile (< md) /ien-session redesign: presentation only, desktop keeps its step panel. */

const env = vi.hoisted(() => ({
	mobile: false,
	anchorReady: false,
	project: undefined as Record<string, unknown> | undefined,
	appointment: undefined as Record<string, unknown> | undefined,
}))

vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		error: vi.fn(),
		success: vi.fn(),
		info: vi.fn(),
		warning: vi.fn(),
	}),
}))

vi.mock("@/core/hooks/use-mobile", () => ({ useIsMobile: () => env.mobile }))

// Stable hook results: fresh objects per render would re-run the card's effects forever.
const stable = vi.hoisted(() => {
	const fn = () => () => undefined
	const mutation = { mutateAsync: fn(), mutate: fn(), isPending: false }
	const query = (data?: unknown) => ({
		data,
		isError: false,
		isFetching: false,
		isPending: false,
		refetch: fn(),
	})
	return {
		mutation,
		empty: query(),
		appointment: query({ id: "appt-1", clientId: "client-1", clientName: "clients Testing" }),
		edst: query({ documents: [] }),
		profile: query({ id: "enp-1", email: "enp@example.com", name: "Notary Testing" }),
		projectQueries: new Map<unknown, ReturnType<typeof query>>(),
		query,
		plotting: {
			handleConfirmPlotDone: async () => true,
			handlePlotClick: async () => undefined,
			isConfirmingPlot: false,
			isPlottingPending: false,
			plotConfirmOpen: false,
			setPlotConfirmOpen: fn(),
		},
		signCompletion: {
			handleCancelSign: fn(),
			handleConfirmSignDone: fn(),
			isConfirmingSign: false,
			localEnpSigned: false,
			openEnpSigningTab: fn(),
			setSignConfirmOpen: fn(),
			signConfirmOpen: false,
		},
	}
})

function projectQuery() {
	let result = stable.projectQueries.get(env.project)
	if (!result) {
		result = stable.query(env.project)
		stable.projectQueries.set(env.project, result)
	}
	return result
}

vi.mock("../api/quicksign.hooks", () => ({
	useFinalizeQuicksignMutation: () => stable.mutation,
	useInitiateQuicksignSigningMutation: () => stable.mutation,
	useSetQuicksignQuoteSignersMutation: () => stable.mutation,
	useQuicksignProjectQuery: () => projectQuery(),
}))

vi.mock("../api/use-quicksign-plotting", () => ({
	useQuicksignPlotting: () => stable.plotting,
}))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => (env.appointment ? stable.appointment : stable.empty),
	useRescheduleIenSignerSlotsMutation: () => stable.mutation,
}))

vi.mock("@/features/appointments/api/ien-attestation.hooks", () => ({
	useListAppointmentIenAttestationsQuery: () => stable.empty,
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useListMeetingDocumentSignersQuery: () => stable.empty,
	useMeetingEnbSigningStatusQuery: () => stable.empty,
	useMeetingSigningUpdatedSync: () => undefined,
}))

vi.mock("@/features/appointments/api/use-ien-enp-sign-completion", () => ({
	clearEnpSignPending: vi.fn(),
	useIenEnpSignCompletion: () => stable.signCompletion,
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => stable.profile,
}))

vi.mock("@/services/ws/ws-client", () => ({ subscribeQlegalEvent: () => () => {} }))

vi.mock("@/features/qsign-signing/lib/qsign-work-tab", async importOriginal => ({
	...(await importOriginal<typeof import("@/features/qsign-signing/lib/qsign-work-tab")>()),
	subscribeQsignWorkDone: () => () => {},
	watchQsignWorkTab: () => () => {},
}))

vi.mock("./ien-document-preview", () => ({
	IenDocumentPreview: ({ mobile }: { mobile?: boolean }) => (
		<div data-testid="ien-preview" data-mobile={String(Boolean(mobile))} />
	),
}))

vi.mock("@/features/document-review/components/mobile/mobile-fullscreen-document-viewer", () => ({
	MobileFullscreenDocumentViewer: ({
		open,
		fileObjectId,
		displayName,
	}: {
		open: boolean
		fileObjectId: string
		displayName: string
	}) =>
		open ? (
			<div
				role="dialog"
				aria-label={`Preview of ${displayName}`}
				data-testid="mobile-fullscreen-document-viewer"
				data-file={fileObjectId}
			/>
		) : null,
}))

vi.mock("@/features/qsign-signing/components/qsign-field-placement", () => ({
	QsignFieldPlacement: () => <div data-testid="qsign-placement" />,
}))

vi.mock("./enp-location-anchor-card", async () => {
	const React = await import("react")
	return {
		EnpLocationAnchorCard: ({
			open,
			onReady,
		}: {
			open?: boolean
			onReady: (ready: boolean) => void
		}) => {
			React.useEffect(() => {
				if (env.anchorReady) onReady(true)
			}, [onReady])
			return open ? <div data-testid="enp-location-dialog" /> : null
		},
	}
})

vi.mock("@/features/edst/components/edst-details-card", () => ({
	EdstDetailsCard: () => null,
	EdstStatusChip: () => <span data-testid="edst-status-chip" />,
}))
vi.mock("@/features/edst/api/edst.hooks", () => ({ useEdstDocumentsQuery: () => stable.edst }))
vi.mock("@/features/edst/components/enp-confirmed-edst-sheet", () => ({
	EnpConfirmedEdstSheet: () => null,
}))
vi.mock("@/features/messages/components/dm-peer-chat-sheet", () => ({
	DmPeerChatSheet: ({ open }: { open: boolean }) =>
		open ? <div data-testid="dm-peer-chat-sheet" /> : null,
}))
vi.mock("@/features/messages/components/dm-peer-unread-badge", () => ({
	DmPeerUnreadBadge: () => null,
}))
vi.mock("@/features/appointments/components/meeting/document-preview-with-kyc-dialog", () => ({
	downloadFile: vi.fn(async () => undefined),
}))
vi.mock("@/features/appointments/components/meeting/dialogs/plot-confirm-dialog", () => ({
	PlotConfirmDialog: () => null,
}))
vi.mock("@/features/appointments/components/meeting/dialogs/sign-confirm-dialog", () => ({
	SignConfirmDialog: () => null,
}))
vi.mock("@/features/appointments/components/meeting/enb-principal-handoff-panel", () => ({
	EnbPrincipalHandoffPanel: () => null,
}))
vi.mock("./quicksign-notarized-pdf-actions", () => ({
	QuicksignNotarizedPdfActions: () => null,
	useQuicksignNotarizedPdf: () => ({
		documentPassword: "QX7-4492",
		servesOriginalUpload: false,
		sealedPdfStored: true,
		actionsBusy: false,
		viewPending: false,
		viewOnCooldown: false,
		downloading: false,
		view: async () => undefined,
		download: async () => undefined,
		previewDialog: null,
	}),
}))

vi.mock("@/features/appointments/components/meeting/document/signer-management-modal", () => ({
	SignerManagementModal: ({ isOpen }: { isOpen: boolean }) =>
		isOpen ? (
			<div role="dialog" aria-label="Select Signers" data-testid="signer-management-stub" />
		) : null,
}))

function makeProject(overrides: Record<string, unknown> = {}) {
	return {
		id: "qs-1",
		ownerId: "enp-1",
		status: "draft",
		signingMode: "live",
		signingProvider: "qsign",
		plotCompletedAt: null,
		appointmentId: null,
		documentFileId: "file-1",
		signatories: [
			{
				id: "sig-p",
				role: "principal",
				email: "client@example.com",
				name: "clients Testing",
				order: 0,
				signedAt: null,
			},
			{
				id: "sig-n",
				role: "notary",
				email: "enp@example.com",
				name: "Notary Testing",
				order: 1,
				signedAt: null,
			},
		],
		...overrides,
	}
}

// Stable like the documents panel's rows: a fresh [] per render re-runs the slot sync effect.
const NO_SLOTS: never[] = []
const NO_PARTIES: never[] = []
const NO_ROLES: never[] = []
const PRINCIPAL = { email: "client@example.com", firstName: "clients", lastName: "Testing" }
const MEETING = {} as never

function renderCard(extra: Partial<React.ComponentProps<typeof IenReviewDocumentCard>> = {}) {
	return render(
		<IenReviewDocumentCard
			projectId="qs-1"
			documentIndex={1}
			documentTitle="Affidavit-of-Loss.pdf"
			principal={PRINCIPAL}
			sessionSignerRoles={NO_ROLES}
			sessionSignerSlots={NO_SLOTS}
			reviewParties={NO_PARTIES}
			notarizationType={"jurat" as never}
			meeting={MEETING}
			{...extra}
		/>
	)
}

beforeEach(() => {
	env.mobile = false
	env.anchorReady = false
	env.appointment = undefined
	env.project = makeProject()
})

afterEach(cleanup)

describe("IenReviewDocumentCard mobile layout", () => {
	it("Plot fields: compact progress, one instruction, footer with Place + locked Continue", () => {
		env.mobile = true
		renderCard()

		const progress = screen.getByTestId("ien-mobile-step-progress")
		expect(progress).toHaveTextContent("Step 2 of 4 · Plot fields")
		expect(
			within(progress.parentElement!).getByText(
				"Place each signer’s fields in the right spot on the document."
			)
		).toBeInTheDocument()
		expect(screen.queryByText("Document fields")).not.toBeInTheDocument()
		expect(screen.queryByRole("navigation", { name: "Document progress" })).not.toBeInTheDocument()
		expect(screen.getByTestId("ien-preview")).toHaveAttribute("data-mobile", "true")

		const footer = screen.getByTestId("ien-mobile-footer")
		expect(within(footer).getByRole("button", { name: "Place signature field" })).toBeEnabled()
		expect(within(footer).getByRole("button", { name: /Continue to parties sign/ })).toBeDisabled()
		expect(within(footer).getByText("Place a signature field first.")).toBeInTheDocument()
	})

	it("Plot fields: Place opens the existing field placement", async () => {
		env.mobile = true
		const user = userEvent.setup()
		renderCard()

		await user.click(screen.getByRole("button", { name: "Place signature field" }))
		expect(screen.getByTestId("qsign-placement")).toBeInTheDocument()
	})

	it("Steps sheet: going back to plotted Plot fields enables Continue", async () => {
		env.mobile = true
		env.project = makeProject({ plotCompletedAt: "2026-12-06T04:00:00Z" })
		const user = userEvent.setup()
		renderCard()

		// Plotted documents open on Parties sign; go back to Plot fields from the steps sheet.
		const progress = screen.getByTestId("ien-mobile-step-progress")
		expect(progress).toHaveTextContent("Step 3 of 4 · Parties sign")
		await user.click(progress)
		const list = await screen.findByRole("list", { name: "Session steps" })
		await user.click(within(list).getByRole("button", { name: /Plot fields/ }))

		expect(screen.getByTestId("ien-mobile-step-progress")).toHaveTextContent(
			"Step 2 of 4 · Plot fields"
		)
		const footer = screen.getByTestId("ien-mobile-footer")
		expect(within(footer).getByRole("button", { name: /Continue to parties sign/ })).toBeEnabled()
		expect(within(footer).queryByRole("button", { name: "Place signature field" })).toBeNull()
	})

	it("Parties sign: footer asks to confirm location, then opens the existing dialog", async () => {
		env.mobile = true
		env.project = makeProject({
			plotCompletedAt: "2026-12-06T04:00:00Z",
			appointmentId: "appt-1",
			status: "pending_signatures",
		})
		const user = userEvent.setup()
		renderCard()

		const footer = screen.getByTestId("ien-mobile-footer")
		const confirm = within(footer).getByRole("button", { name: "Confirm location and attestation" })
		expect(
			within(footer).getByText(
				"Confirm signing location and ENP attestation above before sending links."
			)
		).toBeInTheDocument()
		expect(screen.getByText("Signing location and ENP attestation")).toBeInTheDocument()
		await user.click(confirm)
		expect(screen.getByTestId("enp-location-dialog")).toBeInTheDocument()
	})

	it("Parties sign: the peeking Documents bar opens the full-screen viewer, not an embedded sheet", async () => {
		env.mobile = true
		env.project = makeProject({
			plotCompletedAt: "2026-12-06T04:00:00Z",
			appointmentId: "appt-1",
			status: "pending_signatures",
		})
		const user = userEvent.setup()
		renderCard()

		expect(screen.queryByTestId("ien-preview")).not.toBeInTheDocument()
		const footer = screen.getByTestId("ien-mobile-footer")
		const peek = within(footer).getByTestId("ien-mobile-documents-peek")
		expect(peek).toHaveTextContent("Documents")
		expect(peek).toHaveTextContent("1 document · Affidavit-of-Loss.pdf")

		await user.click(peek)
		const viewer = await screen.findByTestId("mobile-fullscreen-document-viewer")
		expect(viewer).toHaveAttribute("data-file", "file-1")
		expect(viewer).toHaveAttribute("aria-label", "Preview of Affidavit-of-Loss.pdf")
		expect(screen.queryByTestId("ien-mobile-documents-sheet")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-preview")).not.toBeInTheDocument()
	})

	it("Parties sign: several documents list in a sheet and the tapped one opens the viewer", async () => {
		env.mobile = true
		env.project = makeProject({
			plotCompletedAt: "2026-12-06T04:00:00Z",
			appointmentId: "appt-1",
			status: "pending_signatures",
		})
		const user = userEvent.setup()
		renderCard({
			mobileFooterPlacement: "inline",
			mobileDocuments: [
				{ key: "qs-1", title: "Affidavit-of-Loss.pdf", documentFileId: "file-1" },
				{ key: "qs-2", title: "OT beacon.pdf", documentFileId: "file-2" },
			],
		})

		await user.click(screen.getByTestId("ien-mobile-documents-peek"))
		const list = await screen.findByTestId("ien-mobile-documents-sheet")
		expect(within(list).queryByTestId("ien-preview")).not.toBeInTheDocument()
		expect(
			within(list).getByRole("button", { name: /1\. Affidavit-of-Loss\.pdf/ })
		).toBeInTheDocument()
		await user.click(within(list).getByRole("button", { name: /2\. OT beacon\.pdf/ }))
		const viewer = await screen.findByTestId("mobile-fullscreen-document-viewer")
		expect(viewer).toHaveAttribute("data-file", "file-2")
		expect(viewer).toHaveAttribute("aria-label", "Preview of OT beacon.pdf")
	})

	it("Parties sign: location is one row with Ready and a Review button that opens the sheet", async () => {
		env.mobile = true
		env.anchorReady = true
		env.project = makeProject({
			plotCompletedAt: "2026-12-06T04:00:00Z",
			appointmentId: "appt-1",
			status: "pending_signatures",
		})
		const user = userEvent.setup()
		renderCard()

		const row = await screen.findByTestId("ien-mobile-location-row")
		expect(row).toHaveTextContent("Signing location and ENP attestation")
		expect(within(row).getByText("Ready")).toBeInTheDocument()
		expect(
			screen.queryByText(
				"Your notarial certification and signing location are ready for this session."
			)
		).not.toBeInTheDocument()
		await user.click(within(row).getByRole("button", { name: "Review" }))
		expect(screen.getByTestId("enp-location-dialog")).toBeInTheDocument()
	})

	it("hides the step footer while the session-level Finish session owns the screen", () => {
		env.mobile = true
		renderCard({ hideMobileFooter: true })

		expect(screen.queryByTestId("ien-mobile-footer")).not.toBeInTheDocument()
	})
})

describe("IenReviewDocumentCard desktop layout", () => {
	it("keeps the stepper, the step panel actions and no mobile footer", () => {
		env.mobile = false
		renderCard()

		expect(screen.queryByTestId("ien-mobile-step-progress")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-mobile-footer")).not.toBeInTheDocument()
		expect(screen.getByText("Document fields")).toBeInTheDocument()
		expect(screen.getByText("Step 2 of 4")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Place signature field" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: /Continue to parties sign/ })).toBeDisabled()
		expect(screen.getByTestId("ien-preview")).toHaveAttribute("data-mobile", "false")
	})

	it("Parties sign keeps the inline preview and the full location card", () => {
		env.mobile = false
		env.project = makeProject({
			plotCompletedAt: "2026-12-06T04:00:00Z",
			appointmentId: "appt-1",
			status: "pending_signatures",
		})
		renderCard()

		expect(screen.getByTestId("ien-preview")).toHaveAttribute("data-mobile", "false")
		expect(screen.queryByTestId("ien-mobile-documents-peek")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-mobile-location-row")).not.toBeInTheDocument()
		expect(
			screen.getByRole("button", { name: "Confirm location and attestation" })
		).toBeInTheDocument()
	})
})

/** ENP seal + notarized (approved IEN session mobile redesign). */
const LINKS_SENT_PRINCIPAL_SIGNED = {
	plotCompletedAt: "2026-12-06T04:00:00Z",
	appointmentId: "appt-1",
	status: "pending_signatures",
	principalSigningInviteSentAt: "2026-12-06T04:10:00Z",
	signatories: [
		{
			id: "sig-p",
			role: "principal",
			email: "client@example.com",
			name: "clients Testing",
			order: 0,
			signedAt: "2026-12-06T04:20:00Z",
		},
		{
			id: "sig-n",
			role: "notary",
			email: "enp@example.com",
			name: "Notary Testing",
			order: 1,
			signedAt: null,
		},
	],
}

describe("IenReviewDocumentCard mobile ENP seal", () => {
	it("flat Principal / eDST rows, a Documents peek sheet and a sticky Sign document", async () => {
		env.mobile = true
		env.appointment = {}
		env.project = makeProject(LINKS_SENT_PRINCIPAL_SIGNED)
		renderCard({ edstReviewRequestId: "rr-1" })

		const progress = screen.getByTestId("ien-mobile-step-progress")
		expect(progress).toHaveTextContent("ENP seal")
		const rows = screen.getByTestId("ien-enp-seal-rows")
		expect(within(rows).getByText("Principal")).toBeInTheDocument()
		// Only the desktop step header (hidden below md) keeps the subtitle.
		expect(
			screen
				.queryAllByText("Review the document and sign it as the ENP.")
				.filter(el => !el.closest(".hidden"))
		).toHaveLength(0)
		expect(
			screen.queryByText("This action will be recorded in your session.")
		).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-preview")).not.toBeInTheDocument()

		const sheet = screen.getByTestId("ien-seal-documents-sheet")
		expect(sheet).toHaveTextContent("Documents")
		expect(sheet).toHaveTextContent("1 document · Affidavit-of-Loss.pdf")
		const body = within(sheet).getByTestId("ien-peek-sheet-body")
		expect(body).not.toBeVisible()
		expect(body).toBeEmptyDOMElement()
		expect(within(sheet).getByRole("button", { name: "Sign document" })).toBeInTheDocument()
	})

	it("the FAB shows while the sheet peeks and hides when it is open; Preview opens the viewer", async () => {
		env.mobile = true
		env.appointment = {}
		env.project = makeProject(LINKS_SENT_PRINCIPAL_SIGNED)
		const user = userEvent.setup()
		renderCard()

		expect(screen.getByTestId("ien-session-qchat-fab")).toBeInTheDocument()
		await user.click(screen.getByTestId("ien-peek-sheet-header"))
		expect(screen.queryByTestId("ien-session-qchat-fab")).not.toBeInTheDocument()
		const body = screen.getByTestId("ien-peek-sheet-body")
		expect(within(body).getByText("Principal: clients Testing")).toBeInTheDocument()
		expect(within(body).getByText("Document 1")).toBeInTheDocument()

		await user.click(within(body).getByRole("button", { name: "Preview" }))
		expect(await screen.findByTestId("mobile-fullscreen-document-viewer")).toHaveAttribute(
			"data-file",
			"file-1"
		)
	})

	it("desktop keeps the seal step panel and no peek sheets", () => {
		env.mobile = false
		env.appointment = {}
		env.project = makeProject(LINKS_SENT_PRINCIPAL_SIGNED)
		renderCard()

		expect(screen.queryByTestId("ien-enp-seal-rows")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-seal-documents-sheet")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-session-qchat-fab")).not.toBeInTheDocument()
	})
})

describe("IenReviewDocumentCard mobile notarized", () => {
	const SEALED = {
		...LINKS_SENT_PRINCIPAL_SIGNED,
		status: "completed",
		signingComplete: true,
		signatories: LINKS_SENT_PRINCIPAL_SIGNED.signatories.map(s => ({
			...s,
			signedAt: "2026-12-06T04:30:00Z",
		})),
	}

	it("puts the notarized document in a sheet with the password row and Download + View", async () => {
		env.mobile = true
		env.project = makeProject(SEALED)
		const user = userEvent.setup()
		renderCard()

		const sheet = screen.getByTestId("ien-notarized-document-sheet")
		const footer = within(sheet).getByTestId("ien-peek-sheet-footer")
		expect(within(footer).getByRole("button", { name: "Download" })).toBeInTheDocument()
		expect(within(footer).getByRole("button", { name: "View" })).toBeInTheDocument()
		await user.click(within(sheet).getByTestId("ien-peek-sheet-header"))
		expect(within(sheet).getByTestId("document-password-row")).toHaveTextContent("QX7-4492")
		expect(within(sheet).getByText("Notarized")).toBeInTheDocument()
	})

	it("uses the supplied Finish session footer and moves Download + View into the sheet", async () => {
		env.mobile = true
		env.project = makeProject(SEALED)
		const user = userEvent.setup()
		renderCard({
			hideMobileFooter: true,
			mobileSheetFooter: <button type="button">Finish session</button>,
		})

		const sheet = screen.getByTestId("ien-notarized-document-sheet")
		const footer = within(sheet).getByTestId("ien-peek-sheet-footer")
		expect(within(footer).getByRole("button", { name: "Finish session" })).toBeInTheDocument()
		expect(within(footer).queryByRole("button", { name: "View" })).not.toBeInTheDocument()
		await user.click(within(sheet).getByTestId("ien-peek-sheet-header"))
		expect(within(sheet).getByRole("button", { name: "View" })).toBeInTheDocument()
	})

	it("completed: only the notarized sheet remains (no step UI)", () => {
		env.mobile = true
		env.project = makeProject(SEALED)
		renderCard({ mobileCompleted: true })

		expect(screen.getByTestId("ien-review-document-card-completed")).toBeInTheDocument()
		expect(screen.getByTestId("ien-notarized-document-sheet")).toBeInTheDocument()
		expect(screen.queryByTestId("ien-mobile-step-progress")).not.toBeInTheDocument()
	})

	it("desktop keeps its notarized layout without the sheet", () => {
		env.mobile = false
		env.project = makeProject(SEALED)
		renderCard({ mobileCompleted: true })

		expect(screen.queryByTestId("ien-notarized-document-sheet")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-review-document-card-completed")).not.toBeInTheDocument()
	})
})

/** Step 1 Witnesses, pre-signed review document (IEN Witnesses mobile redesign). */
const PRESIGNED_PARTIES = [
	{
		partyIndex: 0,
		name: "John Doe",
		firstName: "John",
		lastName: "Doe",
		email: "johndoe@yopmail.com",
		signingStatus: "pre_signed" as const,
		signedAt: "2026-12-01T00:00:00Z",
		signedLocation: "Manila",
	},
] as never
const WITNESS_SLOTS = [
	{ role: "principal" as const, scheduledAt: "2026-12-10T02:00:00Z" },
	{ role: "enp" as const, scheduledAt: "2026-12-10T02:00:00Z" },
]
const PRESIGNED_NO_SIGNERS = {
	signingMode: "pre_signed",
	signersConfirmedAt: null,
	signatories: [],
}
const PRESIGNED_SIGNERS_SAVED = {
	signingMode: "pre_signed",
	signersConfirmedAt: "2026-12-10T01:00:00Z",
	signatories: [
		{
			id: "sig-v",
			role: "principal",
			email: "johndoe@yopmail.com",
			name: "John Doe",
			order: 0,
			signedAt: "2026-12-01T00:00:00Z",
		},
		{
			id: "sig-n",
			role: "notary",
			email: "enp@example.com",
			name: "Notary Testing",
			order: 1,
			signedAt: null,
		},
	],
}

describe("IenReviewDocumentCard mobile Witnesses", () => {
	it("decluttered card: roster with the Viewer row, no guide copy, no inline doc or preview", () => {
		env.mobile = true
		env.project = makeProject(PRESIGNED_NO_SIGNERS)
		renderCard({ reviewParties: PRESIGNED_PARTIES, sessionSignerSlots: WITNESS_SLOTS })

		const progress = screen.getByTestId("ien-mobile-step-progress")
		expect(progress).toHaveTextContent("Step 1 of 4 · Witnesses")
		// The desktop step-panel header (and its copy) is already `hidden` on phones.
		expect(
			within(progress.parentElement!).queryByText(
				"Confirm the parties and schedules before continuing."
			)
		).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-preview")).not.toBeInTheDocument()
		// The inline document card is hidden on phones (the Documents sheet owns it).
		expect(screen.getByTitle("Affidavit-of-Loss.pdf").closest(".hidden")).not.toBeNull()
		expect(screen.queryByText(/uploaded part(y|ies) —/)).not.toBeInTheDocument()
		expect(screen.queryByText(/Add or confirm signers/)).not.toBeInTheDocument()
		expect(screen.queryByText(/Schedules were set on Send Quote/)).not.toBeInTheDocument()

		const roster = screen.getByTestId("ien-review-signer-roster")
		expect(within(roster).getAllByRole("listitem")).toHaveLength(1)
		expect(roster).toHaveTextContent("John Doe")
		expect(roster).toHaveTextContent("Uploaded party · already signed")
		expect(within(roster).getByText("Viewer")).toBeInTheDocument()

		const update = screen.getByRole("button", { name: "Update schedules" })
		expect(update.className).toContain("w-full")
		expect(update.className).toContain("sm:w-full")
		expect(update.className).not.toContain("sm:w-auto")
	})

	it("sticky footer: Add signers opens the signer sheet; the inline button is gone", async () => {
		env.mobile = true
		env.project = makeProject(PRESIGNED_NO_SIGNERS)
		const user = userEvent.setup()
		renderCard({ reviewParties: PRESIGNED_PARTIES })

		const buttons = screen.getAllByRole("button", { name: /add signers/i })
		expect(buttons).toHaveLength(1)
		const footer = screen.getByTestId("ien-mobile-footer")
		expect(within(footer).getByRole("button", { name: "Add signers" })).toBeEnabled()
		expect(within(footer).queryByRole("button", { name: /Continue to plot fields/ })).toBeNull()

		await user.click(within(footer).getByRole("button", { name: "Add signers" }))
		expect(screen.getByTestId("signer-management-stub")).toBeInTheDocument()
	})

	it("Documents peek sheet: the row has Preview + Download; Preview opens this file only", async () => {
		env.mobile = true
		env.project = makeProject(PRESIGNED_NO_SIGNERS)
		const user = userEvent.setup()
		renderCard({ reviewParties: PRESIGNED_PARTIES })

		const sheet = screen.getByTestId("ien-seal-documents-sheet")
		expect(sheet).toHaveTextContent("1 document · Affidavit-of-Loss.pdf")
		expect(within(sheet).getByTestId("ien-mobile-footer")).toBeInTheDocument()
		await user.click(within(sheet).getByTestId("ien-peek-sheet-header"))
		const body = within(sheet).getByTestId("ien-peek-sheet-body")
		expect(body).toHaveTextContent("Principal:")
		expect(within(body).getByText("Document 1")).toBeInTheDocument()
		expect(within(body).getByRole("button", { name: /Download/ })).toBeInTheDocument()
		await user.click(within(body).getByRole("button", { name: /Preview/ }))
		const viewer = await screen.findByTestId("mobile-fullscreen-document-viewer")
		expect(viewer).toHaveAttribute("data-file", "file-1")
	})

	it("after signers are saved: ENP row joins the roster and the footer is Continue to plot fields", async () => {
		env.mobile = true
		env.project = makeProject(PRESIGNED_SIGNERS_SAVED)
		const user = userEvent.setup()
		renderCard({ reviewParties: PRESIGNED_PARTIES })

		// Saved signers move the current step on to Plot fields; go back to Witnesses.
		const progress = screen.getByTestId("ien-mobile-step-progress")
		expect(progress).toHaveTextContent("Step 2 of 4 · Plot fields")
		await user.click(progress)
		const list = await screen.findByRole("list", { name: "Session steps" })
		await user.click(within(list).getByRole("button", { name: /Witnesses/ }))
		expect(screen.getByTestId("ien-mobile-step-progress")).toHaveTextContent(
			"Step 1 of 4 · Witnesses"
		)
		const roster = screen.getByTestId("ien-review-signer-roster")
		expect(
			within(roster)
				.getAllByRole("listitem")
				.map(item => item.textContent)
		).toEqual([
			expect.stringContaining("ENP · signs last"),
			expect.stringContaining("Uploaded party · already signed"),
		])
		const footer = screen.getByTestId("ien-mobile-footer")
		expect(
			within(footer).getByRole("button", { name: /Continue to plot fields/ })
		).toBeInTheDocument()
		expect(within(footer).queryByRole("button", { name: "Add signers" })).toBeNull()
	})

	it("desktop keeps the step description, inline doc card, preview, blurbs and Add Signers", () => {
		env.mobile = false
		env.project = makeProject(PRESIGNED_NO_SIGNERS)
		renderCard({ reviewParties: PRESIGNED_PARTIES, sessionSignerSlots: WITNESS_SLOTS })

		expect(screen.queryByTestId("ien-mobile-footer")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-seal-documents-sheet")).not.toBeInTheDocument()
		expect(screen.queryByTestId("ien-review-signer-roster")).not.toBeInTheDocument()
		expect(
			screen.getByText("Confirm the parties and schedules before continuing.")
		).toBeInTheDocument()
		expect(screen.getByTestId("ien-preview")).toHaveAttribute("data-mobile", "false")
		expect(screen.getByText("Document 1")).toBeInTheDocument()
		expect(screen.getByTitle("Affidavit-of-Loss.pdf").closest(".hidden")).toBeNull()
		expect(
			screen.getAllByText(/1 uploaded party — 1 already signed \(Viewer\)/).length
		).toBeGreaterThan(0)
		expect(
			screen.getByText("Add or confirm signers first, then plot signature fields.")
		).toBeInTheDocument()
		expect(screen.getByText(/Schedules were set on Send Quote/)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Add Signers" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Update schedules" }).className).toContain(
			"sm:w-auto"
		)
	})
})
