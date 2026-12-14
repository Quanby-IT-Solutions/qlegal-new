"use client"

import * as React from "react"
import { CheckmarkCircle02Icon, Clock01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentAccessUser } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Skeleton } from "@/core/components/ui/skeleton"

import { fetchDocumentUsers } from "../lib/document-access-client"
import { formatManilaDateTime, formatRoleLabel } from "../lib/format"

interface QsignUsersTabProps {
	code: string
	token: string | null
	onAccessError: (error: unknown) => string
}

const ROLE_ORDER: Record<DocumentAccessUser["role"], number> = { principal: 0, witness: 1, enp: 2 }

/** Everyone on the document: principals, witnesses and the notary who sealed it. */
export function QsignUsersTab({ code, token, onAccessError }: QsignUsersTabProps) {
	const [users, setUsers] = React.useState<DocumentAccessUser[] | null>(null)
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		let cancelled = false
		void fetchDocumentUsers(code, token).then(
			result => {
				if (!cancelled) {
					setUsers([...result.users].sort((a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role]))
				}
			},
			e => {
				if (!cancelled) setError(onAccessError(e))
			}
		)
		return () => {
			cancelled = true
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [code, token])

	if (error) {
		return (
			<Alert variant="destructive">
				<AlertDescription>{error}</AlertDescription>
			</Alert>
		)
	}

	if (!users) return <Skeleton className="h-48 w-full rounded-xl" />

	if (users.length === 0) {
		return <p className="text-muted-foreground py-8 text-center text-sm">No signers on record.</p>
	}

	return (
		<ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
			{users.map((user, index) => (
				<li
					key={`${user.role}:${user.email ?? user.name}:${index}`}
					className="bg-card flex flex-col gap-2 rounded-xl border p-4"
				>
					<div className="flex items-start justify-between gap-2">
						<div className="min-w-0">
							<p className="truncate font-medium" title={user.name}>
								{user.name}
							</p>
							{user.email ? (
								<p className="text-muted-foreground truncate text-xs" title={user.email}>
									{user.email}
								</p>
							) : null}
						</div>
						<Badge variant={user.role === "enp" ? "default" : "secondary"}>
							{formatRoleLabel(user.role)}
						</Badge>
					</div>
					{user.role === "enp" && (user.rollNumber || user.commissionNumber) ? (
						<p className="text-muted-foreground text-xs">
							{[
								user.rollNumber ? `Roll No. ${user.rollNumber}` : null,
								user.commissionNumber ? `Commission ${user.commissionNumber}` : null,
							]
								.filter(Boolean)
								.join(" · ")}
						</p>
					) : null}
					<p
						className={
							user.signed
								? "flex items-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400"
								: "text-muted-foreground flex items-center gap-1.5 text-xs"
						}
					>
						<HugeiconsIcon
							icon={user.signed ? CheckmarkCircle02Icon : Clock01Icon}
							strokeWidth={2}
							className="size-3.5"
						/>
						{user.signed
							? user.signedAt
								? `Signed ${formatManilaDateTime(user.signedAt)}`
								: "Signed"
							: "No signature recorded"}
					</p>
				</li>
			))}
		</ul>
	)
}
