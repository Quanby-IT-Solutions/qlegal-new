"use client"

import * as React from "react"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import { checkNotarialRequestEntry } from "../api/notarial-requests.hooks"
import type { EntryMatchState } from "../lib/ctc-notarial-request-form"

const DEBOUNCE_MS = 700

/**
 * Checks the typed ENB entry number against the chosen ENP's book after the client stops
 * typing. The answer is matched / not matched only.
 */
export function useEntryMatch(
	enpUserId: string,
	entryNumber: string,
	check: typeof checkNotarialRequestEntry = checkNotarialRequestEntry
): { state: EntryMatchState; error: string | null } {
	const [state, setState] = React.useState<EntryMatchState>("idle")
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		const typed = entryNumber.trim()
		if (!enpUserId || !typed) {
			setState("idle")
			setError(null)
			return
		}
		let cancelled = false
		setState("checking")
		setError(null)
		const timer = setTimeout(() => {
			check({ enpUserId, entryNumber: typed })
				.then(result => {
					if (!cancelled) setState(result.matched ? "matched" : "not_matched")
				})
				.catch((e: unknown) => {
					if (cancelled) return
					setState("error")
					setError(getOrpcMutationErrorMessage(e, "Could not check the entry number."))
				})
		}, DEBOUNCE_MS)
		return () => {
			cancelled = true
			clearTimeout(timer)
		}
	}, [enpUserId, entryNumber, check])

	return { state, error }
}

const COPY: Record<EntryMatchState, string> = {
	idle: "Choose the ENP and type the entry number to check it.",
	checking: "Checking the ENP's notarial book…",
	matched: "Matched: this entry is in the chosen ENP's notarial book.",
	not_matched: "Not matched: check the entry number and the ENP, then try again.",
	error: "Could not check the entry number.",
}

export function EntryMatchIndicator({
	state,
	error,
}: {
	state: EntryMatchState
	error?: string | null
}) {
	return (
		<p
			role="status"
			aria-live="polite"
			data-testid="entry-match-indicator"
			data-state={state}
			className={cn(
				"rounded-md border px-2.5 py-1.5 text-xs",
				state === "matched" &&
					"border-green-600/40 bg-green-50 text-green-800 dark:bg-green-950/40 dark:text-green-300",
				state === "not_matched" && "border-destructive/40 bg-destructive/5 text-destructive",
				state === "error" && "border-amber-500/40 bg-amber-50 text-amber-800 dark:bg-amber-950/40",
				(state === "idle" || state === "checking") && "text-muted-foreground"
			)}
		>
			{state === "error" && error ? error : COPY[state]}
		</p>
	)
}
