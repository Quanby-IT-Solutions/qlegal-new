"use client"

import * as React from "react"

import type { NotarialAttestationActType, NotarialAttestationSessionMode } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import {
	asAttestationTemplateList,
	useIenAttestationTemplatesQuery,
} from "@/features/appointments/api/ien-attestation.hooks"
import { AttestationTemplateEditorDialog } from "@/features/appointments/components/attestation-templates/attestation-template-editor-dialog"
import {
	ATTESTATION_ACT_SETUP_LABELS,
	type AttestationTemplateKey,
} from "@/features/appointments/lib/attestation-template-readiness"
import { SESSION_MODE_LABELS } from "@/features/appointments/lib/labels"

const ACT_OPTIONS: NotarialAttestationActType[] = [
	"acknowledgment",
	"jurat",
	"oath_affirmation",
	"signature_witnessing",
	"copy_certification",
	"inspection_request",
	"reproduction_request",
]

const SESSION_OPTIONS: NotarialAttestationSessionMode[] = ["remote", "in_person", "hybrid"]
const TEMPLATE_SLOTS_PER_ACT = 24

type EditorSeed = Pick<AttestationTemplateKey, "notarizationType" | "sessionMode">

export function AttestationTemplateProfileCard() {
	const templatesQ = useIenAttestationTemplatesQuery()
	const templates = asAttestationTemplateList(templatesQ.data).templates
	const [sessionMode, setSessionMode] = React.useState<NotarialAttestationSessionMode>("remote")
	const [editorSeed, setEditorSeed] = React.useState<EditorSeed | null>(null)

	function customizedCount(notarizationType: NotarialAttestationActType): number {
		return templates.filter(
			template =>
				template.notarizationType === notarizationType &&
				template.sessionMode === sessionMode &&
				(template.customized ?? template.isCustom ?? false)
		).length
	}

	return (
		<Card className="border-border/80 shadow-sm">
			<CardHeader className="space-y-3">
				<div className="flex flex-wrap items-start justify-between gap-3">
					<div className="space-y-1">
						<CardTitle>Attestation Template</CardTitle>
						<p className="text-muted-foreground text-sm leading-relaxed">
							Customize Attestation for each document.
						</p>
					</div>
					<Badge variant="outline">{SESSION_MODE_LABELS[sessionMode]}</Badge>
				</div>
				<Tabs
					value={sessionMode}
					onValueChange={value => setSessionMode(value as NotarialAttestationSessionMode)}
				>
					<TabsList className="grid h-auto w-full grid-cols-3">
						{SESSION_OPTIONS.map(option => (
							<TabsTrigger
								key={option}
								value={option}
								className="data-active:!bg-primary data-active:!text-primary-foreground min-h-8 text-xs"
							>
								{SESSION_MODE_LABELS[option]}
							</TabsTrigger>
						))}
					</TabsList>
				</Tabs>
			</CardHeader>
			<CardContent className="space-y-3">
				{templatesQ.isLoading ? (
					<div className="grid gap-3 sm:grid-cols-2">
						{Array.from({ length: 4 }).map((_, index) => (
							<div key={index} className="border-border rounded-lg border p-4">
								<Skeleton className="h-5 w-40" />
								<Skeleton className="mt-3 h-4 w-full" />
								<Skeleton className="mt-4 h-9 w-24" />
							</div>
						))}
					</div>
				) : (
					<div className="grid gap-3 sm:grid-cols-2">
						{ACT_OPTIONS.map(act => {
							const count = customizedCount(act)
							return (
								<div key={act} className="border-border bg-card rounded-lg border p-4">
									<div className="flex min-w-0 items-start justify-between gap-3">
										<div className="min-w-0 space-y-1">
											<h3 className="text-sm font-semibold">{ATTESTATION_ACT_SETUP_LABELS[act]}</h3>
											<p className="text-muted-foreground text-xs leading-relaxed">
												{count} of {TEMPLATE_SLOTS_PER_ACT} statement variants customized for{" "}
												{SESSION_MODE_LABELS[sessionMode].toLowerCase()}.
											</p>
										</div>
										<Badge variant={count > 0 ? "secondary" : "outline"}>
											{count > 0 ? "Customized" : "Default"}
										</Badge>
									</div>
									<Button
										type="button"
										size="sm"
										className="mt-4"
										onClick={() => setEditorSeed({ notarizationType: act, sessionMode })}
									>
										Edit
									</Button>
								</div>
							)
						})}
					</div>
				)}
				<AttestationTemplateEditorDialog
					open={editorSeed !== null}
					onOpenChange={open => {
						if (!open) setEditorSeed(null)
					}}
					initialNotarizationType={editorSeed?.notarizationType}
					initialSessionMode={editorSeed?.sessionMode}
				/>
			</CardContent>
		</Card>
	)
}
