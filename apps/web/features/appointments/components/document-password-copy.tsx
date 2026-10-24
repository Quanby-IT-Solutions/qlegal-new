"use client"

import { Copy01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"

/** Shows the sealed-PDF password with a one-click copy control. */
export function DocumentPasswordCopy({
	password,
	className,
}: {
	password: string | null | undefined
	className?: string
}) {
	const value = password?.trim()
	if (!value) return null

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
