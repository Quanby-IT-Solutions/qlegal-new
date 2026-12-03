import * as React from "react"

import { cn } from "@/core/lib/utils"

/**
 * Mobile-only bottom bar pinned to the viewport: the primary session action on its own
 * full-width row, then the secondary actions (QChat, Cancel) side by side. Only layout —
 * the page passes in its existing buttons and handlers.
 */
export function MobileTransactionActionBar({
	primary,
	secondary,
	className,
}: {
	primary?: React.ReactNode
	secondary?: React.ReactNode[]
	className?: string
}) {
	const secondaryItems = (secondary ?? []).filter(Boolean)
	if (!primary && secondaryItems.length === 0) return null
	return (
		<div
			role="region"
			aria-label="Transaction actions"
			className={cn(
				"bg-background/95 supports-[backdrop-filter]:bg-background/85 fixed inset-x-0 bottom-0 z-40 space-y-2.5 border-t px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(16,24,40,0.06)] backdrop-blur",
				className
			)}
		>
			{primary ? <div className="[&>*]:h-12 [&>*]:w-full [&>*]:text-base">{primary}</div> : null}
			{secondaryItems.length > 0 ? (
				<div
					className={cn(
						"grid gap-2.5",
						secondaryItems.length === 1 ? "grid-cols-1" : "grid-cols-2"
					)}
				>
					{secondaryItems.map((item, index) => (
						<div
							key={index}
							className="min-w-0 [&>a]:h-11 [&>a]:w-full [&>button]:h-11 [&>button]:w-full [&>button]:text-sm"
						>
							{item}
						</div>
					))}
				</div>
			) : null}
		</div>
	)
}

/** Space at the end of the page so the fixed action bar never covers content. */
export function MobileTransactionActionBarSpacer() {
	return <div aria-hidden className="h-[calc(9.5rem+env(safe-area-inset-bottom))]" />
}
