"use client"

import { useEffect, useRef } from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import { toast } from "sonner"

import { buttonVariants } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"
import { useSessionLivenessResult } from "@/features/appointments/hooks/use-session-liveness-result"
import {
	readGuestInviteTokenFromSearchParams,
	readGuestInviteTokenFromUrl,
} from "@/features/appointments/lib/guest-session-url"
import { isProfileChatReturn, peekPostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

function returnPathIsLobby(redirectUrl: string | null): boolean {
	if (!redirectUrl) return false
	try {
		const parsed = new URL(redirectUrl, "http://localhost")
		return parsed.pathname.includes("/lobby")
	} catch {
		return redirectUrl.includes("/lobby")
	}
}

function resumePathAfterLiveness(redirectUrl: string | null, appointmentId: string | null): string {
	const pending = peekPostLoginRedirect()
	if (
		pending &&
		isProfileChatReturn(pending) &&
		!returnPathIsLobby(redirectUrl) &&
		!appointmentId
	) {
		return pending
	}
	return safeLobbyRedirect(redirectUrl, appointmentId)
}

function safeLobbyRedirect(redirectUrl: string | null, appointmentId: string | null): string {
	if (redirectUrl) {
		try {
			const parsed = new URL(redirectUrl, globalThis.location.origin)
			if (parsed.origin === globalThis.location.origin) {
				return `${parsed.pathname}${parsed.search}${parsed.hash}`
			}
		} catch {
			// fall through
		}
		if (redirectUrl.startsWith("/")) return redirectUrl
	}
	if (appointmentId) return `/appointments/${appointmentId}/lobby`
	return "/profile?focus=liveness"
}

export default function AppointmentLivenessCallbackPage() {
	const searchParams = useSearchParams()
	const router = useRouter()
	const transactionId =
		searchParams.get("transactionId")?.trim() || searchParams.get("transaction_id")?.trim() || null
	const redirectUrl = searchParams.get("redirect")
	const appointmentId = searchParams.get("appointmentId")
	const daily =
		searchParams.get("daily") === "1" || searchParams.get("daily") === "true" || !appointmentId
	const hypervergeStatus = searchParams.get("status")?.trim().toLowerCase() ?? null
	const guestInviteToken =
		readGuestInviteTokenFromSearchParams(searchParams) ?? readGuestInviteTokenFromUrl(redirectUrl)
	const toastShownRef = useRef(false)
	const hypervergeFailed = hypervergeStatus === "error" || hypervergeStatus === "failed"
	const dailyReturnsToLobby = daily && returnPathIsLobby(redirectUrl)
	const canComplete =
		Boolean(transactionId) && (daily || Boolean(appointmentId)) && !hypervergeFailed

	const { data, isLoading, error, timedOut } = useSessionLivenessResult({
		appointmentId,
		transactionId,
		guestInviteToken,
		daily: daily && !guestInviteToken,
		enabled: canComplete,
	})

	useEffect(() => {
		if (!hypervergeFailed || toastShownRef.current) return
		toastShownRef.current = true
		toast.error(
			dailyReturnsToLobby
				? "Liveness verification did not complete. Return to the session lobby and try again."
				: daily
					? "Liveness verification did not complete. Return and try today's check again."
					: "Liveness verification did not complete. Return to the lobby and try again. If you are a hearing host without Profile identity verification, re-run the check so we can confirm your session."
		)
		router.replace(resumePathAfterLiveness(redirectUrl, appointmentId) as Route)
	}, [hypervergeFailed, redirectUrl, appointmentId, router, daily, dailyReturnsToLobby])

	useEffect(() => {
		if (!data || toastShownRef.current) return
		if (data.status === "PENDING" || !data.decision) return
		toastShownRef.current = true

		const nextPath = resumePathAfterLiveness(redirectUrl, appointmentId)
		if (data.decision.isApproved) {
			toast.success(
				daily ? "Today's liveness verification complete" : "Liveness verification complete"
			)
			globalThis.location.href = nextPath
		} else {
			toast.error(data.decision.message || "Liveness verification failed")
			globalThis.location.href = nextPath
		}
	}, [data, redirectUrl, appointmentId, router, daily])

	if (hypervergeFailed) {
		return (
			<div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
				<Spinner className="text-primary size-10" />
				<p className="text-muted-foreground text-sm">
					{daily && !dailyReturnsToLobby ? "Returning…" : "Returning to lobby…"}
				</p>
			</div>
		)
	}

	if (!transactionId) {
		return (
			<div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
				<p className="text-destructive text-sm">
					Invalid callback: missing transaction ID from HyperVerge.
				</p>
				<Link
					href={"/appointments" as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					Back to appointments
				</Link>
			</div>
		)
	}

	if (timedOut) {
		return (
			<div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
				<p className="text-destructive text-sm">
					Liveness result is not ready yet from HyperVerge. Try again in a moment, or return and
					re-run the check.
				</p>
				<Link
					href={safeLobbyRedirect(redirectUrl, appointmentId) as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					{daily && !dailyReturnsToLobby ? "Back" : "Back to lobby"}
				</Link>
			</div>
		)
	}

	if (isLoading || data?.status === "PENDING" || (data && !data.decision)) {
		return (
			<div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
				<Spinner className="text-primary size-10" />
				<p className="text-muted-foreground text-sm">Verifying liveness…</p>
			</div>
		)
	}

	if (error) {
		return (
			<div className="mx-auto flex max-w-md flex-col items-center gap-4 py-16 text-center">
				<p className="text-destructive text-sm">
					{error instanceof Error ? error.message : "Failed to load verification results"}
				</p>
				<Link
					href={safeLobbyRedirect(redirectUrl, appointmentId) as Route}
					className={cn(buttonVariants({ variant: "outline" }))}
				>
					{daily && !dailyReturnsToLobby ? "Back" : "Back to lobby"}
				</Link>
			</div>
		)
	}

	return (
		<div className="flex min-h-[40vh] flex-col items-center justify-center gap-3">
			<Spinner className="text-primary size-10" />
			<p className="text-muted-foreground text-sm">Redirecting…</p>
		</div>
	)
}
