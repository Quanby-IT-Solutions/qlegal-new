import { cn } from "@/core/lib/utils"
import { splitLinkifiedText } from "@/core/lib/linkify-text"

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
						className={cn("underline underline-offset-2 break-all hover:opacity-80", linkClassName)}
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
