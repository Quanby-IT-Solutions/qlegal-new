"use client"

import type { JSX } from "react"
import dynamic from "next/dynamic"

const ThemeSwitcher = dynamic(
	() => import("@/core/components/mode-toggle").then(mod => mod.ThemeSwitcher),
	{ ssr: false, loading: () => <div className="size-9" aria-hidden /> }
)

export function ThemeSwitcherLoader(): JSX.Element {
	return <ThemeSwitcher />
}
