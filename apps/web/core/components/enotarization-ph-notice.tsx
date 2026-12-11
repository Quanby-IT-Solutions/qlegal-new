"use client"

import * as React from "react"
import { createPortal } from "react-dom"
import { Cancel01Icon, InformationCircleIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { persistPhNoticeHidden, PH_NOTICE_COOKIE } from "@/core/lib/ph-notice-preference"
import { cn } from "@/core/lib/utils"

const PageNoticeContext = React.createContext<{
	initiallyHidden: boolean
	count: number
	register: () => () => void
} | null>(null)

export function PageNoticeProvider({
	children,
	initiallyHidden = false,
}: {
	children: React.ReactNode
	initiallyHidden?: boolean
}) {
	const [count, setCount] = React.useState(0)
	const register = React.useCallback(() => {
		setCount(value => value + 1)
		return () => setCount(value => value - 1)
	}, [])
	return (
		<PageNoticeContext.Provider value={{ initiallyHidden, count, register }}>
			{children}
		</PageNoticeContext.Provider>
	)
}

export function PageNoticeButton() {
	const context = React.useContext(PageNoticeContext)
	const register = context?.register
	React.useEffect(() => register?.(), [register])
	return context ? <PhNoticeHeaderButton initiallyHidden={context.initiallyHidden} /> : null
}

export function NavigationNoticeButton({ initiallyHidden = false }: { initiallyHidden?: boolean }) {
	const context = React.useContext(PageNoticeContext)
	return context?.count ? null : <PhNoticeHeaderButton initiallyHidden={initiallyHidden} />
}

const NOTICE_CHANGE = "qlegal:ph-notice-change"
const CREATE_NOTICE_SEEN = "qlegal_create_ph_notice_seen"
let createNoticeSeenThisSession = false

/** Show once on the first create-page visit; later visits keep the user's preference. */
export function showPhNoticeOnFirstCreateVisit() {
	if (createNoticeSeenThisSession) return
	createNoticeSeenThisSession = true
	let seen = document.cookie.split(";").some(cookie => cookie.trim() === `${CREATE_NOTICE_SEEN}=1`)
	try {
		seen = seen || localStorage.getItem(CREATE_NOTICE_SEEN) === "1"
		localStorage.setItem(CREATE_NOTICE_SEEN, "1")
	} catch {
		// Cookie and session fallback still prevent reopening when storage is blocked.
	}
	const secure = window.location.protocol === "https:" ? "; Secure" : ""
	document.cookie = `${CREATE_NOTICE_SEEN}=1; Path=/; Max-Age=31536000; SameSite=Lax${secure}`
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

/**
 * Floating card, outside the page flow. Closing it remembers the choice; the header
 * info button ({@link PhNoticeHeaderButton}) brings it back. Top-right keeps it clear
 * of the bottom-right chat widgets and the mobile bottom action bars.
 */
export function EnotarizationPhNotice({ initiallyHidden = false }: { initiallyHidden?: boolean }) {
	const [hidden, setNoticeHidden] = usePhNotice(initiallyHidden)
	const [mounted, setMounted] = React.useState(false)
	React.useEffect(() => setMounted(true), [])
	if (hidden || !mounted) return null
	return createPortal(
		<div
			role="dialog"
			aria-modal="false"
			aria-label="Philippines availability notice"
			className={cn(
				"fixed top-20 right-4 z-40 w-[calc(100%-2rem)] max-w-sm sm:right-6",
				"animate-in fade-in-0 slide-in-from-top-2 rounded-xl border border-sky-200 bg-sky-50 p-3 shadow-lg sm:p-4 dark:border-sky-800 dark:bg-sky-950"
			)}
		>
			<div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 sm:gap-3">
				<span className="flex size-9 items-center justify-center rounded-lg bg-sky-100 text-sky-700 dark:bg-sky-900/60 dark:text-sky-300">
					<HugeiconsIcon
						icon={InformationCircleIcon}
						strokeWidth={1.8}
						className="size-5"
						aria-hidden="true"
					/>
				</span>
				<p className="self-center text-sm leading-snug font-semibold text-sky-950 sm:text-base dark:text-sky-100">
					eNotarization is currently available only in the Philippines
				</p>
				<Button
					type="button"
					variant="ghost"
					size="icon"
					aria-label="Close Philippines availability notice"
					title="Close notice"
					className="size-10 shrink-0 rounded-lg text-sky-800 hover:bg-sky-100 hover:text-sky-950 dark:text-sky-200 dark:hover:bg-sky-900"
					onClick={() => setNoticeHidden(true)}
				>
					<HugeiconsIcon icon={Cancel01Icon} className="size-4" aria-hidden="true" />
				</Button>
				<div className="col-span-3 space-y-2 text-xs leading-relaxed text-sky-900/80 sm:col-span-2 sm:col-start-2 sm:text-sm dark:text-sky-200/80">
					<p>
						At this time, electronic notarization can only be performed within the Philippines.
						Overseas Filipino Workers (OFWs) and individuals located outside the country are not yet
						able to use this service.
					</p>
					<p>
						We&apos;re working to expand access in the near future — thank you for your patience.
					</p>
				</div>
			</div>
		</div>,
		document.body
	)
}
