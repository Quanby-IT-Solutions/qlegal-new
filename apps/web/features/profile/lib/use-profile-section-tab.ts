"use client"

import * as React from "react"
import type { Route } from "next"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import { registerProfileSectionTabTourHandler } from "./profile-section-tab-tour-bridge"
import { DEFAULT_PROFILE_TAB, resolveProfileTab, type ProfileTabId } from "./profile-tabs"

export function useProfileSectionTab(
	allowedTabs: readonly ProfileTabId[],
	options?: { enabled?: boolean }
) {
	const searchParams = useSearchParams()
	const router = useRouter()
	const pathname = usePathname()
	const enabled = options?.enabled ?? true

	const tabParam = searchParams.get("tab")
	const focusParam = searchParams.get("focus")
	const hash = typeof window !== "undefined" ? window.location.hash : ""

	const tab = resolveProfileTab({
		tabParam,
		focusParam,
		hash,
		allowedTabs,
	})

	const replaceParams = React.useCallback(
		(mutate: (params: URLSearchParams) => void) => {
			const params = new URLSearchParams(searchParams.toString())
			mutate(params)
			const qs = params.toString()
			const next = (qs ? `${pathname}?${qs}` : pathname) as Route
			router.replace(next, { scroll: false })
		},
		[pathname, router, searchParams]
	)

	React.useEffect(() => {
		if (!enabled) return
		if (tabParam === tab) return
		// Leave a bare /profile URL alone; Overview is already the default.
		if (!tabParam && tab === DEFAULT_PROFILE_TAB && !focusParam) return
		replaceParams(params => {
			params.set("tab", tab)
		})
	}, [enabled, focusParam, replaceParams, tab, tabParam])

	const setTab = React.useCallback(
		(next: ProfileTabId, opts?: { keepFocus?: boolean }) => {
			replaceParams(params => {
				params.set("tab", next)
				if (!opts?.keepFocus) params.delete("focus")
			})
		},
		[replaceParams]
	)

	React.useEffect(() => {
		return registerProfileSectionTabTourHandler(next => {
			setTab(next, { keepFocus: true })
		})
	}, [setTab])

	return { tab, setTab }
}
