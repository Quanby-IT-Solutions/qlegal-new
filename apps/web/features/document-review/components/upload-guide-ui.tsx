"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

import type { GuidedWizard } from "../lib/guided-upload-steps"
import type { UploadGuide } from "../lib/use-upload-guide"

/** Keep the badge inside the scroller; lift only when there is room above the field. */
const GUIDE_BADGE_LIFT_PX = 14
const GUIDE_NEAR_TOP_PX = GUIDE_BADGE_LIFT_PX + 8

/**
 * Arrow + "Step N of M" badge, drawn inside the modal's scroller (which must be `relative`).
 * Purely visual: it never changes the form's layout.
 */
export function UploadGuideOverlay({ guide }: { guide: UploadGuide }) {
	const { pointer, current } = guide
	if (!guide.active || !current || !pointer) return null
	const nearTop = pointer.top < GUIDE_NEAR_TOP_PX
	const useDownArrow = nearTop || pointer.left < 36
	const badgeTop = nearTop
		? pointer.top + 6
		: Math.max(8, pointer.top - GUIDE_BADGE_LIFT_PX)
	const badgeLeft = Math.max(8, pointer.left)
	return (
		<div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 z-20 h-0">
			<span
				className="bg-primary text-primary-foreground absolute rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide whitespace-nowrap shadow-sm"
				style={{ top: badgeTop, left: badgeLeft }}
			>
				Step {guide.position} of {guide.total}
			</span>
			<svg
				viewBox="0 0 24 24"
				className={cn(
					"text-primary absolute size-6 drop-shadow-sm",
					useDownArrow ? "guide-arrow-down" : "guide-arrow"
				)}
				style={{
					top: useDownArrow ? badgeTop + 22 : pointer.top + 8,
					left: useDownArrow ? badgeLeft : Math.max(8, pointer.left - 30),
				}}
				fill="currentColor"
			>
				{useDownArrow ? (
					<path d="M10 3v11H5l7 8 7-8h-5V3z" />
				) : (
					<path d="M3 10h11V5l8 7-8 7v-5H3z" />
				)}
			</svg>
		</div>
	)
}

/** Space under the form while the guide runs so the last fields can scroll up to the top of the modal. */
export function UploadGuideSpacer({ guide }: { guide: UploadGuide }) {
	return guide.spacer ? <div aria-hidden="true" className="h-[42vh] shrink-0" /> : null
}

/** Guide bar / paused strip / all-set strip above the footer, plus the screen-reader live region. */
export function UploadGuideBar({ guide, wizard }: { guide: UploadGuide; wizard: GuidedWizard }) {
	if (!guide.enabled) return null
	const { current, bar } = guide
	const barClass =
		"bg-background flex flex-wrap items-center gap-x-4 gap-y-2 border-t px-5 py-3 sm:px-6"
	return (
		<>
			<div
				role="status"
				aria-live="polite"
				aria-atomic="true"
				className="sr-only"
				data-testid="upload-guide-live"
			>
				{guide.liveText}
			</div>
			{bar === "guide" && current ? (
				<div className={barClass} data-testid="upload-guide-bar">
					<div className="min-w-0 flex-1">
						<p className="text-sm font-semibold">
							Step {guide.position} of {guide.total} · {current.label}
						</p>
						<p className="text-muted-foreground text-xs">{current.hint}</p>
					</div>
					<div className="flex shrink-0 items-center gap-2">
						{current.canContinue ? (
							<Button
								type="button"
								size="sm"
								disabled={!current.valid}
								onClick={() => guide.confirm(current.id)}
							>
								Continue
							</Button>
						) : null}
						<Button type="button" size="sm" variant="ghost" onClick={guide.exit}>
							Exit guide
						</Button>
					</div>
				</div>
			) : null}
			{bar === "paused" || bar === "incomplete" ? (
				<div className={barClass} data-testid="upload-guide-paused">
					<p className="min-w-0 flex-1 text-sm">
						<span className="font-semibold">
							{bar === "paused" ? "Guide paused" : "Some required fields are empty"}
						</span>
						<span className="text-muted-foreground"> · you can still edit any field</span>
					</p>
					<Button type="button" size="sm" variant="outline" onClick={guide.resume}>
						Resume guide
					</Button>
				</div>
			) : null}
			{bar === "all-set" ? (
				<div className={barClass} data-testid="upload-guide-all-set">
					<p className="min-w-0 flex-1 text-sm font-semibold">
						{wizard === "details"
							? "All set — review and submit"
							: "All set — continue to Document details"}
					</p>
					<Button type="button" size="sm" variant="ghost" onClick={guide.restart}>
						Restart guide
					</Button>
				</div>
			) : null}
		</>
	)
}
