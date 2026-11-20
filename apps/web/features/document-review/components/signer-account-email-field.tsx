"use client"

import * as React from "react"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DmPeer } from "@repo/contracts"

import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"
import { useSearchDmPeersQuery } from "@/features/messages/api/messages.hooks"

export type SignerAccountPick = {
	email: string
	name: string
}

/**
 * QChat-style account search for ENP on-behalf party emails.
 * Existing members appear as suggestions; any email can still be typed for invitees who
 * are not registered yet. Results refresh while the field is open so a newly created
 * account becomes searchable without reloading the page.
 */
export function SignerAccountEmailField({
	id,
	label = "Email",
	helper = "Search an existing account, or type a new email — we'll invite them to register.",
	value,
	onChange,
	onPickAccount,
	disabled,
	error,
	anchor,
}: {
	id: string
	label?: string
	helper?: string
	value: string
	onChange: (email: string) => void
	onPickAccount?: (account: SignerAccountPick) => void
	disabled?: boolean
	error?: string
	anchor?: string
}) {
	const [focused, setFocused] = React.useState(false)
	const [debouncedQuery, setDebouncedQuery] = React.useState("")
	const trimmed = value.trim()

	React.useEffect(() => {
		const timer = window.setTimeout(() => setDebouncedQuery(trimmed), 200)
		return () => window.clearTimeout(timer)
	}, [trimmed])

	const searchEnabled = focused && debouncedQuery.length >= 2
	const peerSearch = useSearchDmPeersQuery(debouncedQuery, {
		enabled: searchEnabled,
		/** Keep results fresh while the upload modal stays open. */
		staleTime: 0,
		refetchInterval: searchEnabled ? 8_000 : false,
	})
	const peers = React.useMemo(() => {
		const rows = (peerSearch.data as DmPeer[] | undefined) ?? []
		return rows.filter((peer): peer is DmPeer & { email: string } => Boolean(peer.email?.trim()))
	}, [peerSearch.data])

	const showSuggestions = focused && trimmed.length >= 2
	const waiting = trimmed !== debouncedQuery || peerSearch.isFetching

	function pickPeer(peer: DmPeer & { email: string }) {
		const email = peer.email.trim()
		onChange(email)
		onPickAccount?.({ email, name: peer.name.trim() })
		setFocused(false)
	}

	return (
		<div className="relative space-y-1.5" data-guide-field={anchor}>
			<Label htmlFor={id}>{label}</Label>
			{helper ? (
				<p id={`${id}-helper`} className="text-muted-foreground text-xs">
					{helper}
				</p>
			) : null}
			<div className="relative">
				<HugeiconsIcon
					icon={Search01Icon}
					className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
					aria-hidden
				/>
				<Input
					id={id}
					type="email"
					autoComplete="off"
					spellCheck={false}
					value={value}
					disabled={disabled}
					placeholder="Search name or email…"
					className="pl-8"
					aria-invalid={error ? true : undefined}
					aria-autocomplete="list"
					aria-expanded={showSuggestions}
					aria-controls={`${id}-suggestions`}
					aria-describedby={
						[helper ? `${id}-helper` : null, error ? `${id}-error` : null]
							.filter(Boolean)
							.join(" ") || undefined
					}
					onChange={event => onChange(event.target.value)}
					onFocus={() => setFocused(true)}
					onBlur={() => {
						// Let option clicks register before closing the list.
						window.setTimeout(() => setFocused(false), 150)
					}}
				/>
			</div>
			{showSuggestions ? (
				<div
					id={`${id}-suggestions`}
					role="listbox"
					aria-label="Matching accounts"
					className={cn(
						"border-border/70 bg-popover absolute z-20 mt-1 max-h-48 w-full overflow-y-auto rounded-xl border shadow-md"
					)}
				>
					{trimmed.length > 0 && trimmed.length < 2 ? (
						<p className="text-muted-foreground px-3 py-3 text-xs">
							Type at least 2 characters to search accounts.
						</p>
					) : waiting ? (
						<p className="text-muted-foreground px-3 py-3 text-xs">Searching…</p>
					) : peerSearch.isError ? (
						<p className="px-3 py-3 text-xs text-red-700 dark:text-red-300">
							Search failed. You can still type the email.
						</p>
					) : peers.length === 0 ? (
						<p className="text-muted-foreground px-3 py-3 text-xs">
							No matching account. Keep this email — they can register when invited.
						</p>
					) : (
						<ul className="divide-border/60 divide-y p-1">
							{peers.map(peer => (
								<li key={peer.id}>
									<button
										type="button"
										role="option"
										aria-selected={false}
										className="hover:bg-muted/60 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors"
										onMouseDown={event => event.preventDefault()}
										onClick={() => pickPeer(peer)}
									>
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">{peer.name}</p>
											<p className="text-muted-foreground truncate text-xs">{peer.email}</p>
										</div>
									</button>
								</li>
							))}
						</ul>
					)}
				</div>
			) : null}
			{error ? (
				<p id={`${id}-error`} className="text-destructive text-xs" role="alert">
					{error}
				</p>
			) : null}
		</div>
	)
}
