import * as React from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { act, renderHook, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	dismissMobileBanner,
	getMobileBanners,
	POPUP_BLOCKED_BANNER_ID,
} from "@/core/lib/mobile-banner"

import { useMeetingPlotting } from "./use-meeting-plotting"

const mocks = vi.hoisted(() => ({
	openPendingTab: vi.fn(),
	generatePlotLink: vi.fn(),
	toastError: vi.fn(),
}))

vi.mock("sonner", () => ({
	toast: { error: mocks.toastError, success: vi.fn(), message: vi.fn() },
}))
vi.mock("@/services/orpc/client", () => ({
	orpc: {},
	orpcClient: { session: { generateMeetingDocumentPlotLink: mocks.generatePlotLink } },
}))
vi.mock("./meeting.hooks", () => ({
	useAppointmentAttachmentsQuery: () => ({ data: [] }),
}))
vi.mock("@/features/appointments/lib/open-doconchain-plot-window", () => ({
	closeDoconchainTab: vi.fn(),
	navigateDoconchainTab: vi.fn(),
	openDoconchainPendingTab: mocks.openPendingTab,
}))

function wrapper({ children }: { children: React.ReactNode }) {
	const client = new QueryClient()
	return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}

beforeEach(() => {
	mocks.openPendingTab.mockReset()
	mocks.generatePlotLink.mockReset()
	mocks.toastError.mockReset()
	mocks.generatePlotLink.mockRejectedValue(new Error("stop here"))
})

afterEach(() => {
	dismissMobileBanner(POPUP_BLOCKED_BANNER_ID)
	window.innerWidth = 1024
})

describe("useMeetingPlotting blocked pop-up", () => {
	it("keeps the toast on desktop and adds no banner", async () => {
		mocks.openPendingTab.mockReturnValue(null)
		const { result } = renderHook(() => useMeetingPlotting("m1"), { wrapper })

		await act(() => result.current.handlePlotClick("d1"))

		expect(mocks.toastError).toHaveBeenCalledWith(expect.stringContaining("Allow pop-ups"))
		expect(getMobileBanners()).toEqual([])
	})

	it("on a phone, Open retries plotting from the tap", async () => {
		window.innerWidth = 500
		mocks.openPendingTab.mockReturnValueOnce(null).mockReturnValueOnce({ closed: false } as Window)
		const { result } = renderHook(() => useMeetingPlotting("m1"), { wrapper })

		await act(() => result.current.handlePlotClick("d1"))
		const banner = getMobileBanners().find(item => item.id === POPUP_BLOCKED_BANNER_ID)
		expect(banner?.title).toBe("Pop-up blocked")
		expect(mocks.generatePlotLink).not.toHaveBeenCalled()

		let outcome: boolean | void = undefined
		act(() => {
			outcome = banner?.action?.onClick()
		})

		expect(outcome).not.toBe(false)
		await waitFor(() =>
			expect(mocks.generatePlotLink).toHaveBeenCalledWith({ meetingId: "m1", documentId: "d1" })
		)
	})

	it("on a phone, Open keeps the banner when the pop-up is blocked again", async () => {
		window.innerWidth = 500
		mocks.openPendingTab.mockReturnValue(null)
		const { result } = renderHook(() => useMeetingPlotting("m1"), { wrapper })

		await act(() => result.current.handlePlotClick("d1"))
		const banner = getMobileBanners().find(item => item.id === POPUP_BLOCKED_BANNER_ID)

		expect(banner?.action?.onClick()).toBe(false)
		expect(mocks.generatePlotLink).not.toHaveBeenCalled()
	})
})
