import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"

export function ReloadDoconchainPlotterAction({
	visible,
	onReload,
	disabled = false,
	className,
}: {
	visible: boolean
	onReload: () => void
	disabled?: boolean
	className?: string
}) {
	if (!visible) return null

	return (
		<Button
			type="button"
			variant="ghost"
			size="sm"
			disabled={disabled}
			onClick={() => onReload()}
			className={cn(
				"h-auto min-w-0 w-full max-w-full whitespace-normal break-words px-1 py-1 text-left text-xs font-normal leading-snug text-muted-foreground hover:bg-transparent hover:text-foreground",
				className
			)}
		>
			Plotter showing the full DocOnChain menu? Reload plotter
		</Button>
	)
}
