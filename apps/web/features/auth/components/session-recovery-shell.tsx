"use client"

import * as React from "react"
import { usePathname, useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"

import { Spinner } from "@/core/components/ui/spinner"
import { isUnauthorizedQueryError } from "@/core/lib/is-unauthorized-query-error"
import { destroyQlegalSocket } from "@/services/ws/ws-client"
import { sessionOptions } from "@/features/auth/api/session.hooks"
import { clearBetterAuthBrowserState } from "@/features/auth/lib/clear-better-auth-cookies"
import { savePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

const RECOVERY_MAX_FAILURES = 12

/**
 * Shown when the browser still has auth cookies but the API was briefly unreachable
 * (e.g. after `pnpm dev` restarts). Avoids treating that as a logout.
 *
 * If the session never comes back (or returns no user), clear stale cookies and
 * send the user to login instead of refetching forever.
 *
 * Children are rendered only after mount and a confirmed session so SSR/hydration
 * does not paint the full app shell underneath the recovery banner.
 */
export function SessionRecoveryShell({ children }: { children: React.ReactNode }) {
	const router = useRouter()
	const pathname = usePathname()
	const queryClient = useQueryClient()
	const redirectedRef = React.useRef(false)
	const [mounted, setMounted] = React.useState(false)

	React.useEffect(() => {
		setMounted(true)
	}, [])

	const sessionQ = useQuery({
		...sessionOptions,
		retry: (failureCount, error) => {
			if (isUnauthorizedQueryError(error)) return false
			return failureCount < RECOVERY_MAX_FAILURES
		},
		retryDelay: attempt => Math.min(400 * attempt, 3_000),
		refetchInterval: query => {
			if (query.state.data?.user) return false
			if (query.state.fetchFailureCount >= RECOVERY_MAX_FAILURES) return false
			if (query.state.status === "success" && !query.state.data?.user) return false
			return 2_000
		},
	})

	const loginBase = (() => {
		if (pathname.startsWith("/admin")) return "/admin/signin"
		if (pathname.startsWith("/warehouse")) return "/warehouse/signin"
		if (pathname.startsWith("/superadmin")) return "/superadmin/signin"
		if (pathname.startsWith("/sales")) return "/sales/signin"
		if (pathname.startsWith("/accounting")) return "/accounting/signin"
		return "/login"
	})()
	const sessionReady = Boolean(sessionQ.data?.user)
	const showChildren = mounted && sessionReady

	function loginHrefWithReturn(): string {
		const returnPath = `${window.location.pathname}${window.location.search}`
		if (!returnPath.startsWith("/") || returnPath.startsWith("//")) return loginBase
		savePostLoginRedirect(returnPath)
		return `${loginBase}?redirect=${encodeURIComponent(returnPath)}`
	}

	React.useEffect(() => {
		if (sessionQ.data?.user) {
			router.refresh()
			return
		}

		if (redirectedRef.current) return

		// Definitive auth miss: cookie is dead — clear and re-login.
		const settledLoggedOut =
			sessionQ.isSuccess && sessionQ.isFetched && !sessionQ.isFetching && !sessionQ.data?.user

		if (settledLoggedOut) {
			redirectedRef.current = true
			clearBetterAuthBrowserState()
			destroyQlegalSocket()
			queryClient.clear()
			window.location.replace(loginHrefWithReturn())
			return
		}

		// API still unreachable after retries: stop looping; keep cookies so a later
		// refresh can succeed when the server is back.
		const exhaustedNetworkRetries =
			sessionQ.isError && sessionQ.failureCount >= RECOVERY_MAX_FAILURES && !sessionQ.isFetching

		if (exhaustedNetworkRetries) {
			redirectedRef.current = true
			window.location.replace(loginHrefWithReturn())
		}
	}, [
		loginBase,
		queryClient,
		router,
		sessionQ.data?.user,
		sessionQ.failureCount,
		sessionQ.isError,
		sessionQ.isFetched,
		sessionQ.isFetching,
		sessionQ.isSuccess,
	])

	return (
		<div className="flex min-h-screen flex-col">
			<div className="bg-muted/40 border-b px-4 py-2">
				<div className="mx-auto flex max-w-7xl items-center gap-2 text-sm">
					<Spinner className="size-4" />
					<span className="text-muted-foreground">
						Reconnecting your session while the server restarts…
					</span>
				</div>
			</div>
			{showChildren ? (
				<main className="flex flex-1 flex-col">{children}</main>
			) : (
				<main className="flex flex-1 flex-col" aria-busy="true" aria-label="Reconnecting session" />
			)}
		</div>
	)
}
