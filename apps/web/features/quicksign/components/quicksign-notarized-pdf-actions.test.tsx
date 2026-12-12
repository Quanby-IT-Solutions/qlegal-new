import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { QuicksignNotarizedPdfActions } from "@/features/quicksign/components/quicksign-notarized-pdf-actions"

const signersQuery = vi.hoisted(() => vi.fn())
const enpKycQuery = vi.hoisted(() => vi.fn())
const clientKycQuery = vi.hoisted(() => vi.fn())
const profileQuery = vi.hoisted(() => vi.fn())
const previewProps = vi.hoisted(() => vi.fn())

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useListMeetingDocumentSignersQuery: signersQuery,
	useMeetingSigningUpdatedSync: vi.fn(),
	useMeetingEnpKycIdQuery: (...args: unknown[]) => enpKycQuery(...args),
	useMeetingClientKycIdQuery: (...args: unknown[]) => clientKycQuery(...args),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => profileQuery(),
}))

vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	downloadNotarizedPdfFromApiUrl: vi.fn(),
	fetchNotarizedPdfBlob: vi.fn().mockResolvedValue(new Blob(["%PDF"], { type: "application/pdf" })),
	notifyNotarizedPdfOpenFailure: vi.fn(),
	NOTARIZED_PDF_PROCESSING_MESSAGE:
		"Please wait, your document is still processing. We will notify you once your document is ready.",
}))

vi.mock("@/features/appointments/components/meeting/document-preview-with-kyc-dialog", () => ({
	DocumentPreviewWithKycDialog: (props: Record<string, unknown>) => {
		previewProps(props)
		return props.open ? <div data-testid="preview-dialog" /> : null
	},
	meetingKycImageContentUrl: (
		_apiBase: string,
		meetingId: string,
		subject: string,
		side: string
	) => `https://api.test/kyc/${meetingId}/${subject}/${side}`,
}))

vi.mock("@/features/appointments/lib/use-notarized-pdf-view-cooldown", () => ({
	useNotarizedPdfViewCooldown: () => ({
		pending: false,
		onCooldown: false,
		runView: async (action: () => Promise<void>) => action(),
	}),
}))

function renderActions(
	notarizedStoredInDb: boolean,
	role: string | null = "enp"
) {
	signersQuery.mockReturnValue({
		isPending: false,
		dataUpdatedAt: 1,
		data: {
			completed: true,
			notarizedStoredInDb,
			documentPassword: "test-password",
		},
	})
	profileQuery.mockReturnValue({
		data: role ? { role } : undefined,
	})
	enpKycQuery.mockReturnValue({
		data: {
			enpName: "Atty. Reyes",
			governmentIdType: "Philippine National ID",
			front: { contentType: "image/jpeg" },
			back: null,
		},
		isLoading: false,
		isError: false,
	})
	clientKycQuery.mockReturnValue({
		data: {
			clientName: "Jane Client",
			governmentIdType: "Driver's License",
			front: { contentType: "image/jpeg" },
			back: null,
		},
		isLoading: false,
		isError: false,
	})

	return render(
		<QuicksignNotarizedPdfActions
			appointmentId="apt-1"
			documentFileId="file-1"
			documentTitle="AFFIDAVIT OF LOSS - JAELA.pdf"
			registrySynced
			canAccessNotarized
		/>
	)
}

describe("QuicksignNotarizedPdfActions", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("shows View and Download after the sealed PDF is stored", () => {
		renderActions(true)

		expect(screen.getByRole("button", { name: "View" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Download" })).toBeEnabled()
		expect(screen.getByText(/Your notarized document is ready/)).toBeInTheDocument()
	})

	it("shows View and Download while the sealed PDF is still processing", () => {
		renderActions(false)

		expect(screen.getByRole("button", { name: "View" })).toBeEnabled()
		expect(screen.getByRole("button", { name: "Download" })).toBeEnabled()
		expect(
			screen.getByText(
				"Please wait, your document is still processing. We will notify you once your document is ready."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(/You can also try View again shortly while it finishes processing/)
		).toBeInTheDocument()
	})

	it("opens View with client KYC for an ENP", async () => {
		const user = userEvent.setup()
		renderActions(true, "enp")

		await user.click(screen.getByRole("button", { name: "View" }))

		await waitFor(() => {
			expect(screen.getByTestId("preview-dialog")).toBeInTheDocument()
		})

		const last = previewProps.mock.calls.at(-1)?.[0] as {
			kyc: { name: string; front: { url: string } | null }
			documentPassword: string
			description: string
		}
		expect(last.documentPassword).toBe("test-password")
		expect(last.description).toMatch(/client’s government ID/)
		expect(last.kyc?.name).toBe("Jane Client")
		expect(last.kyc?.front?.url).toBe("https://api.test/kyc/apt-1/client/front")
		expect(clientKycQuery).toHaveBeenCalledWith("apt-1", "file-1", { enabled: true })
		expect(enpKycQuery).toHaveBeenCalledWith("apt-1", { enabled: false })
	})

	it("opens View with notary KYC for a client", async () => {
		const user = userEvent.setup()
		renderActions(true, "client")

		await user.click(screen.getByRole("button", { name: "View" }))

		await waitFor(() => {
			expect(screen.getByTestId("preview-dialog")).toBeInTheDocument()
		})

		const last = previewProps.mock.calls.at(-1)?.[0] as {
			kyc: { name: string; front: { url: string } | null }
			description: string
		}
		expect(last.description).toMatch(/notary’s government ID/)
		expect(last.kyc?.name).toBe("Atty. Reyes")
		expect(last.kyc?.front?.url).toBe("https://api.test/kyc/apt-1/enp/front")
		expect(enpKycQuery).toHaveBeenCalledWith("apt-1", { enabled: true })
		expect(clientKycQuery).toHaveBeenCalledWith("apt-1", "file-1", { enabled: false })
	})

	it("does not guess a KYC panel before the viewer role is known", async () => {
		const user = userEvent.setup()
		renderActions(true, null)

		await user.click(screen.getByRole("button", { name: "View" }))

		await waitFor(() => {
			expect(screen.getByTestId("preview-dialog")).toBeInTheDocument()
		})

		const last = previewProps.mock.calls.at(-1)?.[0] as { kyc: unknown }
		expect(last.kyc).toBeNull()
		expect(enpKycQuery).toHaveBeenCalledWith("apt-1", { enabled: false })
		expect(clientKycQuery).toHaveBeenCalledWith("apt-1", "file-1", { enabled: false })
	})
})
