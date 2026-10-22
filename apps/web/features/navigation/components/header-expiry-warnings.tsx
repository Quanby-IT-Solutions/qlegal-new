"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { Alert02FreeIcons, ArrowUp01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { AnimatePresence, motion } from "motion/react"

import { Button } from "@/core/components/ui/button"
import { Popover, PopoverContent, PopoverTrigger } from "@/core/components/ui/popover"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import {
	collectExpiryHeaderBannerItems,
	type ExpiryHeaderBannerItem,
} from "@/features/dashboard/lib/expiry-header-banner-items"

const MINIMIZE_STORAGE_KEY = "qlegal:header-expiry-warnings-minimized"

type HeaderExpiryWarningsContextValue = {
	items: ExpiryHeaderBannerItem[]
	minimized: boolean
	setMinimized: (value: boolean) => void
	hasBanners: boolean
	/** False until sessionStorage preference has been read (avoids expand flash on reload). */
	storageHydrated: boolean
}

const HeaderExpiryWarningsContext = React.createContext<HeaderExpiryWarningsContextValue | null>(
	null
)

function useHeaderExpiryWarnings(): HeaderExpiryWarningsContextValue {
	const context = React.useContext(HeaderExpiryWarningsContext)
	if (!context) {
		throw new Error("useHeaderExpiryWarnings must be used within HeaderExpiryWarningsProvider")
	}
	return context
}

function readMinimizedFromStorage(): boolean {
	if (typeof window === "undefined") return false
	return window.sessionStorage.getItem(MINIMIZE_STORAGE_KEY) === "1"
}

function bannerClassName() {
	return "border-destructive/40 bg-destructive/10 text-destructive flex min-w-0 flex-wrap items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs leading-snug font-medium sm:px-3 sm:py-2 sm:text-sm"
}

function ExpiryBannerRow({ item }: { item: ExpiryHeaderBannerItem }) {
	return (
		<div role="alert" className={bannerClassName()}>
			<HugeiconsIcon
				icon={Alert02FreeIcons}
				className="size-3.5 shrink-0 sm:size-4"
				strokeWidth={2}
			/>
			<span className="min-w-0 flex-1">{item.message}</span>
			<Link
				href={item.linkHref as Route}
				className="shrink-0 font-semibold underline underline-offset-2"
			>
				{item.linkLabel}
			</Link>
		</div>
	)
}

export function HeaderExpiryWarningsProvider({ children }: { children: React.ReactNode }) {
	const profileQ = useAuthProfileMeQuery()
	const items = React.useMemo(() => collectExpiryHeaderBannerItems(profileQ.data), [profileQ.data])
	const [minimized, setMinimizedState] = React.useState(false)
	const [storageHydrated, setStorageHydrated] = React.useState(false)

	React.useEffect(() => {
		setMinimizedState(readMinimizedFromStorage())
		setStorageHydrated(true)
	}, [])

	const setMinimized = React.useCallback((value: boolean) => {
		setMinimizedState(value)
		if (typeof window !== "undefined") {
			if (value) {
				window.sessionStorage.setItem(MINIMIZE_STORAGE_KEY, "1")
			} else {
				window.sessionStorage.removeItem(MINIMIZE_STORAGE_KEY)
			}
		}
	}, [])

	React.useEffect(() => {
		if (!profileQ.isFetched) return
		if (items.length === 0 && minimized) {
			setMinimized(false)
		}
	}, [items.length, minimized, setMinimized, profileQ.isFetched])

	const value = React.useMemo(
		() => ({
			items,
			minimized,
			setMinimized,
			hasBanners: items.length > 0,
			storageHydrated,
		}),
		[items, minimized, setMinimized, storageHydrated]
	)

	return (
		<HeaderExpiryWarningsContext.Provider value={value}>
			{children}
		</HeaderExpiryWarningsContext.Provider>
	)
}

export function HeaderExpiryWarningStrip({ className }: { className?: string }) {
	const { items, minimized, setMinimized, hasBanners, storageHydrated } = useHeaderExpiryWarnings()

	if (!hasBanners || !storageHydrated) return null

	return (
		<AnimatePresence initial={false}>
			{!minimized ? (
				<motion.div
					key="header-expiry-warning-strip"
					initial={{ height: 0, opacity: 0 }}
					animate={{ height: "auto", opacity: 1 }}
					exit={{ height: 0, opacity: 0 }}
					transition={{ duration: 0.22, ease: [0.4, 0, 0.2, 1] }}
					className="overflow-hidden"
				>
					<div className={cn("border-border border-b px-4 py-2.5", className)}>
						<div className="mb-2 flex items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs font-medium">
								{items.length === 1
									? "Compliance reminder"
									: `${items.length} compliance reminders`}
							</p>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								className="text-muted-foreground hover:text-foreground size-7 shrink-0"
								onClick={() => setMinimized(true)}
								aria-label="Minimize compliance warnings"
							>
								<HugeiconsIcon icon={ArrowUp01Icon} className="size-4" strokeWidth={2} />
							</Button>
						</div>
						<motion.div
							className="space-y-2"
							initial={{ y: -4 }}
							animate={{ y: 0 }}
							exit={{ y: -4 }}
							transition={{ duration: 0.18, ease: "easeOut" }}
						>
							{items.map(item => (
								<ExpiryBannerRow key={item.id} item={item} />
							))}
						</motion.div>
					</div>
				</motion.div>
			) : null}
		</AnimatePresence>
	)
}

export function HeaderExpiryWarningIndicator() {
	const { items, minimized, setMinimized, hasBanners, storageHydrated } = useHeaderExpiryWarnings()

	if (!hasBanners || !storageHydrated) return null

	const label =
		items.length === 1
			? "1 compliance warning — click to expand"
			: `${items.length} compliance warnings — click to expand`

	return (
		<AnimatePresence initial={false}>
			{minimized ? (
				<motion.div
					key="header-expiry-warning-indicator"
					initial={{ scale: 0.85, opacity: 0 }}
					animate={{ scale: 1, opacity: 1 }}
					exit={{ scale: 0.85, opacity: 0 }}
					transition={{ duration: 0.18, ease: "easeOut" }}
				>
					<Popover>
						<PopoverTrigger
							className="border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/15 relative flex size-9 shrink-0 items-center justify-center rounded-full border transition-colors"
							aria-label={label}
						>
							<HugeiconsIcon icon={Alert02FreeIcons} className="size-4" strokeWidth={2} />
							{items.length > 1 ? (
								<span className="bg-destructive absolute -top-0.5 -right-0.5 flex size-4 items-center justify-center rounded-full text-[0.625rem] font-bold text-white">
									{items.length}
								</span>
							) : null}
						</PopoverTrigger>
						<PopoverContent align="end" className="w-[min(24rem,calc(100vw-2rem))] space-y-3 p-3">
							<div className="space-y-2">
								{items.map(item => (
									<ExpiryBannerRow key={item.id} item={item} />
								))}
							</div>
							<Button
								type="button"
								size="sm"
								className="w-full"
								onClick={() => setMinimized(false)}
							>
								Show in header
							</Button>
						</PopoverContent>
					</Popover>
				</motion.div>
			) : null}
		</AnimatePresence>
	)
}
