"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeft01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ProfessionalDossier } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { cn } from "@/core/lib/utils"
import { useProfessionalQuery } from "@/features/admin/professionals/api/professionals.hooks"
import {
	CannotNotarizeChip,
	CertificateStatusBadge,
	CommissionValidity,
	ProfessionalAvatar,
	ProfessionalRoleBadge,
	ScStatus,
} from "@/features/admin/professionals/components/professional-badges"
import { ProfessionalDocumentCard } from "@/features/admin/professionals/components/professional-document-card"
import {
	cannotNotarizeChip,
	formatManilaDate,
	formatManilaDateTime,
	HISTORY_ACTION_LABEL,
} from "@/features/admin/professionals/lib/professionals-view"
import { readOrpcErrorInfo } from "@/features/enp-commission-certificate/lib/orpc-error-info"

function AuditedNotice() {
	return (
		<div
			role="note"
			className="flex items-start gap-3 rounded-xl border border-sky-500/30 bg-sky-500/10 p-3 text-sm text-sky-900 dark:text-sky-200"
		>
			<HugeiconsIcon icon={ViewIcon} strokeWidth={2} className="mt-0.5 size-4" aria-hidden />
			<div>
				<p className="font-medium">Views of this page are audited.</p>
				<p>Opening it records your name and the time.</p>
			</div>
		</div>
	)
}

function BackToList({ listQuery }: { listQuery: string }) {
	return (
		<Button
			variant="outline"
			size="sm"
			nativeButton={false}
			render={
				<Link href={listQuery ? `/admin/professionals?${listQuery}` : "/admin/professionals"} />
			}
		>
			<HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} aria-hidden />
			Back to list
		</Button>
	)
}

function NotOnFile() {
	return <span className="text-muted-foreground italic">Not on file</span>
}

function joinParts(parts: (string | null | undefined)[]): string | null {
	const present = parts.filter((p): p is string => Boolean(p && p.trim()))
	return present.length ? present.join(" · ") : null
}

/** T-008 design §9: the audited professional dossier. */
export function AdminProfessionalDetailContent({
	userId,
	listQuery,
}: {
	userId: string
	listQuery: string
}) {
	const query = useProfessionalQuery(userId)

	if (query.isPending) {
		return (
			<div className="space-y-4" aria-busy="true">
				<span className="sr-only">Loading professional</span>
				<AuditedNotice />
				<Skeleton className="h-32 w-full rounded-xl" />
				<Skeleton className="h-64 w-full rounded-xl" />
			</div>
		)
	}

	if (query.isError) {
		const { code, data } = readOrpcErrorInfo(query.error)
		const notFound = code === "NOT_FOUND"
		const auditFailed = data?.reason === "audit_failed"
		return (
			<div className="space-y-4">
				<BackToList listQuery={listQuery} />
				<div
					role="alert"
					className="space-y-3 rounded-xl border border-red-500/30 bg-red-500/5 p-4 text-sm text-red-700 dark:text-red-300"
				>
					<p>
						{notFound
							? "This professional wasn't found."
							: auditFailed
								? "We couldn't record this view, so the details aren't shown. Try again."
								: "Couldn't load this professional. Try again."}
					</p>
					{notFound ? null : (
						<Button type="button" size="sm" variant="outline" onClick={() => query.refetch()}>
							Try again
						</Button>
					)}
				</div>
			</div>
		)
	}

	const dossier = query.data
	return <DossierView dossier={dossier} listQuery={listQuery} />
}

function DossierView({ dossier, listQuery }: { dossier: ProfessionalDossier; listQuery: string }) {
	const { identity, credentials } = dossier
	const name = [identity.firstName, identity.middleName, identity.lastName, identity.suffix]
		.filter(part => part && part.trim())
		.join(" ")
	const chip = cannotNotarizeChip(identity.role, identity.notarization, identity.sc.status)
	const synced = formatManilaDate(identity.sc.syncedAt)

	const rows: { term: string; value: React.ReactNode }[] = [
		{ term: "Seal name", value: identity.sealDisplayName },
		{
			term: "Roll No.",
			value: credentials.roll
				? joinParts([credentials.roll.no, formatManilaDate(credentials.roll.date)])
				: null,
		},
		{
			term: "NPN",
			value: credentials.npn ? (
				<span className="inline-flex flex-wrap items-center gap-2">
					<span>
						{credentials.npn.no}
						{credentials.npn.validUntil
							? ` · valid until ${formatManilaDate(credentials.npn.validUntil)}`
							: ""}
					</span>
					{credentials.npn.validity === "expiring" || credentials.npn.validity === "expired" ? (
						<CommissionValidity
							validUntil={credentials.npn.validUntil}
							validity={credentials.npn.validity}
							daysLeft={daysUntil(credentials.npn.validUntil)}
						/>
					) : null}
				</span>
			) : null,
		},
		{
			term: "SC status",
			value: (
				<span className="inline-flex flex-wrap items-center gap-2">
					<ScStatus status={identity.sc.status} syncedAt={null} showSynced={false} />
					{synced ? (
						<span className="text-muted-foreground text-xs">synced {synced} (PHT)</span>
					) : null}
					{identity.sc.adminOverride ? <Badge variant="outline">Admin override</Badge> : null}
				</span>
			),
		},
		{
			term: "PTR",
			value: credentials.ptr
				? joinParts([
						credentials.ptr.no,
						credentials.ptr.location,
						formatManilaDate(credentials.ptr.date),
					])
				: null,
		},
		{
			term: "IBP",
			value: credentials.ibp
				? joinParts([
						credentials.ibp.no,
						credentials.ibp.chapter,
						credentials.ibp.date ? credentials.ibp.date.slice(0, 4) : null,
					])
				: null,
		},
		{
			term: "MCLE",
			value: credentials.mcle
				? joinParts([
						credentials.mcle.no,
						credentials.mcle.period,
						formatManilaDate(credentials.mcle.date),
					])
				: null,
		},
		{
			term: "ULAS",
			value: credentials.ulas
				? joinParts([
						credentials.ulas.compliance,
						credentials.ulas.note,
						formatManilaDate(credentials.ulas.date),
					])
				: null,
		},
		{ term: "Course completed", value: formatManilaDate(credentials.courseCompletedAt) },
		{
			term: "Services",
			value: credentials.servicesProvided.length ? credentials.servicesProvided.join(", ") : null,
		},
	]

	return (
		<div className="space-y-6">
			<AuditedNotice />
			<Card>
				<CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-start sm:justify-between">
					<div className="flex items-start gap-4">
						<ProfessionalAvatar name={name} photoUrl={identity.photoUrl} className="size-16" />
						<div className="space-y-2">
							<h2 className="text-foreground text-lg font-semibold">{name}</h2>
							<div className="flex flex-wrap items-center gap-2">
								<ProfessionalRoleBadge role={identity.role} label={identity.roleLabel} />
								<CertificateStatusBadge status={identity.certificateStatus} />
								<ScStatus status={identity.sc.status} syncedAt={null} showSynced={false} />
								<CannotNotarizeChip text={chip} />
							</div>
							<div className="text-muted-foreground space-y-0.5 text-sm">
								<div>{identity.email}</div>
								{identity.phoneE164 ? <div>{identity.phoneE164}</div> : null}
								{identity.subOrgName ? <div>{identity.subOrgName}</div> : null}
							</div>
						</div>
					</div>
					<BackToList listQuery={listQuery} />
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Credentials</CardTitle>
				</CardHeader>
				<CardContent>
					<dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[12rem_1fr]">
						{rows.map(row => (
							<React.Fragment key={row.term}>
								<dt className="text-muted-foreground">{row.term}</dt>
								<dd className="text-foreground">{row.value ?? <NotOnFile />}</dd>
							</React.Fragment>
						))}
					</dl>
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Certificate history</CardTitle>
				</CardHeader>
				<CardContent>
					{dossier.history.length === 0 ? (
						<p className="text-muted-foreground text-sm">No certificate activity yet.</p>
					) : (
						<ol className="space-y-4">
							{dossier.history.map((entry, i) => (
								<li key={`${entry.action}-${entry.at}-${i}`} className="flex gap-3">
									<span
										aria-hidden
										className={cn(
											"mt-1.5 size-2 shrink-0 rounded-full",
											entry.action === "approved" || entry.action === "reapproved"
												? "bg-emerald-600 dark:bg-emerald-400"
												: entry.action === "submitted"
													? "bg-primary"
													: "bg-red-600 dark:bg-red-400"
										)}
									/>
									<div className="space-y-1 text-sm">
										<p className="text-foreground font-medium">
											{HISTORY_ACTION_LABEL[entry.action]}
										</p>
										<p className="text-muted-foreground text-xs">
											{formatManilaDateTime(entry.at)} (PHT) ·{" "}
											{entry.actor.kind === "staff"
												? `${entry.actor.name} · ${entry.actor.roleLabel}`
												: entry.actor.kind === "professional"
													? "by the professional"
													: "by an unknown user"}
										</p>
										{entry.reason && (entry.action === "rejected" || entry.action === "revoked") ? (
											<blockquote className="bg-muted/50 rounded-lg border-l-2 px-3 py-2 text-sm">
												{entry.reason}
											</blockquote>
										) : null}
									</div>
								</li>
							))}
						</ol>
					)}
					{dossier.historyComplete ? null : (
						<p className="text-muted-foreground mt-4 text-xs">
							Earlier history wasn&apos;t recorded.
						</p>
					)}
				</CardContent>
			</Card>

			<Card>
				<CardHeader>
					<CardTitle>Documents</CardTitle>
				</CardHeader>
				<CardContent>
					<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
						{dossier.documents.map(doc => (
							<ProfessionalDocumentCard
								key={doc.slot}
								userId={identity.userId}
								slot={doc.slot}
								files={doc.files}
							/>
						))}
					</div>
				</CardContent>
			</Card>
		</div>
	)
}

function daysUntil(date: string | null): number | null {
	if (!date) return null
	const end = new Date(`${date.slice(0, 10)}T23:59:59+08:00`).getTime()
	const diff = Math.ceil((end - Date.now()) / 86_400_000)
	return diff >= 0 ? diff : null
}
