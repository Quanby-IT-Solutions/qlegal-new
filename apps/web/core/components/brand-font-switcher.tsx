"use client"

import { useSyncExternalStore } from "react"
import { Font, Text } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { useBrandFont } from "@/core/context/brand-font-provider"
import type { BrandFont } from "@/core/lib/brand-font-preference"
import { cn } from "@/core/lib/utils"

const fonts: {
	value: BrandFont
	icon: typeof Font
	label: string
}[] = [
	{ value: "pt-serif", icon: Font, label: "PT Serif" },
	{ value: "poppins", icon: Text, label: "Poppins" },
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
			{fonts.map(option => (
				<div
					key={option.value}
					role="button"
					tabIndex={0}
					aria-label={option.label}
					aria-pressed={isClient ? font === option.value : false}
					title={option.label}
					onClick={() => setFont(option.value)}
					onKeyDown={e => {
						if (e.key === "Enter" || e.key === " ") {
							e.preventDefault()
							setFont(option.value)
						}
					}}
					className={cn(
						"flex cursor-pointer items-center justify-center rounded-lg p-1 transition-all",
						isClient && font === option.value
							? "bg-background text-foreground shadow-xs"
							: "text-muted-foreground hover:text-foreground"
					)}
				>
					<HugeiconsIcon icon={option.icon} className="size-3.5" />
					<span className="sr-only">{option.label}</span>
				</div>
			))}
		</div>
	)
}
