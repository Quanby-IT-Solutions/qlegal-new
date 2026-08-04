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

	function toggleTheme() {
		setTheme(isDark ? "light" : "dark")
	}

	return (
		<button
			type="button"
			aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
			aria-pressed={isDark}
			onClick={toggleTheme}
			className={cn(
				"border-border bg-muted text-muted-foreground hover:text-foreground inline-flex size-8 cursor-pointer items-center justify-center rounded-md border transition-colors",
				className
			)}
		>
			{isDark ? (
				<HugeiconsIcon icon={Moon01Icon} className="size-3.5" />
			) : (
				<HugeiconsIcon icon={Sun01Icon} className="size-3.5" />
			)}
		</button>
	)
}
