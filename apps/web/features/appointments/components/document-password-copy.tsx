"use client"

import * as React from "react"
import { Copy01Icon, ViewIcon, ViewOffIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"

/** Masked sealed-PDF password with reveal + one-click copy. */
export function DocumentPasswordCopy({
	password,
	className,
}: {
	password: string | null | undefined
	className?: string
}) {
	const value = password?.trim()
	const [revealed, setRevealed] = React.useState(false)
	if (!value) return null

	return (
		<div className={className}>
			<div className="bg-muted/40 flex min-w-0 items-center gap-2 rounded-md border px-2.5 py-1.5">
				<div className="min-w-0 flex-1">
					<p className="text-muted-foreground text-[10px] font-medium tracking-wide uppercase">
						Document password
					</p>
					<p
						className="truncate font-mono text-xs tracking-wider"
						title={revealed ? value : "Hidden — reveal or copy to use"}
					>
						{revealed ? value : "•".repeat(Math.min(value.length, 16))}
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					size="sm"
					className="h-7 shrink-0 px-2"
					aria-label={revealed ? "Hide document password" : "Show document password"}
					onClick={() => setRevealed(current => !current)}
				>
					<HugeiconsIcon
						icon={revealed ? ViewOffIcon : ViewIcon}
						className="size-3.5"
						strokeWidth={2}
					/>
				</Button>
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
