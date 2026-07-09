import { splitLinkifiedText } from "@/core/lib/linkify-text"
import { cn } from "@/core/lib/utils"

export function LinkifiedText({
	text,
	className,
	linkClassName,
}: {
	text: string
	className?: string
	linkClassName?: string
}) {
	const segments = splitLinkifiedText(text)

	return (
		<p className={className}>
			{segments.map((segment, index) =>
				segment.type === "link" ? (
					<a
						key={`link-${index}`}
						href={segment.href}
						target="_blank"
						rel="noopener noreferrer"
						className={cn("break-all underline underline-offset-2 hover:opacity-80", linkClassName)}
						onClick={event => event.stopPropagation()}
					>
						{segment.value}
					</a>
				) : (
					<span key={`text-${index}`}>{segment.value}</span>
				)
			)}
		</p>
	)
}
