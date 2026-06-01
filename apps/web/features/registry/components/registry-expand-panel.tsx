"use client"

import * as React from "react"
import { toast } from "sonner"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"

import { VerifyDocumentLink } from "@/features/document-verification/components/verify-document-link"

import { useRegistryRefreshNotarizedDocumentMutation } from "../api/registry.hooks"
import type { RegistryAct } from "../lib/fixtures"
import { RegistryNotarizedPdfCell } from "./registry-notarized-pdf-cell"

interface RegistryExpandPanelProps {
	act: RegistryAct
}

function Section({
	title,
	children,
	className,
}: {
	title: string
	children: React.ReactNode
	className?: string
}) {
	return (
		<section className={className}>
			<h4 className="text-muted-foreground mb-2 text-xs font-semibold tracking-wide uppercase">
				{title}
			</h4>
			{children}
		</section>
	)
}

export function RegistryExpandPanel({ act }: RegistryExpandPanelProps) {
	const documentCode = act.documentCode?.trim() || null
	const refreshDoc = useRegistryRefreshNotarizedDocumentMutation()
	const canLoadFromDc = Boolean(!documentCode && act.projectUuid?.trim())

	async function copyDocumentCode() {
		if (!documentCode) return
		try {
			await navigator.clipboard.writeText(documentCode)
			toast.success("Document code copied")
		} catch {
			toast.error("Could not copy to clipboard")
		}
	}

	return (
		<div className="space-y-4 px-4 py-4 sm:px-6">
			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
				<Section title="Principals">
					{act.principals.length > 0 ? (
						<ul className="space-y-1 text-sm">
							{act.principals.map((p, i) => (
								<li key={i}>
									{p.name}{" "}
									<span className="text-muted-foreground text-xs">({p.role})</span>
								</li>
							))}
						</ul>
					) : (
						<p className="text-muted-foreground text-sm">None</p>
					)}
				</Section>

				<Section title="Witnesses">
					{act.witnesses.length > 0 ? (
						<ul className="space-y-1 text-sm">
							{act.witnesses.map((w, i) => (
								<li key={i}>{w}</li>
							))}
						</ul>
					) : (
						<p className="text-muted-foreground text-sm">None</p>
					)}
				</Section>

				<Section title="Fee">
					<p className="text-sm tabular-nums">₱{act.fee.toLocaleString()}</p>
				</Section>

				<Section title="Book / Page">
					<p className="text-sm">{act.location}</p>
				</Section>
			</div>

			<div className="bg-card space-y-3 rounded-lg border p-4">
				<Section title="Notarized PDF">
					{documentCode ? (
						<div className="mb-3 flex flex-wrap items-center gap-2">
							<span className="text-muted-foreground text-xs">Verification code</span>
							<code className="bg-muted max-w-full truncate rounded px-2 py-1 font-mono text-sm">
								{documentCode}
							</code>
							<Button
								type="button"
								size="sm"
								variant="outline"
								onClick={() => void copyDocumentCode()}
							>
								Copy
							</Button>
						</div>
					) : canLoadFromDc ? (
						<div className="mb-3">
							<Button
								type="button"
								size="sm"
								variant="secondary"
								disabled={refreshDoc.isPending}
								onClick={() => refreshDoc.mutate(act.id)}
							>
								{refreshDoc.isPending ? "Loading…" : "Load verification code from DocOnChain"}
							</Button>
						</div>
					) : null}
					<div className="flex flex-wrap items-center gap-2">
						<RegistryNotarizedPdfCell act={act} />
						<VerifyDocumentLink
							actNumber={act.registryNo}
							projectUuid={act.projectUuid ?? undefined}
							code={documentCode ?? undefined}
						>
							Verify this document
						</VerifyDocumentLink>
					</div>
				</Section>
			</div>

			<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
				<Section title="Supreme Court ref (NRID)">
					<p className="text-sm break-words">
						{act.nrid} · Registry entry {act.nrn}
					</p>
				</Section>
				<Section title="Project UUID">
					<p className="font-mono text-sm break-all">{act.projectUuid ?? "—"}</p>
				</Section>
			</div>

			{act.scSync === "failed" && act.scFailureReason && (
				<div className="bg-destructive/10 rounded-lg border border-destructive/20 p-4">
					<div className="flex flex-wrap items-center gap-2">
						<Badge variant="destructive" className="text-[10px]">
							SC Sync Failed
						</Badge>
						{act.scFailureTimestamp && (
							<span className="text-muted-foreground text-xs">
								{new Date(act.scFailureTimestamp).toLocaleString()}
							</span>
						)}
					</div>
					<p className="text-destructive mt-2 text-sm leading-relaxed break-words">
						{act.scFailureReason}
					</p>
				</div>
			)}
		</div>
	)
}
