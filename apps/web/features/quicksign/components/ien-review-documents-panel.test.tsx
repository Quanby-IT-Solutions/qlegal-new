import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { IenReviewDocumentsPanel } from "./ien-review-documents-panel"

vi.mock("@/features/document-review/api/document-review.hooks", () => ({
	useDocumentReviewRequestQuery: () => ({
		data: {
			files: [
				{ quicksignProjectId: "project-1", displayName: "First deed", sortOrder: 1 },
				{ quicksignProjectId: "project-2", displayName: "Second deed", sortOrder: 2 },
			],
		},
		isLoading: false,
		isError: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("../api/quicksign.hooks", () => ({
	useQuicksignProjectsQuery: () => ({
		data: [
			{ id: "project-1", appointmentId: null, documentFileId: null },
			{ id: "project-2", appointmentId: null, documentFileId: null },
		],
		isLoading: false,
		refetch: vi.fn(),
	}),
}))

vi.mock("@/features/appointments/api/meeting.hooks", () => ({
	useMeetingEnbSigningStatusQuery: () => ({ data: undefined, refetch: vi.fn() }),
}))

vi.mock("./ien-review-document-card", () => ({
	IenReviewDocumentCard: ({ documentTitle }: { documentTitle: string }) => (
		<article data-testid="ien-document-card">{documentTitle}</article>
	),
}))

describe("IenReviewDocumentsPanel", () => {
	it("renders review documents in one full-width list without an inner viewport scroll", () => {
		const { container } = render(
			<IenReviewDocumentsPanel
				reviewRequestId="review-1"
				principal={{ email: "principal@example.com", firstName: "Principal", lastName: "Signer" }}
				defaultNotarizationType="acknowledgment"
				meeting={{ date: "2026-11-20", time: "10:00", notes: "" }}
			/>
		)

		expect(screen.getAllByTestId("ien-document-card")).toHaveLength(2)
		expect(screen.getByText("First deed")).toBeInTheDocument()
		expect(screen.getByText("Second deed")).toBeInTheDocument()
		expect(container.querySelector("[class*='max-h']")).not.toBeInTheDocument()
		expect(container.querySelector("[class*='overflow-auto']")).not.toBeInTheDocument()
	})
})
