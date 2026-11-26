"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { EnpJumpHash, EnpJumpSection } from "@/features/profile/lib/profile-tabs"

/**
 * In-page jump buttons for the ENP profile. Every section stays visible;
 * a click scrolls to the section, sets the hash, highlights it, and moves focus.
 */
export function ProfileSectionTabs({
	sections,
	activeHash,
	onJump,
	className,
}: {
	sections: readonly EnpJumpSection[]
	activeHash: EnpJumpHash | null
	onJump: (hash: EnpJumpHash) => void
	className?: string
}) {
	return (
		<nav
			aria-label="Profile sections"
			data-testid="profile-section-jumps"
			className={cn(
				"bg-background/95 supports-backdrop-filter:bg-background/80 sticky top-14 z-20 -mx-1 border-b backdrop-blur",
				className
			)}
		>
			<div className="flex flex-nowrap gap-2 overflow-x-auto px-1 py-2">
				{sections.map(section => {
					const selected = activeHash === section.hash
					return (
						<Button
							key={section.hash}
							type="button"
							size="sm"
							variant={selected ? "default" : "outline"}
							aria-current={selected ? "location" : undefined}
							className="shrink-0"
							onClick={() => onJump(section.hash)}
						>
							{section.label}
						</Button>
					)
				})}
			</div>
		</nav>
	)
}
