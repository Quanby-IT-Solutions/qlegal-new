import { cn } from "@/core/lib/utils"
import { PCMT_BRAND } from "@/features/home/lib/pcmt-brand"

interface PcmtHeaderTitleProps {
	className?: string
}

/** Point Care header system title — simple, left-aligned. */
export function PcmtHeaderTitle({ className }: PcmtHeaderTitleProps) {
	return (
		<p
			className={cn(
				"text-foreground min-w-0 flex-1 truncate text-sm font-semibold tracking-tight",
				className
			)}
		>
			{PCMT_BRAND.headerTitle}
		</p>
	)
}
