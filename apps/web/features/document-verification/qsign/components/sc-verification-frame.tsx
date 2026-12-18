"use client"

import * as React from "react"
import { LockIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { brandAssets } from "@/core/brand/brand-assets"
import { cn } from "@/core/lib/utils"

import "./sc-verification.css"

export type ScVerifyTab = "verification" | "view"

interface ScVerificationFrameProps {
	activeTab: ScVerifyTab
	onSelectTab?: (tab: ScVerifyTab) => void
	/** Hide the lock icon on VIEW DOCUMENT once access is granted. */
	viewUnlocked?: boolean
	/** Disable switching to VIEW DOCUMENT (e.g. Not Found, rate limited, unavailable, loading). */
	viewTabDisabled?: boolean
	/** Optional custom aria-controls ID for the active tabpanel. */
	panelId?: string
	children: React.ReactNode
	className?: string
}

/**
 * SC "Uniform Verification - Electronically Notarized Document" (QR Verification V3)
 * card shell: Notario.PH navy ENF header band + VERIFICATION / VIEW DOCUMENT tab bar.
 */
export function ScVerificationFrame({
	activeTab,
	onSelectTab,
	viewUnlocked = false,
	viewTabDisabled = false,
	panelId,
	children,
	className,
}: ScVerificationFrameProps) {
	const baseId = React.useId()
	const verificationTabId = `${baseId}-tab-verification`
	const viewTabId = `${baseId}-tab-view`
	const resolvedPanelId = panelId ?? `${baseId}-panel`
	const verificationRef = React.useRef<HTMLButtonElement>(null)
	const viewRef = React.useRef<HTMLButtonElement>(null)

	const enfName = brand.id === "notarioph" ? "Notario.PH" : brand.name

	function handleTabKeyDown(event: React.KeyboardEvent<HTMLButtonElement>, current: ScVerifyTab) {
		if (!onSelectTab || viewTabDisabled) return
		if (
			event.key === "ArrowRight" ||
			event.key === "ArrowLeft" ||
			event.key === "Home" ||
			event.key === "End"
		) {
			event.preventDefault()
			let next: ScVerifyTab
			if (event.key === "Home") next = "verification"
			else if (event.key === "End") next = "view"
			else next = current === "verification" ? "view" : "verification"
			onSelectTab(next)
			if (next === "verification") verificationRef.current?.focus()
			else viewRef.current?.focus()
		}
	}

	return (
		<div
			className={cn(
				"sc-verify-root mx-auto w-full max-w-[760px] print:max-w-none",
				className
			)}
		>
			<div className="overflow-hidden rounded-2xl border border-[#D6DCE8] bg-white text-[#3A3F4B] shadow-[0_1px_2px_rgba(11,42,104,0.06)] print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
				{/* ENF Header Band (hidden in print; dedicated A4 print sheet renders its own header) */}
				<div className="flex items-center justify-between gap-4 bg-[#0B2A68] px-4 py-4 text-white sm:px-7 sm:py-5 print:hidden">
					<div className="flex shrink-0 items-center">
						<div className="flex size-12 items-center justify-center overflow-hidden rounded-full bg-white ring-[3px] ring-white/25 sm:size-[60px]">
							{/* eslint-disable-next-line @next/next/no-img-element -- static brand mark inside circular ENF badge */}
							<img
								src={brandAssets.icon}
								alt=""
								aria-hidden
								className="size-8 object-contain sm:size-10"
							/>
						</div>
					</div>
					<div className="min-w-0 text-right">
						<div className="text-[13px] font-semibold text-white/92 sm:text-base">
							eNotarized Document Verification
						</div>
						<div className="text-xl font-extrabold tracking-[0.01em] sm:text-2xl">{enfName}</div>
					</div>
				</div>

				{/* VERIFICATION / VIEW DOCUMENT Tabs */}
				<div
					role="tablist"
					aria-label="Document verification sections"
					className="flex border-b border-[#D6DCE8] bg-[#EEF1F6] print:hidden"
				>
					<button
						ref={verificationRef}
						id={verificationTabId}
						type="button"
						role="tab"
						aria-selected={activeTab === "verification"}
						aria-controls={resolvedPanelId}
						tabIndex={activeTab === "verification" ? 0 : -1}
						onClick={() => onSelectTab?.("verification")}
						onKeyDown={event => handleTabKeyDown(event, "verification")}
						className={cn(
							"sc-focus-ring flex min-h-12 flex-1 items-center justify-center gap-2 border-b-[3px] px-3 text-xs font-bold tracking-[0.04em] transition-colors sm:min-h-[52px] sm:text-sm sm:tracking-[0.06em]",
							activeTab === "verification"
								? "border-[#0B2A68] bg-white text-[#0B2A68]"
								: "border-transparent text-[#5B6170] hover:text-[#0B2A68]"
						)}
					>
						VERIFICATION
					</button>
					<button
						ref={viewRef}
						id={viewTabId}
						type="button"
						role="tab"
						aria-selected={activeTab === "view"}
						aria-controls={resolvedPanelId}
						aria-disabled={viewTabDisabled || undefined}
						disabled={viewTabDisabled}
						tabIndex={activeTab === "view" ? 0 : -1}
						onClick={() => {
							if (!viewTabDisabled) onSelectTab?.("view")
						}}
						onKeyDown={event => handleTabKeyDown(event, "view")}
						className={cn(
							"sc-focus-ring flex min-h-12 flex-1 items-center justify-center gap-2 border-b-[3px] px-3 text-xs font-bold tracking-[0.04em] transition-colors sm:min-h-[52px] sm:text-sm sm:tracking-[0.06em]",
							activeTab === "view"
								? "border-[#0B2A68] bg-white text-[#0B2A68]"
								: viewTabDisabled
									? "cursor-not-allowed border-transparent text-[#5B6170]/60"
									: "border-transparent text-[#5B6170] hover:text-[#0B2A68]"
						)}
					>
						{!viewUnlocked ? (
							<HugeiconsIcon
								icon={LockIcon}
								strokeWidth={2}
								className="size-3.5 shrink-0 sm:size-4"
								aria-hidden
							/>
						) : null}
						VIEW DOCUMENT
					</button>
				</div>

				{/* Tab Panel Body */}
				<div
					id={resolvedPanelId}
					role="tabpanel"
					aria-labelledby={activeTab === "verification" ? verificationTabId : viewTabId}
					className="p-4 sm:px-7 sm:pt-6 sm:pb-7 print:p-0"
				>
					{children}
				</div>
			</div>
		</div>
	)
}

/** SC microsite + official domain footer line under the verification card. */
export function ScVerificationPageFooter({ officialHost }: { officialHost?: string | null }) {
	return (
		<div className="mx-auto mt-4 flex w-full max-w-[760px] flex-wrap items-center justify-between gap-3 px-1 text-xs text-[#5B6170] print:hidden">
			<span>For more information: SC eNotarization Microsite · sc.judiciary.gov.ph/enotarization</span>
			<span>
				Results are only trustworthy on{" "}
				<strong className="font-bold text-[#0B2A68]">{officialHost || "notario.ph"}</strong>
			</span>
		</div>
	)
}
