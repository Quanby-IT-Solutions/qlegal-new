import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SignedDocument } from "@repo/contracts"

import { SignedDocumentActions } from "./signed-document-actions"

const downloadNotarizedPdfFromApiUrl = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock("@/features/appointments/lib/open-notarized-pdf", async importOriginal => ({
	...(await importOriginal<Record<string, unknown>>()),
	downloadNotarizedPdfFromApiUrl,
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: vi.fn() }),
	usePathname: () => "/notarized",
	useSearchParams: () => new URLSearchParams(),
}))

type CtcReview = NonNullable<SignedDocument["ctcReview"]>

function ctcReview(stage: CtcReview["stage"]): CtcReview {
	return {
		reviewRequestId: "rev-ctc",
		referenceNo: "CTC-20261203-TEST",
		stage,
		requestedAt: "2026-12-03T00:00:00.000Z",
	} as CtcReview
}

function renderActions(opts: {
	ctcReview?: CtcReview | null
	viewerRelation?: "owner" | "invited_signer"
	canRequestCtc?: boolean
	ctcRequest?: SignedDocument["ctcRequest"]
	documentPassword?: string | null
}) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<SignedDocumentActions
				appointmentId="apt-1"
				documentFileId="file-1"
				documentTitle="Affidavit of Loss"
				documentPassword={opts.documentPassword ?? null}
				viewerRelation={opts.viewerRelation ?? "owner"}
				ctcRequest={opts.ctcRequest ?? null}
				ctcReview={opts.ctcReview ?? null}
				canRequestCtc={opts.canRequestCtc ?? false}
				voidRequest={null}
				canRequestVoid={false}
				onRequestCertifiedTrueCopy={vi.fn()}
				onRequestVoid={vi.fn()}
			/>
		</QueryClientProvider>
	)
}

/** Opens the actions menu and waits for it, so "absent" assertions are not vacuous. */
async function openMenu() {
	fireEvent.click(screen.getByRole("button", { name: "Actions for Affidavit of Loss" }))
	await screen.findByRole("menu")
}

describe("DocOnChain document password on Show documents", () => {
	it("shows the open password with a copy control when provided", () => {
		renderActions({ documentPassword: "abcDEF123456" })

		expect(screen.getByTestId("document-password-row")).toBeInTheDocument()
		expect(screen.getByText("abcDEF123456")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Copy document password" })).toBeInTheDocument()
	})

	it("hides the password row when null (QSign / no DocOnChain password)", () => {
		renderActions({ documentPassword: null })

		expect(screen.queryByTestId("document-password-row")).toBeNull()
		expect(screen.queryByRole("button", { name: "Copy document password" })).toBeNull()
	})

	it("hides the password while a CTC locks the record", () => {
		renderActions({
			documentPassword: "abcDEF123456",
			ctcReview: ctcReview("received"),
		})

		expect(screen.queryByTestId("document-password-row")).toBeNull()
		expect(screen.queryByText("abcDEF123456")).toBeNull()
	})
})

describe("RON-201: Notarized page while a Certified True Copy is open", () => {
	it.each(["received", "approved_awaiting_payment", "paid_ready"] as const)(
		"removes View and Download for the principal at %s",
		async stage => {
			renderActions({ ctcReview: ctcReview(stage) })
			await openMenu()

			expect(screen.queryByRole("menuitem", { name: "View" })).toBeNull()
			expect(screen.queryByRole("menuitem", { name: "Download" })).toBeNull()
			expect(
				screen.getByText(/View and download return once your notary certifies and releases/)
			).toBeInTheDocument()
		}
	)

	it("brings View and Download back once the copy is certified and released", async () => {
		renderActions({ ctcReview: ctcReview("certified_released") })
		await openMenu()

		expect(await screen.findByRole("menuitem", { name: "View" })).toBeInTheDocument()
		expect(screen.getByRole("menuitem", { name: "Download" })).toBeInTheDocument()
		expect(screen.getByRole("menuitem", { name: "Download certified copy" })).toBeInTheDocument()
	})

	it("keeps View and Download on a record with no CTC (non-CTC unchanged)", async () => {
		renderActions({})
		await openMenu()

		expect(await screen.findByRole("menuitem", { name: "View" })).toBeInTheDocument()
		expect(screen.getByRole("menuitem", { name: "Download" })).toBeInTheDocument()
	})
})

describe("RON-237: request a CTC of the same record again", () => {
	it.each(["certified_released", "denied", "cancelled"] as const)(
		"offers Request Certified True Copy again after the last request is %s",
		async stage => {
			renderActions({ ctcReview: ctcReview(stage), canRequestCtc: true })
			await openMenu()

			expect(
				await screen.findByRole("menuitem", { name: "Request Certified True Copy" })
			).toBeInTheDocument()
		}
	)

	it.each(["received", "under_review", "approved_awaiting_payment", "paid_ready"] as const)(
		"refuses a new request while %s, naming the open one",
		async stage => {
			renderActions({ ctcReview: ctcReview(stage), canRequestCtc: true })
			await openMenu()

			expect(screen.queryByRole("menuitem", { name: "Request Certified True Copy" })).toBeNull()
			expect(
				screen.getByText(
					/request another Certified True Copy of this record once request CTC-20261203-TEST is released, denied or cancelled/
				)
			).toBeInTheDocument()
		}
	)

	it("is not blocked by a granted legacy CTC request", async () => {
		renderActions({
			canRequestCtc: true,
			ctcRequest: {
				id: "enb-1",
				outcome: "granted",
				refusalReason: null,
				requestedAt: "2026-01-01T00:00:00.000Z",
				decidedAt: "2026-01-02T00:00:00.000Z",
				requesterPaymentMethod: null,
				quotedFeePhp: null,
				quoteSentAt: null,
				paymentRequired: false,
				paymentPaid: false,
				paymentStatus: null,
			} as unknown as SignedDocument["ctcRequest"],
		})
		await openMenu()

		expect(
			await screen.findByRole("menuitem", { name: "Request Certified True Copy" })
		).toBeInTheDocument()
	})

	it("downloads the latest release while a newer request is open", async () => {
		renderActions({
			ctcReview: {
				...ctcReview("under_review"),
				referenceNo: "CTC-OPEN",
				latestRelease: { reviewRequestId: "rev-released-2", referenceNo: "CTC-REL-2" },
			},
			canRequestCtc: true,
		})
		await openMenu()

		expect(screen.queryByRole("menuitem", { name: "View" })).toBeNull()
		fireEvent.click(screen.getByRole("menuitem", { name: "Download certified copy" }))
		expect(downloadNotarizedPdfFromApiUrl).toHaveBeenCalledWith(
			expect.stringContaining("rev-released-2"),
			expect.stringContaining("CTC-REL-2")
		)
	})

	it("downloads the latest of several releases when that is the request shown", async () => {
		renderActions({
			ctcReview: {
				...ctcReview("certified_released"),
				reviewRequestId: "rev-released-3",
				referenceNo: "CTC-REL-3",
				latestRelease: { reviewRequestId: "rev-released-3", referenceNo: "CTC-REL-3" },
			},
			canRequestCtc: true,
		})
		await openMenu()

		fireEvent.click(screen.getByRole("menuitem", { name: "Download certified copy" }))
		expect(downloadNotarizedPdfFromApiUrl).toHaveBeenLastCalledWith(
			expect.stringContaining("rev-released-3"),
			expect.stringContaining("CTC-REL-3")
		)
	})
})
