"use client"

import * as React from "react"
import { HugeiconsIcon } from "@hugeicons/react"

import type { DocumentAccessHistoryEntry } from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"

import { fetchDocumentHistory } from "../lib/document-access-client"
import { formatChannelLabel, formatManilaDateTime, formatRoleLabel } from "../lib/format"
import { historyActionIcon, historyActionLabel } from "../lib/history-events"
import { accessTypeLabel } from "./qsign-identity-fields"

type HistoryFilter = "all" | "signing" | "access"

const FILTERS: { value: HistoryFilter; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "signing", label: "Signing" },
	{ value: "access", label: "Access" },
]

interface QsignHistoryTabProps {
	code: string
	token: string | null
	onAccessError: (error: unknown) => string
}

/** Full audit trail: the signing ceremony plus every open, view and password attempt. */
export function QsignHistoryTab({ code, token, onAccessError }: QsignHistoryTabProps) {
	const [entries, setEntries] = React.useState<DocumentAccessHistoryEntry[] | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [filter, setFilter] = React.useState<HistoryFilter>("all")

	React.useEffect(() => {
		let cancelled = false
		void fetchDocumentHistory(code, token).then(
			result => {
				if (!cancelled) setEntries(result.entries)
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

	const visible = React.useMemo(
		() => (entries ?? []).filter(entry => filter === "all" || entry.kind === filter),
		[entries, filter]
	)

	if (error) {
		return (
			<Alert variant="destructive">
				<AlertDescription>{error}</AlertDescription>
			</Alert>
		)
	}

	if (!entries) return <Skeleton className="h-64 w-full rounded-xl" />

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter history">
				{FILTERS.map(option => (
					<Button
						key={option.value}
						type="button"
						size="sm"
						variant={filter === option.value ? "secondary" : "ghost"}
						aria-pressed={filter === option.value}
						onClick={() => setFilter(option.value)}
					>
						{option.label}
					</Button>
				))}
				<span className="text-muted-foreground ml-auto text-xs">
					{visible.length} {visible.length === 1 ? "event" : "events"} · newest first · times in PHT
				</span>
			</div>
			<div className="overflow-x-auto rounded-xl border">
				<Table>
					<TableHeader>
						<TableRow>
							<TableHead>Action</TableHead>
							<TableHead>User</TableHead>
							<TableHead>Role</TableHead>
							<TableHead>IP address</TableHead>
							<TableHead>Location</TableHead>
							<TableHead>Time</TableHead>
						</TableRow>
					</TableHeader>
					<TableBody>
						{visible.length === 0 ? (
							<TableRow>
								<TableCell colSpan={6} className="text-muted-foreground py-8 text-center">
									No events yet.
								</TableCell>
							</TableRow>
						) : (
							visible.map(entry => <HistoryRow key={entry.id} entry={entry} />)
						)}
					</TableBody>
				</Table>
			</div>
		</div>
	)
}

function HistoryRow({ entry }: { entry: DocumentAccessHistoryEntry }) {
	const channel = formatChannelLabel(entry.channel)
	const failed = entry.action === "password_failed"
	const actorName =
		entry.actor.name ??
		(entry.actor.kind === "guest" ? "Guest" : entry.actor.kind === "system" ? "System" : "—")

	return (
		<TableRow title={entry.userAgent ?? undefined}>
			<TableCell className="align-top">
				<div className="flex flex-col gap-1">
					<span
						className={
							failed
								? "text-destructive flex items-center gap-1.5 font-medium"
								: "flex items-center gap-1.5 font-medium"
						}
					>
						<HugeiconsIcon
							icon={historyActionIcon(entry.action)}
							className="size-4 shrink-0"
							strokeWidth={2}
							aria-hidden
						/>
						{historyActionLabel(entry.action, entry.label)}
					</span>
					{entry.detail ? (
						<span className="text-muted-foreground text-xs whitespace-pre-line">{entry.detail}</span>
					) : null}
					<div className="flex flex-wrap gap-1">
						<Badge variant="outline">{entry.kind === "signing" ? "Signing" : "Access"}</Badge>
						{channel ? <Badge variant="secondary">{channel}</Badge> : null}
					</div>
				</div>
			</TableCell>
			<TableCell className="align-top">
				<span className="block">{actorName}</span>
				{entry.actor.email ? (
					<span className="text-muted-foreground block text-xs">{entry.actor.email}</span>
				) : null}
				{entry.identity ? <DeclaredIdentity entry={entry} /> : null}
			</TableCell>
			<TableCell className="align-top">
				{/* A password or email-code viewer without an account shows what they declared. */}
				{entry.actor.kind === "guest" && entry.identity
					? accessTypeLabel(entry.identity.type)
					: formatRoleLabel(entry.actor.role ?? (entry.actor.kind === "guest" ? "guest" : null))}
			</TableCell>
			<TableCell className="align-top font-mono text-xs">{entry.ipAddress ?? "—"}</TableCell>
			<TableCell className="align-top">{entry.location ?? "—"}</TableCell>
			<TableCell className="align-top whitespace-nowrap">
				{formatManilaDateTime(entry.at)}
			</TableCell>
		</TableRow>
	)
}

/**
 * The "Verify Your Identity" declaration made before the password or email code: access
 * type, organization or agency, the declared name and email when they differ from the
 * account shown above, the confirmation time and the verification session.
 */
function DeclaredIdentity({ entry }: { entry: DocumentAccessHistoryEntry }) {
	const identity = entry.identity
	if (!identity) return null
	const sameName = identity.fullName === entry.actor.name
	const sameEmail = identity.email.toLowerCase() === entry.actor.email?.toLowerCase()
	return (
		<span className="text-muted-foreground mt-1 block text-xs">
			<span className="block">
				Declared: {accessTypeLabel(identity.type)}
				{identity.organizationName ? ` · ${identity.organizationName}` : ""}
			</span>
			{!sameName || !sameEmail ? (
				<span className="block">
					{[sameName ? null : identity.fullName, sameEmail ? null : identity.email]
						.filter(Boolean)
						.join(" · ")}
				</span>
			) : null}
			<span className="block">Confirmed accurate {formatManilaDateTime(identity.confirmedAt)}</span>
			{entry.verificationSessionId ? (
				<span className="block font-mono">{entry.verificationSessionId}</span>
			) : null}
		</span>
	)
}
