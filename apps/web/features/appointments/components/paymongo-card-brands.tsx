"use client"

import { CreditCardIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { cn } from "@/core/lib/utils"

/** Compact Visa / Mastercard / JCB (+ QR Ph text) marks for PayMongo checkout. */
export function PaymongoCardBrandMarks({ className }: { className?: string }) {
	return (
		<span
			className={cn("inline-flex items-center gap-1.5", className)}
			aria-label="Visa, Mastercard, JCB, and QR Ph"
		>
			<span className="bg-background inline-flex h-5 items-center rounded border px-1.5">
				<svg viewBox="0 0 36 12" className="h-2.5 w-7" aria-hidden="true">
					<title>Visa</title>
					<path
						fill="#1A1F71"
						d="M15.3 1.1 13.1 11h-2.1L13.2 1.1h2.1Zm8.5 6.5.9-2.5.5 2.5h-1.4Zm1.7 3.4h1.9L25.8 1.1h-1.8c-.4 0-.8.2-1 .6L19.6 11h2.2l.5-1.4h2.7l.3 1.4Zm-5.7-3.5c0-2.1-2.9-2.2-2.9-3.1 0-.3.3-.6.9-.7.3 0 .7.1 1 .2l.2-1.7c-.4-.1-.9-.3-1.6-.3-1.7 0-2.9.9-2.9 2.2 0 1 .9 1.5 1.5 1.9.7.3 1 .6 1 .9 0 .5-.6.7-1.1.7-.7 0-1.2-.2-1.6-.3l-.3 1.7c.4.2 1.2.3 2 .3 1.9.1 3.1-.9 3.1-2.3l-.3-.5ZM9.8 1.1 6.6 9.1l-.3-1.7C5.7 5.5 4.3 3.7 2.7 2.8l2.9 8.2H7.8L13 1.1H9.8ZM3.7 1.1H.1L0 1.3c2.8.7 4.7 2.4 5.5 4.4L4.4 1.7c-.1-.4-.4-.6-.7-.6Z"
					/>
				</svg>
			</span>
			<span className="bg-background inline-flex h-5 items-center rounded border px-1">
				<svg viewBox="0 0 28 18" className="h-3.5 w-5.5" aria-hidden="true">
					<title>Mastercard</title>
					<circle cx="10" cy="9" r="7" fill="#EB001B" />
					<circle cx="18" cy="9" r="7" fill="#F79E1B" />
					<path
						fill="#FF5F00"
						d="M14 3.7a7 7 0 0 1 0 10.6 7 7 0 0 1 0-10.6Z"
					/>
				</svg>
			</span>
			<span className="bg-background text-foreground inline-flex h-5 items-center rounded border px-1.5 text-[9px] font-bold tracking-wide">
				JCB
			</span>
			<span className="bg-background text-foreground inline-flex h-5 items-center rounded border px-1.5 text-[9px] font-bold tracking-wide">
				QR Ph
			</span>
		</span>
	)
}

export function PaymongoCardMethodLabel({
	title = "Card or QR Ph",
	subtitle,
	className,
}: {
	title?: string
	subtitle?: string
	className?: string
}) {
	return (
		<span className={cn("flex min-w-0 flex-col gap-1", className)}>
			<span className="flex flex-wrap items-center gap-2">
				<HugeiconsIcon
					icon={CreditCardIcon}
					strokeWidth={2}
					className="text-foreground size-4 shrink-0"
					aria-hidden="true"
				/>
				<span className="font-medium">{title}</span>
				<PaymongoCardBrandMarks />
			</span>
			{subtitle ? (
				<span className="text-muted-foreground block text-xs leading-relaxed">{subtitle}</span>
			) : null}
		</span>
	)
}
