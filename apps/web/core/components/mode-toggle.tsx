"use client"

import { useSyncExternalStore } from "react"
import { Moon01Icon, Sun01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { useThemeTransition } from "@/core/context/theme-provider"
import { cn } from "@/core/lib/utils"

function useIsClient() {
	return useSyncExternalStore(
		() => () => {},
		() => true,
		() => false
	)
}

export function ThemeSwitcher({ className }: { className?: string }) {
	const { setTheme, resolvedTheme } = useThemeTransition()
	const isClient = useIsClient()
	const isDark = isClient && resolvedTheme === "dark"

	return (
		<button
			type="button"
			aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
			onClick={() => setTheme(isDark ? "light" : "dark")}
			className={cn(
				"relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors",
				isDark
					? "border-white/40 bg-white/10"
					: "border-[var(--brand-royal)]/30 bg-[var(--brand-royal)]/10",
				className
			)}
		>
			<span
				className={cn(
					"flex size-5.5 items-center justify-center rounded-full border shadow-xs transition-transform duration-300",
					isDark
						? "translate-x-[1.125rem] border-white bg-white text-[var(--brand-navy)]"
						: "translate-x-0 border-[var(--brand-royal)] bg-[var(--brand-royal)] text-white"
				)}
			>
				{isDark ? (
					<HugeiconsIcon icon={Moon01Icon} className="size-3 text-[var(--brand-navy)]" />
				) : (
					<HugeiconsIcon icon={Sun01Icon} className="size-3 text-white" />
				)}
			</span>
		</button>
	)
}
