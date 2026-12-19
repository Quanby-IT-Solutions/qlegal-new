"use client"

import { usePathname } from "next/navigation"

import { isNotarioPh } from "@/core/brand/brand"
import { NotieSupportWidget } from "@/features/home/chatbot/components/notie-support-widget"

const HIDDEN_PREFIXES = [
	"/admin",
	"/accounting",
	"/sales",
	"/warehouse",
	"/compliance",
	"/maintenance",
	"/unsupported-browser",
	"/ien-session/sign",
] as const

const HIDDEN_PATH_SEGMENTS = ["enb-sign", "ien-sign", "qsign-sign", "qsign-plot"] as const

/**
 * Show Notie on every public, auth, client, and ENP page, while keeping it out of
 * internal staff portals, maintenance notices, and live video / document signing screens.
 */
export function shouldShowNotieOnPathname(pathname: string | null | undefined): boolean {
	if (!pathname) return true
	const normalized = pathname.endsWith("/") && pathname.length > 1 ? pathname.slice(0, -1) : pathname

	for (const prefix of HIDDEN_PREFIXES) {
		if (normalized === prefix || normalized.startsWith(`${prefix}/`)) {
			return false
		}
	}

	if (normalized.endsWith("/meeting") || normalized.includes("/meeting/")) {
		return false
	}

	for (const segment of HIDDEN_PATH_SEGMENTS) {
		if (normalized.includes(`/${segment}`)) {
			return false
		}
	}

	return true
}

export function GlobalNotieWidget() {
	const pathname = usePathname()
	if (!isNotarioPh || !shouldShowNotieOnPathname(pathname)) return null

	const isHome = pathname === "/"
	return (
		<NotieSupportWidget
			initialShowGreeting={isHome}
			className={isHome ? undefined : "max-md:bottom-20"}
		/>
	)
}
