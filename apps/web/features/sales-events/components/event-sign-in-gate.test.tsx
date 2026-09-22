import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EventSignInGate } from "./event-sign-in-gate"

const hooks = vi.hoisted(() => ({
	usePublicSalesEventResolveQuery: vi.fn(),
	usePublicSalesEventSignInMutation: vi.fn(),
}))

const auth = vi.hoisted(() => ({
	useSession: vi.fn(),
}))

vi.mock("../api/sales-events.hooks", () => hooks)
vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: auth,
}))

function eventData(overrides: Record<string, unknown> = {}) {
	return {
		eventName: "QLegal Roadshow",
		description: "September sales booth",
		location: "Makati",
		startsAt: new Date("2026-09-22T10:00:00.000Z"),
		endsAt: new Date("2026-09-22T12:00:00.000Z"),
		status: "active",
		requiresAuth: true,
		...overrides,
	}
}

function mutation(overrides: Record<string, unknown> = {}) {
	return {
		isPending: false,
		mutateAsync: vi.fn(),
		...overrides,
	}
}

function arrange({
	resolve = { data: eventData(), isPending: false, isError: false, error: null },
	session = null,
	sessionPending = false,
	signIn = mutation(),
	token = "raw-token",
}: {
	resolve?: Record<string, unknown>
	session?: Record<string, unknown> | null
	sessionPending?: boolean
	signIn?: ReturnType<typeof mutation>
	token?: string
} = {}) {
	hooks.usePublicSalesEventResolveQuery.mockReturnValue(resolve)
	hooks.usePublicSalesEventSignInMutation.mockReturnValue(signIn)
	auth.useSession.mockReturnValue({
		data: session,
		isPending: sessionPending,
	})
	render(<EventSignInGate token={token} />)
	return { signIn }
}

describe("EventSignInGate", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("links unauthenticated scanners to the existing sign-in page with the event route preserved", () => {
		arrange({ token: "abc123" })

		const link = screen.getByRole("link", { name: "Sign in to record attendance" })

		expect(screen.getByRole("heading", { name: "QLegal Roadshow" })).toBeInTheDocument()
		expect(link).toHaveAttribute(
			"href",
			"https://stg-qlegal.quanbyit.com/login?intent=signin&redirect=%2Fevent%2Fabc123"
		)
		expect(hooks.usePublicSalesEventSignInMutation().mutateAsync).not.toHaveBeenCalled()
	})

	it("records attendance once after a session exists", async () => {
		const signIn = mutation({
			mutateAsync: vi.fn().mockResolvedValue({
				eventId: "event-1",
				eventName: "QLegal Roadshow",
				userId: "user-1",
				signedInAt: new Date("2026-09-22T10:15:00.000Z"),
				alreadySignedIn: false,
				scanCount: 1,
			}),
		})
		arrange({ session: { user: { id: "user-1" } }, signIn })

		await waitFor(() => {
			expect(signIn.mutateAsync).toHaveBeenCalledTimes(1)
			expect(signIn.mutateAsync).toHaveBeenCalledWith({ token: "raw-token" })
		})
		expect(await screen.findByText("Attendance recorded")).toBeInTheDocument()
	})

	it("shows duplicate scans as a successful existing attendance state", async () => {
		const signIn = mutation({
			mutateAsync: vi.fn().mockResolvedValue({
				eventId: "event-1",
				eventName: "QLegal Roadshow",
				userId: "user-1",
				signedInAt: new Date("2026-09-22T10:15:00.000Z"),
				alreadySignedIn: true,
				scanCount: 3,
			}),
		})
		arrange({ session: { user: { id: "user-1" } }, signIn })

		expect(await screen.findByText("Already signed in")).toBeInTheDocument()
		expect(screen.getByText("Your attendance was already counted for this event.")).toBeInTheDocument()
	})

	it("shows an invalid QR state without internal identifiers", () => {
		arrange({
			resolve: {
				data: null,
				isPending: false,
				isError: true,
				error: new Error("invalid token for event event-1"),
			},
		})

		expect(screen.getByText("This event QR is no longer available.")).toBeInTheDocument()
		expect(screen.queryByText("event-1")).not.toBeInTheDocument()
	})

	it("shows an expired QR state without recording attendance", () => {
		const signIn = mutation({ mutateAsync: vi.fn() })
		arrange({
			resolve: {
				data: null,
				isPending: false,
				isError: true,
				error: new Error("expired"),
			},
			session: { user: { id: "user-1" } },
			signIn,
		})

		expect(screen.getByText("This event QR has expired.")).toBeInTheDocument()
		expect(signIn.mutateAsync).not.toHaveBeenCalled()
	})
})
