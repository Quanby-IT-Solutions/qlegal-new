"use client"

import * as React from "react"
import { Cancel01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { persistPhNoticeHidden, PH_NOTICE_COOKIE } from "@/core/lib/ph-notice-preference"
import { cn } from "@/core/lib/utils"

const NOTICE_CHANGE = "qlegal:ph-notice-change"
const CREATE_NOTICE_SEEN = "qlegal_create_ph_notice_seen"
let createNoticeSeenThisSession = false

/** Show once on the first create-page visit; later visits keep the user's preference. */
export function showPhNoticeOnFirstCreateVisit() {
	if (createNoticeSeenThisSession) return
	createNoticeSeenThisSession = true
	let seen = document.cookie.split(";").some(cookie => cookie.trim() === CREATE_NOTICE_SEEN + "=1")
	try {
		seen = seen || localStorage.getItem(CREATE_NOTICE_SEEN) === "1"
		localStorage.setItem(CREATE_NOTICE_SEEN, "1")
	} catch {
		// Cookie and session fallback still prevent reopening when storage is blocked.
	}
	const secure = window.location.protocol === "https:" ? "; Secure" : ""
	document.cookie = CREATE_NOTICE_SEEN + "=1; Path=/; Max-Age=31536000; SameSite=Lax" + secure
	if (seen) return
	persistPhNoticeHidden(false)
	window.dispatchEvent(new CustomEvent(NOTICE_CHANGE, { detail: false }))
}

function usePhNotice(initiallyHidden: boolean) {
	const [hidden, setHidden] = React.useState(initiallyHidden)
	React.useEffect(() => {
		const sync = () => {
			try {
				const stored = localStorage.getItem(PH_NOTICE_COOKIE)
				if (stored === "hidden" || stored === "shown") setHidden(stored === "hidden")
			} catch {
				/* Keep server preference when storage is unavailable. */
			}
		}
		const change = (event: Event) => setHidden((event as CustomEvent<boolean>).detail)
		sync()
		window.addEventListener(NOTICE_CHANGE, change)
		window.addEventListener("storage", sync)
		return () => {
			window.removeEventListener(NOTICE_CHANGE, change)
			window.removeEventListener("storage", sync)
		}
	}, [])
	const update = (next: boolean) => {
		setHidden(next)
		persistPhNoticeHidden(next)
		window.dispatchEvent(new CustomEvent(NOTICE_CHANGE, { detail: next }))
	}
	return [hidden, update] as const
}

export function PhNoticeHeaderButton({ initiallyHidden = false }: { initiallyHidden?: boolean }) {
	const [hidden, update] = usePhNotice(initiallyHidden)
	return (
		<Button
			type="button"
			variant="ghost"
			size="icon"
			className="size-10 shrink-0"
			aria-label={
				hidden ? "Show Philippines availability notice" : "Hide Philippines availability notice"
			}
			title="Philippines availability notice"
			aria-expanded={!hidden}
			onClick={() => update(!hidden)}
		>
			<HugeiconsIcon icon={InformationCircleIcon} className="size-5" />
		</Button>
	)
}

export function EnotarizationPhNotice({
	initiallyHidden = false,
	className,
}: {
	initiallyHidden?: boolean
	className?: string
}) {
	const [hidden, setNoticeHidden] = usePhNotice(initiallyHidden)
	if (hidden) return null
	return (
		<div
			role="status"
			className={cn(
				"flex items-start gap-3 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-sm dark:border-sky-800 dark:bg-sky-950/40",
				className
			)}
		>
			<HugeiconsIcon
				icon={InformationCircleIcon}
				strokeWidth={2}
				className="mt-0.5 size-5 shrink-0 text-sky-600 dark:text-sky-400"
			/>
			<div className="min-w-0 flex-1 space-y-1">
				<p className="font-medium text-sky-900 dark:text-sky-100">
					eNotarization is currently available only in the Philippines
				</p>
				<p className="text-sky-800/80 dark:text-sky-300/80">
					At this time, electronic notarization can only be performed within the Philippines.
					Overseas Filipino Workers (OFWs) and individuals located outside the country are not yet
					able to use this service. We&apos;re working to expand access in the near future — thank
					you for your patience.
				</p>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon"
				aria-label="Close Philippines availability notice"
				title="Close notice"
				className="size-10 shrink-0"
				onClick={() => setNoticeHidden(true)}
			>
				<HugeiconsIcon icon={Cancel01Icon} className="size-4" />
			</Button>
		</div>
	)
}
