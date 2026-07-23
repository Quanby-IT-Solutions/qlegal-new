"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { cn } from "@/core/lib/utils"
import {
	AUTH_UI_QUERY_KEY,
	type AuthUiVariant,
	authUiQueryValue,
	storeAuthUiVariant,
} from "@/features/auth/lib/auth-ui-variant"

const OPTIONS: { id: AuthUiVariant; label: string }[] = [
	{ id: "current", label: "New" },
	{ id: "classic", label: "Classic" },
]

/**
 * Floating control to compare auth layouts. Always sets ?ui=current|classic.
 */
export function AuthUiVariantToggle({ variant }: { variant: AuthUiVariant }) {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()

	const setVariant = React.useCallback(
		(next: AuthUiVariant) => {
			if (next === variant) return
			storeAuthUiVariant(next)
			const params = new URLSearchParams(searchParams.toString())
			params.set(AUTH_UI_QUERY_KEY, authUiQueryValue(next))
			const href = `${pathname}?${params.toString()}` as Route
			router.replace(href, { scroll: false })
		},
		[pathname, router, searchParams, variant]
	)

	return (
		<div
			className="border-border/70 bg-background/95 fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full border p-1 shadow-lg backdrop-blur-md sm:bottom-6"
			role="group"
			aria-label="Auth layout preview"
		>
			<span className="text-muted-foreground px-2 text-[10px] font-medium tracking-wide uppercase">
				Layout
			</span>
			{OPTIONS.map(option => {
				const active = variant === option.id
				return (
					<button
						key={option.id}
						type="button"
						onClick={() => setVariant(option.id)}
						aria-pressed={active}
						className={cn(
							"rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
							active
								? "bg-[#c5a059] text-[#0c1b2a]"
								: "text-muted-foreground hover:text-foreground hover:bg-muted/80"
						)}
					>
						{option.label}
					</button>
				)
			})}
		</div>
	)
}
