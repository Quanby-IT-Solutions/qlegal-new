"use client"

import * as React from "react"
import { usePathname, useSearchParams } from "next/navigation"

import { consumePostLoginRedirect } from "@/features/auth/lib/post-login-redirect"

import {
	parsePublicProfileIntent,
	stripPublicProfileIntentParams,
	type PublicProfileIntent,
	type PublicProfileOffers,
} from "../lib/public-profile-links"

interface PublicProfileIntentValue {
	/** What to reopen after sign-in, once. `null` when there is nothing (or it was consumed). */
	intent: PublicProfileIntent | null
	/** Call when the action has been carried out so it cannot run again. */
	consumeIntent: () => void
}

const PublicProfileIntentContext = React.createContext<PublicProfileIntentValue>({
	intent: null,
	consumeIntent: () => undefined,
})

export function usePublicProfileIntent(): PublicProfileIntentValue {
	return React.useContext(PublicProfileIntentContext)
}

/**
 * Reads `?action=message|book` (with `purpose` and `slot`) the first time the page renders, keeps
 * it in state, and strips it from the URL straight away, so a refresh or back-navigation can never
 * reopen it. The action is dropped (and only the URL cleaned) when:
 *
 * - the viewer is signed out (sign-in was cancelled or expired: no loop back to login);
 * - the viewer owns this page (nobody messages or books themselves);
 * - the values are unknown or malformed.
 *
 * A plain `?purpose=` link has no `action` and is left alone: it only picks the first tab.
 */
export function PublicProfileIntentProvider({
	offers,
	isLoggedIn,
	isOwner,
	children,
}: {
	offers: PublicProfileOffers
	isLoggedIn: boolean
	isOwner: boolean
	children: React.ReactNode
}) {
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const [intent, setIntent] = React.useState<PublicProfileIntent | null>(null)
	const ranRef = React.useRef(false)

	React.useEffect(() => {
		if (ranRef.current) return
		if (!searchParams.has("action") && !searchParams.has("slot")) return
		ranRef.current = true

		const parsed = parsePublicProfileIntent(searchParams, offers)
		if (parsed && isLoggedIn && !isOwner) {
			setIntent(parsed)
			// The sign-in that brought them here has landed; the next login should go elsewhere.
			consumePostLoginRedirect()
		}

		// Only the address bar changes. A router navigation would re-request the page from the server
		// right as the chat or dialog opens, for a param nothing on the server reads.
		const query = stripPublicProfileIntentParams(searchParams.toString())
		// The hash (e.g. #booking) is not a query param and must survive the cleanup.
		const path = query ? `${pathname}?${query}` : pathname
		window.history.replaceState(null, "", `${path}${window.location.hash}`)
	}, [isLoggedIn, isOwner, offers, pathname, searchParams])

	const consumeIntent = React.useCallback(() => setIntent(null), [])
	const value = React.useMemo(() => ({ intent, consumeIntent }), [intent, consumeIntent])

	return (
		<PublicProfileIntentContext.Provider value={value}>
			{children}
		</PublicProfileIntentContext.Provider>
	)
}
