"use client"

import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

/** Shows the sealed-PDF password with a one-click copy control. */
export function DocumentPasswordCopy({
	password,
	className,
	variant = "default",
}: {
	password: string | null | undefined
	className?: string
	/** `row`: a flat separated row with a large monospace password (IEN mobile sheets). */
	variant?: "default" | "row"
}) {
	const value = password?.trim()
	if (!value) return null

	function copy() {
		if (!value) return
		void navigator.clipboard.writeText(value).then(
			() => toast.success("Password copied"),
			() => toast.error("Could not copy password")
		)
	}

	if (variant === "row") {
		return (
			<div
				data-testid="document-password-row"
				className={cn("flex min-w-0 items-center gap-3 border-t py-3", className)}
			>
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-[11px] font-bold tracking-[0.06em] uppercase">
						Document password
					</p>
					<p
						className="mt-0.5 truncate font-mono text-[17px] font-bold tracking-wide"
						title={value}
					>
						{value}
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					className="h-10 shrink-0 gap-1.5 rounded-[10px] px-3.5 text-sm font-semibold"
					aria-label="Copy document password"
					onClick={copy}
				>
					<HugeiconsIcon icon={Copy01Icon} className="size-4" strokeWidth={2} />
					Copy
				</Button>
			</div>
		)
	}

	return (
		<div className={className}>
			<div className="bg-muted/40 flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5">
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-[0.625rem] font-medium tracking-wide uppercase">
						Document password
					</p>
					<p className="truncate font-mono text-xs" title={value}>
						{value}
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="h-7 shrink-0 gap-1.5 px-2 text-xs"
					aria-label="Copy document password"
					onClick={() => {
						void navigator.clipboard.writeText(value).then(
							() => toast.success("Password copied"),
							() => toast.error("Could not copy password")
						)
					}}
				>
					<HugeiconsIcon icon={Copy01Icon} className="size-3.5" strokeWidth={2} />
					Copy
				</Button>
			</div>
		</div>
	)
}
