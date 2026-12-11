/// <reference types="@testing-library/jest-dom" />

import * as React from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { SendQuotePageContent } from "./send-quote-page-content"

const chatSheet = vi.fn()

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock("next/link", () => ({
	default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
		<a href={href} {...rest}>
			{children}
		</a>
	),
}))
vi.mock("../api/document-review.hooks", () => ({
	useDocumentReviewRequestQuery: () => ({
		isPending: false,
		isError: false,
		data: {
			id: "rq_1",
			status: "pending",
			clientId: "client_1",
			clientName: "Ana Cruz",
			title: "Deed of sale",
			appointmentPurpose: "notarization",
			ctc: null,
			files: [{ fileObjectId: "f1", displayName: "deed.pdf" }],
		},
	}),
}))
vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useAuthProfileMeQuery: () => ({ isPending: false, data: { id: "enp_1" } }),
}))
vi.mock("@/features/profile/lib/notarial-credentials-gate", () => ({
	needsNotarialCredentialsForQuote: () => false,
}))
vi.mock("@/features/profile/components/notarial-credentials-required-dialog", () => ({
	NotarialCredentialsRequiredDialog: () => null,
}))
vi.mock("@/features/appointments/components/meeting/document-preview-with-kyc-dialog", () => ({
	DocumentPreviewWithKycPanel: () => <div>preview</div>,
}))
vi.mock("./send-review-quote-dialog", () => ({
	SendReviewQuoteDialog: ({
		renderPageAside,
	}: {
		renderPageAside?: (fileObjectId: string | null) => React.ReactNode
	}) => <div data-testid="quote-form">{renderPageAside?.("f1")}</div>,
}))
vi.mock("@/features/messages/components/dm-peer-chat-sheet", () => ({
	DmPeerChatSheet: (props: { open: boolean; presentation?: string; peerUserId: string | null }) => {
		chatSheet(props)
		return props.open ? <div role="dialog" aria-label="QChat side sheet" /> : null
	},
}))

describe("SendQuotePageContent QChat", () => {
	beforeEach(() => chatSheet.mockClear())

	it("opens QChat with the client in the side sheet, not an inline panel", () => {
		render(<SendQuotePageContent reviewRequestId="rq_1" />)
		expect(screen.queryByRole("region", { name: "QChat with the client" })).not.toBeInTheDocument()
		expect(screen.queryByRole("dialog", { name: "QChat side sheet" })).not.toBeInTheDocument()

		fireEvent.click(screen.getByRole("button", { name: "QChat with client" }))

		expect(screen.getByRole("dialog", { name: "QChat side sheet" })).toBeInTheDocument()
		const last = chatSheet.mock.calls.at(-1)![0] as { presentation?: string; peerUserId: string }
		expect(last.presentation ?? "sheet").toBe("sheet")
		expect(last.peerUserId).toBe("client_1")
	})
})
