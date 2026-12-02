"use client"

import * as React from "react"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import {
	normalizeWitnessEmail,
	SIGNER_ACCOUNT_SEARCH_MIN_LENGTH,
	type SignerAccountMatch,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { cn } from "@/core/lib/utils"

import { useSearchSignerAccountsQuery } from "../api/signer-account-search.hooks"
import type { SignerAccountPick } from "../lib/upload-document-draft"

export type { SignerAccountPick }

/** Debounce before an account search fires (QUA-762: 200–300ms). */
export const SIGNER_ACCOUNT_SEARCH_DEBOUNCE_MS = 250

export const NO_ACCOUNT_ADD_AS_NEW_SIGNER = "No account found, add as new signer"

function accountDisplayName(account: SignerAccountMatch): string {
	return [account.firstName, account.middleName, account.lastName, account.suffix]
		.filter(Boolean)
		.join(" ")
}

/**
 * QUA-762 signer email combobox for the client and ENP upload forms.
 *
 * Typing 3+ characters searches registered accounts (debounced, signed-in only, rate
 * limited server-side). Picking one fills the email and the account's legal-name parts;
 * the card then shows the email read-only with a "Change signer" action. When nothing
 * matches a well-formed email, the uploader can keep it as a new signer, who is invited
 * at that address.
 */
export function SignerAccountEmailField({
	id,
	label = "Email",
	helper = "Search an existing account, or type a new email — we'll invite them to register.",
	value,
	onChange,
	onPickAccount,
	onClearAccount,
	onAddAsNewSigner,
	linked = false,
	pendingInvite = false,
	excludeEmails,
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
	/** Linked signers: "Change signer" clears the email and the names. */
	onClearAccount?: () => void
	/** No match for a well-formed email: keep it as a pending invitee. */
	onAddAsNewSigner?: (email: string) => void
	/** Picked from a registered account: email shows read-only with a change action. */
	linked?: boolean
	/** Kept as a new signer with no account yet. */
	pendingInvite?: boolean
	/** Emails already used on this document (lowercased); shown but not pickable. */
	excludeEmails?: ReadonlyArray<string>
	disabled?: boolean
	error?: string
	anchor?: string
}) {
	const [focused, setFocused] = React.useState(false)
	const [debouncedQuery, setDebouncedQuery] = React.useState("")
	const trimmed = value.trim()

	React.useEffect(() => {
		const timer = window.setTimeout(
			() => setDebouncedQuery(trimmed),
			SIGNER_ACCOUNT_SEARCH_DEBOUNCE_MS
		)
		return () => window.clearTimeout(timer)
	}, [trimmed])

	const searchEnabled =
		!linked && focused && debouncedQuery.length >= SIGNER_ACCOUNT_SEARCH_MIN_LENGTH
	const accountSearch = useSearchSignerAccountsQuery(debouncedQuery, {
		enabled: searchEnabled,
		/** Keep results fresh while the upload modal stays open. */
		staleTime: 0,
		refetchInterval: searchEnabled ? 8_000 : false,
	})
	const accounts = React.useMemo(
		() => accountSearch.data?.accounts?.filter(account => Boolean(account.email?.trim())) ?? [],
		[accountSearch.data]
	)
	const excluded = React.useMemo(
		() => new Set((excludeEmails ?? []).map(email => email.trim().toLowerCase()).filter(Boolean)),
		[excludeEmails]
	)

	const showSuggestions = !linked && focused && trimmed.length > 0
	const waiting = trimmed !== debouncedQuery || accountSearch.isFetching
	const typedEmail = normalizeWitnessEmail(trimmed)
	const exactMatch = typedEmail ? accounts.some(account => account.email === typedEmail) : false
	const canAddAsNew =
		Boolean(onAddAsNewSigner) && Boolean(typedEmail) && !exactMatch && !pendingInvite && !waiting

	function pickAccount(account: SignerAccountMatch) {
		const email = account.email.trim().toLowerCase()
		onChange(email)
		onPickAccount?.({ ...account, email })
		setFocused(false)
	}

	function addAsNew() {
		if (!typedEmail) return
		onAddAsNewSigner?.(typedEmail)
		setFocused(false)
	}

	const describedBy =
		[helper ? `${id}-helper` : null, error ? `${id}-error` : null].filter(Boolean).join(" ") ||
		undefined

	return (
		<div className="relative space-y-1.5" data-guide-field={anchor}>
			<div className="flex flex-wrap items-center gap-2">
				<Label htmlFor={id}>{label}</Label>
				{pendingInvite ? (
					<Badge variant="secondary" data-testid={`${id}-pending-invite`}>
						New — will be invited
					</Badge>
				) : null}
			</div>
			{helper ? (
				<p id={`${id}-helper`} className="text-muted-foreground text-xs">
					{helper}
				</p>
			) : null}
			{linked ? (
				<div className="flex flex-wrap items-center gap-2">
					<Input
						id={id}
						type="email"
						value={value}
						readOnly
						disabled={disabled}
						className="min-w-0 flex-1"
						aria-invalid={error ? true : undefined}
						aria-describedby={describedBy}
					/>
					<Button
						type="button"
						variant="outline"
						className="min-h-11"
						onClick={() => onClearAccount?.()}
						disabled={disabled}
					>
						Change signer
					</Button>
				</div>
			) : (
				<div className="relative">
					<HugeiconsIcon
						icon={Search01Icon}
						className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2"
						aria-hidden
					/>
					<Input
						id={id}
						type="email"
						role="combobox"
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
						aria-describedby={describedBy}
						onChange={event => onChange(event.target.value)}
						onFocus={() => setFocused(true)}
						onBlur={() => {
							// Let option clicks register before closing the list.
							window.setTimeout(() => setFocused(false), 150)
						}}
					/>
				</div>
			)}
			{showSuggestions ? (
				<div
					id={`${id}-suggestions`}
					className={cn(
						"border-border/70 bg-popover absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border shadow-md"
					)}
				>
					{trimmed.length < SIGNER_ACCOUNT_SEARCH_MIN_LENGTH ? (
						<p className="text-muted-foreground px-3 py-3 text-xs">
							Type at least {SIGNER_ACCOUNT_SEARCH_MIN_LENGTH} characters to search accounts.
						</p>
					) : waiting ? (
						<p className="text-muted-foreground px-3 py-3 text-xs">Searching…</p>
					) : accountSearch.isError ? (
						<p className="px-3 py-3 text-xs text-red-700 dark:text-red-300">
							Search failed. You can still type the email.
						</p>
					) : accounts.length === 0 && !canAddAsNew ? (
						<p className="text-muted-foreground px-3 py-3 text-xs">
							{pendingInvite
								? "No account yet. They'll be invited at this email."
								: "No matching account. Type their full email to add them as a new signer."}
						</p>
					) : null}
					{!waiting && !accountSearch.isError && accounts.length > 0 ? (
						<ul
							role="listbox"
							aria-label="Matching accounts"
							className="divide-border/60 divide-y p-1"
						>
							{accounts.map(account => {
								const used = excluded.has(account.email.trim().toLowerCase())
								const name = accountDisplayName(account)
								return (
									<li key={account.email}>
										<button
											type="button"
											role="option"
											aria-selected={false}
											aria-disabled={used || undefined}
											disabled={used}
											className="hover:bg-muted/60 flex min-h-11 w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60"
											onMouseDown={event => event.preventDefault()}
											onClick={() => pickAccount(account)}
										>
											<div className="min-w-0 flex-1">
												{name ? <p className="truncate text-sm font-medium">{name}</p> : null}
												<p className="text-muted-foreground truncate text-xs">{account.email}</p>
											</div>
											{used ? (
												<span className="text-muted-foreground shrink-0 text-xs">
													Already added
												</span>
											) : null}
										</button>
									</li>
								)
							})}
						</ul>
					) : null}
					{trimmed.length >= SIGNER_ACCOUNT_SEARCH_MIN_LENGTH &&
					canAddAsNew &&
					!accountSearch.isError ? (
						<div className="border-border/60 border-t p-1">
							<button
								type="button"
								className="text-primary hover:bg-muted/60 flex min-h-11 w-full items-center rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors"
								onMouseDown={event => event.preventDefault()}
								onClick={addAsNew}
							>
								{NO_ACCOUNT_ADD_AS_NEW_SIGNER}
							</button>
						</div>
					) : null}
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
