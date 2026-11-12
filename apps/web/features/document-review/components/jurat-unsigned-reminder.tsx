"use client"

export const CLIENT_JURAT_UNSIGNED_TITLE = "Jurat Documents Must Be Unsigned"

export const CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS = [
	"A jurat requires you to sign the document in the presence of the Notary Public whether In Person (IEN) or Remote (REN) during the notarization session.",
	"Previously signed documents apply to acknowledgement and affirmation or oath.",
] as const

export function JuratUnsignedReminder({
	title,
	children,
}: {
	title: string
	children?: string | readonly string[]
}) {
	const paragraphs =
		children === undefined
			? CLIENT_JURAT_UNSIGNED_BODY_PARAGRAPHS
			: typeof children === "string"
				? [children]
				: children

	return (
		<div
			role="alert"
			className="flex items-start gap-3 rounded-lg border-2 border-amber-600 bg-amber-100 px-4 py-4 text-amber-950 shadow-sm dark:border-amber-400 dark:bg-amber-950 dark:text-amber-50"
		>
			<span
				aria-hidden="true"
				className="flex size-9 shrink-0 items-center justify-center rounded-full bg-amber-600 text-lg font-bold text-white dark:bg-amber-400 dark:text-amber-950"
			>
				!
			</span>
			<div className="min-w-0 space-y-1">
				<p className="text-base leading-snug font-semibold">{title}</p>
				<div className="space-y-2">
					{paragraphs.map(text => (
						<p key={text} className="text-sm leading-relaxed">
							{text}
						</p>
					))}
				</div>
			</div>
		</div>
	)
}
