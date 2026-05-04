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

import {
	ACT_TYPE_LABELS,
	DC_STATUS_LABELS,
	SC_SYNC_LABELS,
	type DCStatus,
	type RegistryAct,
	type SCSyncStatus,
} from "../lib/fixtures"
import { RegistryExpandPanel } from "./registry-expand-panel"
import { ScSyncButton } from "./sc-sync-button"

interface RegistryTableProps {
	acts: RegistryAct[]
	onSyncAct: (id: string) => void
	onRefetchDC: (id: string) => void
}

const DC_VARIANT: Record<DCStatus, "default" | "secondary" | "destructive" | "outline"> = {
	uploaded: "default",
	pending: "outline",
	failed: "destructive",
}

const SC_VARIANT: Record<SCSyncStatus, "default" | "secondary" | "destructive" | "outline"> = {
	synced: "default",
	pending: "outline",
	failed: "destructive",
	not_started: "secondary",
}

export function RegistryTable({ acts, onSyncAct, onRefetchDC }: RegistryTableProps) {
	const [expandedId, setExpandedId] = React.useState<string | null>(null)

	if (acts.length === 0) {
		return (
			<div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center text-sm">
				No registry acts match your filters.
			</div>
		)
	}

	return (
		<Table>
			<TableHeader>
				<TableRow>
					<TableHead className="w-8" />
					<TableHead>Registry No.</TableHead>
					<TableHead>Date</TableHead>
					<TableHead>Document</TableHead>
					<TableHead>Act Type</TableHead>
					<TableHead className="text-right">Fee</TableHead>
					<TableHead>DC Status</TableHead>
					<TableHead>SC Sync</TableHead>
					<TableHead>NRID</TableHead>
					<TableHead className="w-24" />
				</TableRow>
			</TableHeader>
			<TableBody>
				{acts.map((act) => (
					<React.Fragment key={act.id}>
						<TableRow
							className="cursor-pointer"
							onClick={() => setExpandedId(expandedId === act.id ? null : act.id)}
						>
							<TableCell className="text-muted-foreground text-xs">
								{expandedId === act.id ? "▾" : "▸"}
							</TableCell>
							<TableCell className="font-medium">{act.registryNo}</TableCell>
							<TableCell>{act.date}</TableCell>
							<TableCell className="max-w-48 truncate">{act.documentTitle}</TableCell>
							<TableCell>{ACT_TYPE_LABELS[act.actType]}</TableCell>
							<TableCell className="text-right tabular-nums">₱{act.fee.toLocaleString()}</TableCell>
							<TableCell>
								<Badge variant={DC_VARIANT[act.dcStatus]} className="text-[10px]">
									{DC_STATUS_LABELS[act.dcStatus]}
								</Badge>
							</TableCell>
							<TableCell>
								<Badge variant={SC_VARIANT[act.scSync]} className="text-[10px]">
									{SC_SYNC_LABELS[act.scSync]}
								</Badge>
							</TableCell>
							<TableCell className="text-xs">{act.nrid}</TableCell>
							<TableCell onClick={(e) => e.stopPropagation()}>
								<ScSyncButton act={act} onSync={onSyncAct} />
							</TableCell>
						</TableRow>
						{expandedId === act.id && (
							<TableRow>
								<TableCell colSpan={10} className="bg-muted/30 p-0">
									<RegistryExpandPanel act={act} onRefetchDC={onRefetchDC} />
								</TableCell>
							</TableRow>
						)}
					</React.Fragment>
				))}
			</TableBody>
		</Table>
	)
}
