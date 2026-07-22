"use client"

import { useSyncExternalStore } from "react"

import { useBrandFont } from "@/core/context/brand-font-provider"
import type { BrandFont } from "@/core/lib/brand-font-preference"
import { cn } from "@/core/lib/utils"

const fonts: {
	value: BrandFont
	label: string
	sample: string
	sampleClass: string
}[] = [
	{ value: "inter", label: "Inter", sample: "Aa", sampleClass: "font-inter" },
	{ value: "pt-serif", label: "PT Serif", sample: "Aa", sampleClass: "font-pt-serif" },
]

function useIsClient() {
	return useSyncExternalStore(
		() => () => {},
		() => true,
		() => false
	)
}

export function BrandFontSwitcher({ className }: { className?: string }) {
	const { font, setFont } = useBrandFont()
	const isClient = useIsClient()

	return (
		<div
			className={cn(
				"border-border bg-muted inline-flex items-center gap-0.5 rounded-md border p-0.5",
				className
			)}
			role="group"
			aria-label="Font style"
		>
			{fonts.map(option => {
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
							"flex size-7 cursor-pointer items-center justify-center rounded-sm transition-all",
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
