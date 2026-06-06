"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { VerifyDocumentLink } from "@/features/document-verification/components/verify-document-link"

import { useRegistryRefreshNotarizedDocumentMutation } from "../api/registry.hooks"
import type { RegistryAct } from "../lib/fixtures"
import { displayEntryNumber } from "../lib/fixtures"
import { scNotarialActLabel, scNotarizationMode } from "../lib/sc-notarial-act-labels"
import { ProtestProceedingsForm } from "./protest-proceedings-form"
import { RegistryNotarizedPdfCell } from "./registry-notarized-pdf-cell"

interface RegistryExpandPanelProps {
	act: RegistryAct
}

type EnbSignature = RegistryAct["principalEnbSignatures"][number]

function DetailField({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
	return (
		<div className="min-w-0">
			<dt className="text-muted-foreground text-xs">{label}</dt>
			<dd className={`mt-0.5 text-sm break-words ${mono ? "font-mono text-xs" : ""}`}>{value}</dd>
		</div>
	)
}

function formatExecutedAt(iso: string): string {
	const d = new Date(iso)
	if (Number.isNaN(d.getTime())) return iso
	return d.toLocaleString("en-PH", {
		day: "2-digit",
		month: "short",
		year: "numeric",
		hour: "2-digit",
		minute: "2-digit",
	})
}

function EnbSignatureCard({ sig }: { sig: EnbSignature }) {
	const roleLabel = sig.signerRole === "witness" ? "Witness" : "Principal"

	return (
		<article className="bg-muted/30 flex gap-3 rounded-md border p-3">
			{sig.signatureImageData?.startsWith("data:image") ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img
					src={sig.signatureImageData}
					alt={`Signature of ${sig.signerName}`}
					className="border-border bg-background size-16 shrink-0 rounded border object-contain p-1"
				/>
			) : (
				<div className="bg-muted text-muted-foreground flex size-16 shrink-0 items-center justify-center rounded border text-[10px]">
					No image
				</div>
			)}
			<div className="min-w-0 flex-1 space-y-1">
				<p className="text-sm leading-tight font-medium">
					{sig.signerName}
					<span className="text-muted-foreground ml-1.5 text-xs font-normal">{roleLabel}</span>
				</p>
				{sig.signedAt ? (
					<p className="text-muted-foreground text-xs tabular-nums">
						{formatExecutedAt(sig.signedAt)}
					</p>
				) : null}
				{sig.signatureAcknowledgment ? (
					<p className="text-muted-foreground line-clamp-2 text-xs leading-relaxed">
						{sig.signatureAcknowledgment}
					</p>
				) : null}
			</div>
		</article>
	)
}

export function RegistryExpandPanel({ act }: RegistryExpandPanelProps) {
	const documentCode = act.documentCode?.trim() || null
	const refreshDoc = useRegistryRefreshNotarizedDocumentMutation()
	const canLoadFromDc = Boolean(!documentCode && act.projectUuid?.trim())
	const enbSignatures = act.principalEnbSignatures

	async function copyDocumentCode() {
		if (!documentCode) return
		try {
			await navigator.clipboard.writeText(documentCode)
			toast.success("Document code copied")
		} catch {
			toast.error("Could not copy to clipboard")
		}
	}

	async function copyText(label: string, value: string) {
		try {
			await navigator.clipboard.writeText(value)
			toast.success(`${label} copied`)
		} catch {
			toast.error("Could not copy to clipboard")
		}
	}

	return (
		<div className="bg-muted/20 border-t">
			<div className="flex flex-col gap-4 px-4 py-4 sm:px-6">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="min-w-0">
						<p className="font-mono text-sm font-semibold tracking-tight">
							{displayEntryNumber(act)}
						</p>
						<p className="text-muted-foreground mt-0.5 truncate text-sm">{act.documentTitle}</p>
					</div>
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="secondary" className="text-xs font-normal">
							{scNotarialActLabel(act.actType)}
						</Badge>
						{act.sessionMode ? (
							<Badge variant="outline" className="text-xs font-normal">
								{scNotarizationMode(act.sessionMode)}
							</Badge>
						) : null}
						{act.completionStatus === "incomplete" ? (
							<Badge variant="outline" className="text-xs">
								Incomplete
							</Badge>
						) : null}
					</div>
				</div>

				{act.completionStatus === "incomplete" ? (
					<div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
						{act.incompleteReason ? (
							<p>
								<span className="font-medium">Reason:</span> {act.incompleteReason}
							</p>
						) : null}
						{act.incompleteCircumstances ? (
							<p className={act.incompleteReason ? "mt-1" : undefined}>
								<span className="font-medium">Circumstances:</span> {act.incompleteCircumstances}
							</p>
						) : null}
					</div>
				) : null}

				{act.actType === "protest" ? <ProtestProceedingsForm registryActId={act.id} /> : null}

				<div className="grid gap-4 lg:grid-cols-2">
					<section className="bg-card rounded-lg border p-4">
						<h3 className="mb-3 text-sm font-medium">Parties</h3>
						<dl className="space-y-3">
							<div>
								<dt className="text-muted-foreground text-xs">Principals</dt>
								<dd className="mt-1">
									{act.principals.length > 0 ? (
										<ul className="space-y-1.5 text-sm">
											{act.principals.map((p, i) => (
												<li key={i}>
													<span className="font-medium">{p.name}</span>
													{p.role ? (
														<span className="text-muted-foreground ml-1 text-xs">
															({p.role})
														</span>
													) : null}
												</li>
											))}
										</ul>
									) : (
										<p className="text-muted-foreground text-sm">None recorded</p>
									)}
								</dd>
							</div>
							<div>
								<dt className="text-muted-foreground text-xs">Witnesses</dt>
								<dd className="mt-1">
									{act.witnesses.length > 0 ? (
										<ul className="space-y-1 text-sm">
											{act.witnesses.map((w, i) => (
												<li key={i}>{w}</li>
											))}
										</ul>
									) : (
										<p className="text-muted-foreground text-sm">None</p>
									)}
								</dd>
							</div>
						</dl>
					</section>

					<section className="bg-card rounded-lg border p-4">
						<h3 className="mb-3 text-sm font-medium">Register placement</h3>
						<dl className="grid gap-3 sm:grid-cols-2">
							<DetailField label="Book / page" value={act.location} />
							<DetailField label="Date & time" value={formatExecutedAt(act.executedAt)} />
							{act.appointmentPurpose?.trim() ? (
								<DetailField
									label="Purpose of request"
									value={act.appointmentPurpose.trim()}
								/>
							) : null}
						</dl>
					</section>
				</div>

				{enbSignatures.length > 0 ? (
					<section className="bg-card rounded-lg border p-4">
						<div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
							<h3 className="text-sm font-medium">ENB electronic signatures</h3>
							<p className="text-muted-foreground text-xs">Rule §4 · live session</p>
						</div>
						<div className="grid gap-3 sm:grid-cols-2">
							{enbSignatures.map((sig, i) => (
								<EnbSignatureCard key={`${sig.signerName}-${sig.signedAt}-${i}`} sig={sig} />
							))}
						</div>
					</section>
				) : null}

				<section className="bg-card rounded-lg border p-4">
					<h3 className="mb-3 text-sm font-medium">Notarized document</h3>
					<div className="flex flex-col gap-3">
						{documentCode ? (
							<div className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-md border px-3 py-2">
								<span className="text-muted-foreground text-xs">Verification code</span>
								<code className="max-w-full truncate font-mono text-sm">{documentCode}</code>
								<Button
									type="button"
									size="sm"
									variant="ghost"
									className="ms-auto h-7 text-xs"
									onClick={() => void copyDocumentCode()}
								>
									Copy
								</Button>
							</div>
						) : canLoadFromDc ? (
							<Button
								type="button"
								size="sm"
								variant="secondary"
								className="w-fit text-xs"
								disabled={refreshDoc.isPending}
								onClick={() => refreshDoc.mutate(act.id)}
							>
								{refreshDoc.isPending ? "Loading…" : "Load verification code from DocOnChain"}
							</Button>
						) : (
							<p className="text-muted-foreground text-xs">
								No verification code on file yet.
							</p>
						)}
						<div className="flex flex-wrap items-center gap-2 border-t pt-3">
							<RegistryNotarizedPdfCell act={act} />
							<VerifyDocumentLink
								actNumber={act.entryNumber ?? act.registryNo}
								projectUuid={act.projectUuid ?? undefined}
								code={documentCode ?? undefined}
							>
								Verify this document
							</VerifyDocumentLink>
						</div>
					</div>
				</section>

				<section className="bg-card/60 rounded-lg border px-4 py-3">
					<h3 className="text-muted-foreground mb-2 text-xs font-medium">
						Supreme Court registry identifiers
					</h3>
					<dl className="grid gap-3 sm:grid-cols-3">
						<div className="min-w-0">
							<dt className="text-muted-foreground text-xs">NRID</dt>
							<dd className="mt-0.5 flex items-center gap-1">
								<span className="truncate font-mono text-xs" title={act.nrid}>
									{act.nrid}
								</span>
								<Button
									type="button"
									variant="ghost"
									size="sm"
									className="size-7 shrink-0 px-0 text-xs"
									onClick={() => void copyText("NRID", act.nrid)}
								>
									Copy
								</Button>
							</dd>
						</div>
						<DetailField label="Registry entry (NRN)" value={act.nrn} mono />
						<div className="min-w-0">
							<dt className="text-muted-foreground text-xs">Project UUID</dt>
							<dd className="mt-0.5 flex items-center gap-1">
								<span
									className="truncate font-mono text-xs"
									title={act.projectUuid ?? undefined}
								>
									{act.projectUuid ?? "—"}
								</span>
								{act.projectUuid ? (
									<Button
										type="button"
										variant="ghost"
										size="sm"
										className="size-7 shrink-0 px-0 text-xs"
										onClick={() => void copyText("Project UUID", act.projectUuid!)}
									>
										Copy
									</Button>
								) : null}
							</dd>
						</div>
					</dl>
				</section>

				{act.scSync === "failed" && act.scFailureReason ? (
					<div className="bg-destructive/10 border-destructive/20 rounded-lg border p-4">
						<div className="flex flex-wrap items-center gap-2">
							<Badge variant="destructive" className="text-[10px]">
								SC sync failed
							</Badge>
							{act.scFailureTimestamp ? (
								<span className="text-muted-foreground text-xs">
									{formatExecutedAt(act.scFailureTimestamp)}
								</span>
							) : null}
						</div>
						<p className="text-destructive mt-2 text-sm leading-relaxed break-words">
							{act.scFailureReason}
						</p>
					</div>
				) : null}
			</div>
		</div>
	)
}
