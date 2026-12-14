import { cn } from "@/core/lib/utils"

/**
 * Renders an approved sentence. The support URL inside the sentence is the link.
 */
export function IdentityDecisionNotice({ text, className }: { text: string; className?: string }) {
	const linkMatch = text.match(/https:\/\/support\.notario\.ph\/contact\?category=identity\S*/)
	if (!linkMatch || linkMatch.index === undefined) {
		return <p className={className}>{text}</p>
	}
	const href = linkMatch[0]
	const before = text.slice(0, linkMatch.index)
	const after = text.slice(linkMatch.index + href.length)
	return (
		<p className={className}>
			{before}
			<a href={href} className="text-primary font-medium underline underline-offset-2">
				{href}
			</a>
			{after}
		</p>
	)
}

export function IdentityDecisionNoticeBlock({
	text,
	reference,
	className,
}: {
	text: string
	reference?: string | null
	className?: string
}) {
	return (
		<div className={cn("space-y-1.5 text-sm leading-relaxed", className)}>
			<IdentityDecisionNotice text={text} />
			{reference ? (
				<p className="text-muted-foreground text-xs">
					Reference: <span className="font-mono">{reference}</span>
				</p>
			) : null}
		</div>
	)
}
