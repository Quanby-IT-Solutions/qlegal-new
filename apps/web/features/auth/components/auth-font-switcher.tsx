"use client"

import { useSyncExternalStore } from "react"

import {
	defaultAuthFont,
	loadAuthFont,
	saveAuthFont,
	subscribeAuthFont,
	type AuthFont,
} from "@/features/auth/lib/auth-font-preference"
import { cn } from "@/core/lib/utils"

const options: { value: AuthFont; label: string; sample: string; sampleClass: string }[] = [
	{ value: "poppins", label: "Poppins", sample: "Aa", sampleClass: "font-poppins" },
	{ value: "pt-serif", label: "PT Serif", sample: "T", sampleClass: "font-pt-serif" },
]

function useIsClient() {
	return useSyncExternalStore(
		() => () => {},
		() => true,
		() => false
	)
}

export function useAuthFont() {
	const font = useSyncExternalStore(subscribeAuthFont, loadAuthFont, () => defaultAuthFont)
	return { font, setFont: saveAuthFont }
}

/** Auth-page only — Aa (Poppins) / T (PT Serif). Does not affect ENP portal. */
export function AuthFontSwitcher({ className }: { className?: string }) {
	const { font, setFont } = useAuthFont()
	const isClient = useIsClient()

	return (
		<div
			className={cn(
				"border-border bg-muted/40 inline-flex items-center gap-0.5 rounded-md border p-0.5",
				className
			)}
			role="group"
			aria-label="Auth font style"
		>
			{options.map(option => {
				const active = isClient && font === option.value
				return (
					<div
						key={option.value}
						role="button"
						tabIndex={0}
						aria-label={option.label}
						aria-pressed={active}
						title={option.label}
						onClick={() => setFont(option.value)}
						onKeyDown={e => {
							if (e.key === "Enter" || e.key === " ") {
								e.preventDefault()
								setFont(option.value)
							}
						}}
						className={cn(
							"flex size-7 cursor-pointer items-center justify-center rounded-sm transition-colors",
							active
								? "bg-background text-foreground shadow-xs"
								: "text-muted-foreground hover:text-foreground"
						)}
					>
						<span
							aria-hidden
							className={cn(
								"text-[13px] leading-none select-none",
								option.sampleClass,
								option.value === "pt-serif" ? "font-semibold" : "font-medium"
							)}
						>
							{option.sample}
						</span>
						<span className="sr-only">{option.label}</span>
					</div>
				)
			})}
		</div>
	)
}
