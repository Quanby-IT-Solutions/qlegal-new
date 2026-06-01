"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from "@/core/components/ui/table"

import { SC_SYNC_LABELS, type RegistryAct, type SCSyncStatus } from "../lib/fixtures"
import { formatScEntryNo } from "../lib/sc-entry-number"
import { scNotarialActLabel } from "../lib/sc-notarial-act-labels"
import { RegistryExpandPanel } from "./registry-expand-panel"
import { RegistryNotarizedPdfCell } from "./registry-notarized-pdf-cell"
import { ScSyncButton } from "./sc-sync-button"

interface RegistryTableProps {
	acts: RegistryAct[]
	runSync: (id: string) => Promise<void>
	/** Shown when `acts` is empty (e.g. no rows yet vs filters excluded everything). */
	emptyMessage?: string
}

const SC_VARIANT: Record<SCSyncStatus, "default" | "secondary" | "destructive" | "outline"> = {
	synced: "default",
	pending: "outline",
	failed: "destructive",
	not_started: "secondary",
}

export function RegistryTable({ acts, runSync, emptyMessage }: RegistryTableProps) {
	const [expandedId, setExpandedId] = React.useState<string | null>(null)

	if (acts.length === 0) {
		return (
			<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
				{emptyMessage ?? "No registry acts match your filters."}
			</div>
		)
	}

	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="w-8" />
					<TableHead>Entry no.</TableHead>
					<TableHead>Date</TableHead>
					<TableHead>Document</TableHead>
					<TableHead>Notarial act</TableHead>
					<TableHead className="text-right">Fee</TableHead>
					<TableHead>SC Sync</TableHead>
					<TableHead>NRID</TableHead>
					<TableHead className="min-w-[8rem]">Project UUID</TableHead>
					<TableHead className="min-w-[11rem]">Notarized PDF</TableHead>
					<TableHead className="w-24">Sync</TableHead>
				</TableRow>
			</TableHeader>
			<TableBody>
				{acts.map(act => (
					<React.Fragment key={act.id}>
						<TableRow
							className="cursor-pointer"
							onClick={() => setExpandedId(expandedId === act.id ? null : act.id)}
						>
							<TableCell className="text-muted-foreground text-xs">
								{expandedId === act.id ? "▾" : "▸"}
							</TableCell>
							<TableCell className="font-mono text-xs">
								<span title={act.registryNo}>{formatScEntryNo(act)}</span>
							</TableCell>
							<TableCell>{act.date}</TableCell>
							<TableCell className="max-w-48 truncate">{act.documentTitle}</TableCell>
							<TableCell className="text-xs">{scNotarialActLabel(act.actType)}</TableCell>
							<TableCell className="text-right tabular-nums">₱{act.fee.toLocaleString()}</TableCell>
							<TableCell>
								<Badge variant={SC_VARIANT[act.scSync]} className="text-[10px]">
									{SC_SYNC_LABELS[act.scSync]}
								</Badge>
							</TableCell>
							<TableCell className="text-xs">{act.nrid}</TableCell>
							<TableCell className="max-w-40 font-mono text-xs break-all">
								{act.projectUuid ?? "—"}
							</TableCell>
							<TableCell
								onClick={e => e.stopPropagation()}
								className="min-w-[9.5rem] align-top whitespace-normal"
							>
								<RegistryNotarizedPdfCell act={act} />
							</TableCell>
							<TableCell onClick={e => e.stopPropagation()}>
								<ScSyncButton act={act} runSync={runSync} />
							</TableCell>
						</TableRow>
						{expandedId === act.id && (
							<TableRow className="hover:bg-transparent">
								<TableCell colSpan={11} className="bg-muted/30 p-0 whitespace-normal">
									<RegistryExpandPanel act={act} />
								</TableCell>
							</TableRow>
						)}
					</React.Fragment>
				))}
			</TableBody>
		</Table>
	)
}
