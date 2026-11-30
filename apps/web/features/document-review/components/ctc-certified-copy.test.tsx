import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import type * as React from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const downloadMock = vi.fn()
const notifyMock = vi.fn()

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://api.example.test/" } }))
vi.mock("@/features/appointments/lib/open-notarized-pdf", () => ({
	downloadNotarizedPdfFromApiUrl: (...args: unknown[]) => downloadMock(...args),
	notifyNotarizedPdfOpenFailure: (...args: unknown[]) => notifyMock(...args),
}))
vi.mock("@/features/appointments/components/document-password-copy", () => ({
	DocumentPasswordCopy: ({ password }: { password: string | null }) =>
		password ? <span data-testid="pdf-password">{password}</span> : null,
}))

import {
	CTC_CERTIFIED_COPY_LABEL,
	CtcCertifiedCopyButton,
	ctcCertifiedCopyFilename,
	ctcCertifiedPdfUrl,
} from "./ctc-certified-copy"

function renderWithClient(ui: React.ReactElement) {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
	return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

const fetchMock = vi.fn()

describe("CTC certified copy download (RON-151)", () => {
	beforeEach(() => {
		downloadMock.mockReset()
		notifyMock.mockReset()
		fetchMock.mockReset()
		fetchMock.mockResolvedValue({ ok: true, json: async () => ({ password: null }) })
		vi.stubGlobal("fetch", fetchMock)
	})
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("builds the certified copy URL for the request", () => {
		expect(ctcCertifiedPdfUrl("rev-1")).toBe(
			"https://api.example.test/v1/document-review-requests/rev-1/ctc-certified-pdf"
		)
		expect(ctcCertifiedPdfUrl("rev-1", { download: true })).toBe(
			"https://api.example.test/v1/document-review-requests/rev-1/ctc-certified-pdf?download=1"
		)
	})

	it("names the file after the CTC reference", () => {
		expect(ctcCertifiedCopyFilename("CTC-2026/0001")).toBe("certified-true-copy-CTC-2026-0001.pdf")
		expect(ctcCertifiedCopyFilename(null)).toBe("certified-true-copy.pdf")
	})

	it("downloads the sealed PDF when clicked", async () => {
		downloadMock.mockResolvedValue(undefined)
		renderWithClient(<CtcCertifiedCopyButton reviewRequestId="rev-1" referenceNo="CTC-1" />)
		fireEvent.click(screen.getByRole("button", { name: CTC_CERTIFIED_COPY_LABEL }))
		await waitFor(() =>
			expect(downloadMock).toHaveBeenCalledWith(
				"https://api.example.test/v1/document-review-requests/rev-1/ctc-certified-pdf?download=1",
				"certified-true-copy-CTC-1.pdf"
			)
		)
		expect(notifyMock).not.toHaveBeenCalled()
	})

	it("reports a failed download", async () => {
		downloadMock.mockRejectedValue(new Error("nope"))
		renderWithClient(<CtcCertifiedCopyButton reviewRequestId="rev-1" />)
		fireEvent.click(screen.getByRole("button", { name: CTC_CERTIFIED_COPY_LABEL }))
		await waitFor(() => expect(notifyMock).toHaveBeenCalled())
	})

	it("shows the sealed PDF's password beside the download", async () => {
		fetchMock.mockResolvedValue({ ok: true, json: async () => ({ password: "s3cret" }) })
		renderWithClient(<CtcCertifiedCopyButton reviewRequestId="rev-1" />)
		expect(await screen.findByTestId("pdf-password")).toHaveTextContent("s3cret")
		expect(fetchMock).toHaveBeenCalledWith(
			"https://api.example.test/v1/document-review-requests/rev-1/ctc-certified-pdf/password",
			expect.objectContaining({ credentials: "include" })
		)
	})

	it("shows no password when the PDF has none", async () => {
		renderWithClient(<CtcCertifiedCopyButton reviewRequestId="rev-1" />)
		await waitFor(() => expect(fetchMock).toHaveBeenCalled())
		expect(screen.queryByTestId("pdf-password")).toBeNull()
	})
})
