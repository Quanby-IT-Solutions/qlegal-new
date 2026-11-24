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
				"relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-amber-400 focus-visible:ring-offset-2 focus-visible:outline-none motion-reduce:transition-none",
				isDark ? "border-slate-500 bg-slate-800" : "border-amber-300 bg-amber-100/70",
				className
			)}
		>
			<span
				className={cn(
					"flex size-5.5 items-center justify-center rounded-full border shadow-xs transition-transform duration-300 motion-reduce:transition-none",
					isDark
						? "translate-x-[1.125rem] border-slate-400 bg-slate-600"
						: "translate-x-0 border-amber-300 bg-amber-50"
				)}
			>
				{isDark ? (
					<HugeiconsIcon icon={Moon01Icon} className="size-3 text-slate-100" aria-hidden />
				) : (
					<HugeiconsIcon icon={Sun01Icon} className="size-3 text-amber-600" aria-hidden />
				)}
			</span>
		</button>
	)
}
