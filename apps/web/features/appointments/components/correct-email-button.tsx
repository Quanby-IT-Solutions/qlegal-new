"use client"

import { PencilEdit02Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

/**
 * Shared affordance for correcting a mistyped invite / signer email.
 * Outline + pencil so it reads as an edit action, not muted ghost text.
 */
export function CorrectEmailButton({
	onClick,
	disabled,
	title,
	"data-testid": testId,
	className,
	label = "Edit email",
}: {
	onClick: () => void
	disabled?: boolean
	title?: string
	"data-testid"?: string
	className?: string
	label?: string
}) {
	return (
		<Button
			type="button"
			size="sm"
			variant="outline"
			disabled={disabled}
			title={title ?? label}
			aria-label={title ?? label}
			data-testid={testId}
			className={cn("h-7 shrink-0 gap-1 px-2 text-[0.6875rem] font-medium", className)}
			onClick={onClick}
		>
			<HugeiconsIcon icon={PencilEdit02Icon} className="size-3.5" strokeWidth={2} />
			{label}
		</Button>
	)
}
