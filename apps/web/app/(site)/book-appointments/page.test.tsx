import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { useSessionBootstrapQuery } from "@/features/dashboard/api/dashboard.hooks"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import BookAppointmentsPage from "./page"

vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

vi.mock("@/features/dashboard/api/dashboard.hooks", () => ({
	useSessionBootstrapQuery: vi.fn(),
}))

vi.mock("@/features/notary-directory/components/book-notarization-content", () => ({
	BookNotarizationContent: () => <div>Book notarization content</div>,
}))

vi.mock("@/features/notary-directory/components/book-notarization-skeleton", () => ({
	BookNotarizationSkeleton: () => <div>Loading notarization</div>,
}))

type QueryState = {
	data?: unknown
	isError?: boolean
	isFetching?: boolean
}

describe("BookAppointmentsPage", () => {
	const loadSessionBootstrapMock = vi.mocked(loadSessionBootstrap)
	const useSessionBootstrapQueryMock = vi.mocked(useSessionBootstrapQuery)

	function mockQuery(state: QueryState) {
		useSessionBootstrapQueryMock.mockReturnValue({
			data: undefined,
			isError: false,
			isFetching: false,
			refetch: vi.fn(),
			...state,
		} as unknown as ReturnType<typeof useSessionBootstrapQuery>)
	}

	beforeEach(() => {
		loadSessionBootstrapMock.mockReset()
		useSessionBootstrapQueryMock.mockReset()
	})

	it("passes a null server bootstrap to the client query and shows a loading state while it retries", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null)
		mockQuery({ isFetching: true })

		render(await BookAppointmentsPage())

		expect(useSessionBootstrapQueryMock).toHaveBeenCalledWith(null)
		expect(screen.getByText("Loading notarization")).toBeInTheDocument()
		expect(screen.queryByText("Notarization status unavailable")).not.toBeInTheDocument()
		expect(screen.queryByText("Notarization paused")).not.toBeInTheDocument()
	})

	it("shows booking content once the client fallback confirms notarization is enabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null)
		mockQuery({ data: { notarizeModuleEnabled: true } })

		render(await BookAppointmentsPage())

		expect(screen.getByText("Book notarization content")).toBeInTheDocument()
	})

	it("shows a retry state only after the client fallback also fails", async () => {
		loadSessionBootstrapMock.mockResolvedValue(null)
		mockQuery({ isError: true })

		render(await BookAppointmentsPage())

		expect(screen.getByText("Notarization status unavailable")).toBeInTheDocument()
		expect(screen.queryByText("Notarization paused")).not.toBeInTheDocument()
	})

	it("shows the booking content when notarization is enabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ notarizeModuleEnabled: true } as never)
		mockQuery({ data: { notarizeModuleEnabled: true } })

		render(await BookAppointmentsPage())

		expect(screen.getByText("Book notarization content")).toBeInTheDocument()
		expect(screen.queryByText("Notarization status unavailable")).not.toBeInTheDocument()
	})

	it("shows the paused message when notarization is confirmed disabled", async () => {
		loadSessionBootstrapMock.mockResolvedValue({ notarizeModuleEnabled: false } as never)
		mockQuery({ data: { notarizeModuleEnabled: false } })

		render(await BookAppointmentsPage())

		expect(
			screen.getByRole("heading", { name: "Online notarization is temporarily unavailable" })
		).toBeInTheDocument()
		expect(screen.getByText("We’ll be back soon")).toBeInTheDocument()
		expect(screen.queryByText("Notarization status unavailable")).not.toBeInTheDocument()
	})
})
