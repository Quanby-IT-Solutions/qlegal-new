"use client"

import * as React from "react"
import { toast } from "sonner"

import type { VerifierViewMode, VerifierViewSetting } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import {
	fetchViewSetting,
	remainingLabel,
	updateViewSetting,
	viewModeLabel,
} from "../lib/document-view-setting-client"
import { formatManilaDateTime } from "../lib/format"

const MODES: VerifierViewMode[] = ["always", "24h", "1w", "off"]

interface QsignViewSettingControlProps {
	/** `QS-XXXXX-XXXXX` of the sealed document. */
	code: string
	/** Tags the change in the access log (`enb` from the notarial book, else dashboard). */
	via?: "enb"
	className?: string
}

function statusLine(setting: VerifierViewSetting): string {
	if (setting.mode === "always") return "Anyone who scans the QR can open the full document."
	if (setting.mode === "off")
		return "Verifiers see only the public record. Anyone with the document password, the parties and the notary can still open it."
	const left = remainingLabel(setting.expiresAt)
	return left
		? `Open to verifiers until ${formatManilaDateTime(setting.expiresAt)} (${left}).`
		: "The viewing window has ended, so this now works like Off."
}

/**
 * "Who can view the full document" for the principal (Notarized page) and the ENP
 * (notarial book). Verifiers always see the public VERIFIED record; this decides whether
 * they also get "View document". The document password and the parties' sign-in always
 * open it, whatever this setting.
 */
export function QsignViewSettingControl({ code, via, className }: QsignViewSettingControlProps) {
	const [setting, setSetting] = React.useState<VerifierViewSetting | null>(null)
	const [error, setError] = React.useState<string | null>(null)
	const [saving, setSaving] = React.useState<VerifierViewMode | null>(null)

	React.useEffect(() => {
		let cancelled = false
		setSetting(null)
		setError(null)
		void fetchViewSetting(code).then(
			result => {
				if (!cancelled) setSetting(result)
			},
			e => {
				if (!cancelled) setError(e instanceof Error ? e.message : "Could not load this setting.")
			}
		)
		return () => {
			cancelled = true
		}
	}, [code])

	async function choose(mode: VerifierViewMode) {
		setSaving(mode)
		try {
			const result = await updateViewSetting(code, mode, via)
			setSetting(result)
			toast.success(`Viewing set to ${viewModeLabel(mode).toLowerCase()}`)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save this setting")
		} finally {
			setSaving(null)
		}
	}

	return (
		<div className={cn("min-w-0 space-y-2", className)}>
			<div>
				<p className="text-sm font-medium">Who can view the full document</p>
				<p className="text-muted-foreground text-xs">
					Anyone who scans the QR sees that the document is verified. Choose whether they can also
					open the document itself.
				</p>
			</div>
			{error ? (
				<p className="text-destructive text-xs">{error}</p>
			) : !setting ? (
				<Skeleton className="h-8 w-full max-w-sm rounded-lg" />
			) : (
				<>
					<div className="flex flex-wrap gap-1.5" role="group" aria-label="Who can view">
						{MODES.map(mode => {
							const active = setting.mode === mode
							return (
								<Button
									key={mode}
									type="button"
									size="sm"
									variant={active ? "default" : "outline"}
									aria-pressed={active}
									disabled={saving !== null}
									onClick={() => void choose(mode)}
								>
									{saving === mode ? <Spinner className="size-3.5" /> : null}
									{viewModeLabel(mode)}
								</Button>
							)
						})}
					</div>
					<p className="text-muted-foreground text-xs">{statusLine(setting)}</p>
					{setting.changedAt ? (
						<p className="text-muted-foreground text-[0.6875rem]">
							Last changed {formatManilaDateTime(setting.changedAt)}
						</p>
					) : null}
				</>
			)}
		</div>
	)
}
