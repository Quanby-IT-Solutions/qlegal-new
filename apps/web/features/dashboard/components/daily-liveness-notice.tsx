"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import { Alert02FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import {
	AlertDialog,
	AlertDialogCancel,
	AlertDialogContent,
} from "@/core/components/ui/alert-dialog"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"
import {
	useDailyLivenessStatusQuery,
	useStartDailyLivenessMutation,
} from "@/features/appointments/api/daily-liveness.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isMeetingSessionPath } from "@/features/navigation/lib/navigation-layout-preference"
import { profilePath } from "@/features/profile/lib/profile-routes"

const DIALOG_DISMISS_PREFIX = "ql-daily-liveness-dialog-dismissed-until:"
const DIALOG_DISMISS_MS = 24 * 60 * 60 * 1000

function dialogDismissKey(userId: string) {
	return `${DIALOG_DISMISS_PREFIX}${userId}`
}

function readDialogDismissed(userId: string): boolean {
	if (typeof localStorage === "undefined") return false
	try {
		const raw = localStorage.getItem(dialogDismissKey(userId))
		if (!raw) return false
		const until = Number(raw)
		if (!Number.isFinite(until)) {
			localStorage.removeItem(dialogDismissKey(userId))
			return false
		}
		if (Date.now() >= until) {
			localStorage.removeItem(dialogDismissKey(userId))
			return false
		}
		return true
	} catch {
		return false
	}
}

function writeDialogDismissed(userId: string, dismissed: boolean) {
	if (typeof localStorage === "undefined") return
	try {
		const key = dialogDismissKey(userId)
		if (dismissed) {
			localStorage.setItem(key, String(Date.now() + DIALOG_DISMISS_MS))
		} else {
			localStorage.removeItem(key)
		}
	} catch {
		// localStorage may be blocked
	}
}

function isProfileLivenessFocusPath(pathname: string, focus: string | null): boolean {
	if (!pathname.endsWith("/profile")) return false
	return focus === "liveness"
}

export function DailyLivenessNotice() {
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [open, setOpen] = React.useState(false)
	const [confirmedComplete, setConfirmedComplete] = React.useState(false)
	const startMut = useStartDailyLivenessMutation()

	const required = profile?.dailyLivenessRequired === true
	const statusQ = useDailyLivenessStatusQuery({ enabled: required })
	const complete =
		profile?.dailyLivenessComplete === true ||
		statusQ.data?.isVerified === true ||
		confirmedComplete
	const needsDaily = required && !complete
	const statusPending =
		needsDaily && (statusQ.isPending || (statusQ.isFetching && statusQ.data === undefined))
	const starting = startMut.isPending
	const startDisabled = !needsDaily || statusPending || starting
	const profileId = profile?.id
	const roleOk = profile?.role === "enp" || profile?.role === "client"
	const onLivenessPage = isProfileLivenessFocusPath(pathname, searchParams.get("focus"))
	const onMeeting = isMeetingSessionPath(pathname)
	const livenessHref = profile
		? profilePath(profile.role, { focus: "liveness" })
		: "/profile?focus=liveness"

	const dismissDialog = React.useCallback(() => {
		setOpen(false)
		if (profileId) writeDialogDismissed(profileId, true)
	}, [profileId])

	const handleOpenChange = React.useCallback(
		(nextOpen: boolean) => {
			if (nextOpen) {
				setOpen(true)
				return
			}
			dismissDialog()
		},
		[dismissDialog]
	)

	React.useEffect(() => {
		if (!needsDaily || !profileId || onLivenessPage || onMeeting) {
			setOpen(false)
			return
		}
		if (!readDialogDismissed(profileId)) {
			setOpen(true)
		}
	}, [needsDaily, profileId, onLivenessPage, onMeeting])

	async function startDailyLiveness() {
		if (startDisabled) return
		try {
			const result = await startMut.mutateAsync({
				returnPath: profilePath(profile?.role, { focus: "liveness" }),
			})
			if (result.alreadyVerified) {
				setConfirmedComplete(true)
				toast.success("Today's liveness check is complete")
				dismissDialog()
				void statusQ.refetch()
				void profileQ.refetch()
				return
			}
			if (!result.redirectUrl) {
				throw new Error("No redirect URL returned from HyperVerge")
			}
			toast.success("Opening HyperVerge liveness…")
			globalThis.location.href = result.redirectUrl
		} catch (e) {
			toast.error(
				getOrpcMutationErrorMessage(
					e,
					"Could not start today's liveness check. Complete Profile identity verification first if prompted."
				)
			)
		}
	}

	if (!profile || !roleOk || !needsDaily) {
		return null
	}

	return (
		<AlertDialog open={open} onOpenChange={handleOpenChange}>
			<AlertDialogContent
				aria-labelledby="daily-liveness-title"
				aria-describedby="daily-liveness-desc"
				className="ring-primary/20 w-[calc(100vw-2rem)] !max-w-[34rem] gap-0 p-0 ring-2 sm:!max-w-[34rem]"
			>
				<div className="border-border/80 bg-muted/40 space-y-4 border-b px-5 py-5">
					<div className="flex gap-3">
						<span
							className="bg-primary/10 text-primary ring-primary/20 inline-flex size-10 shrink-0 items-center justify-center rounded-full ring-2"
							aria-hidden
						>
							<HugeiconsIcon icon={Alert02FreeIcons} className="size-5" strokeWidth={2} />
						</span>
						<div className="min-w-0 flex-1 space-y-1">
							<p className="text-primary text-[0.65rem] font-semibold tracking-wider uppercase">
								Daily liveness
							</p>
							<h2 id="daily-liveness-title" className="text-foreground text-base font-bold">
								Complete today&apos;s liveness check
							</h2>
							<p id="daily-liveness-desc" className="text-foreground/85 text-sm leading-relaxed">
								ENPs and principals complete a quick selfie check once per calendar day
								(Asia/Manila). Meetings stay blocked until today&apos;s check passes.
							</p>
						</div>
					</div>
				</div>

				<div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center">
					<Button
						className="h-9 w-full sm:w-auto"
						disabled={startDisabled}
						onClick={() => void startDailyLiveness()}
					>
						{starting ? "Starting…" : statusPending ? "Checking…" : "Start today's check"}
					</Button>
					<Link
						href={livenessHref}
						className={cn(
							buttonVariants({ variant: "outline", size: "default" }),
							"h-9 w-full sm:w-auto"
						)}
						onClick={dismissDialog}
					>
						Open profile
					</Link>
					<AlertDialogCancel
						className="h-9 w-full sm:w-auto"
						variant="outline"
						onClick={event => {
							event.preventDefault()
							dismissDialog()
						}}
					>
						Remind me later
					</AlertDialogCancel>
				</div>
				<p className="text-muted-foreground px-5 pb-4 text-[0.65rem] leading-snug">
					Remind me later hides this notice for 24 hours. Session join and IEN presence gates still
					require today&apos;s liveness pass.
				</p>
			</AlertDialogContent>
		</AlertDialog>
	)
}
