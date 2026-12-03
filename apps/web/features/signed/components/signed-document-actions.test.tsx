import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SignedDocument } from "@repo/contracts"

import { SignedDocumentActions } from "./signed-document-actions"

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
}) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(
		<QueryClientProvider client={client}>
			<SignedDocumentActions
				appointmentId="apt-1"
				documentFileId="file-1"
				documentTitle="Affidavit of Loss"
				documentPassword="pdf-secret"
				viewerRelation={opts.viewerRelation ?? "owner"}
				ctcRequest={null}
				ctcReview={opts.ctcReview ?? null}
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

describe("RON-201: Notarized page while a Certified True Copy is open", () => {
	it.each(["received", "approved_awaiting_payment", "paid_ready"] as const)(
		"removes View, Download and the PDF password for the principal at %s",
		async stage => {
			renderActions({ ctcReview: ctcReview(stage) })
			await openMenu()

			expect(screen.queryByRole("menuitem", { name: "View" })).toBeNull()
			expect(screen.queryByRole("menuitem", { name: "Download" })).toBeNull()
			expect(screen.queryByText("pdf-secret")).toBeNull()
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
