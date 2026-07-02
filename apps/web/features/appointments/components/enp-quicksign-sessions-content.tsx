"use client"

import * as React from "react"
import type { Route } from "next"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { format, parseISO } from "date-fns"

import type { ListPendingPrincipalIenQuicksignResponse, QuicksignProject } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button, buttonVariants } from "@/core/components/ui/button"
import { Card, CardContent } from "@/core/components/ui/card"
import { cn } from "@/core/lib/utils"
import { useQuicksignProjectsQuery } from "@/features/quicksign/api/quicksign.hooks"
import { formatQuicksignProjectLabel } from "@/features/quicksign/lib/quicksign-error"
import {
	deriveWizardStepFromProject,
	isResumableQuicksignProject,
	loadPersistedQuicksignSession,
	primeQuicksignProjectResume,
	quicksignWizardStepLabel,
} from "@/features/quicksign/lib/quicksign-session"
import { env } from "@/env"

function projectStatusLabel(project: QuicksignProject): string {
	if (project.appointmentId) return "Signing in progress"
	if (!project.doconchainProjectUuid?.trim()) return "Draft"
	if (!project.plotCompletedAt) return "Plot signatures"
	return "Ready to finalize"
}

function sortResumableProjects(projects: QuicksignProject[]): QuicksignProject[] {
	return projects
		.filter(isResumableQuicksignProject)
		.toSorted((a, b) => {
			const aActive = a.appointmentId ? 1 : 0
			const bActive = b.appointmentId ? 1 : 0
			if (aActive !== bActive) return bActive - aActive
			return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
		})
}

export function EnpQuicksignSessionsContent() {
	const router = useRouter()
	const projectsQ = useQuicksignProjectsQuery()
	const persisted = React.useMemo(() => loadPersistedQuicksignSession(), [])
	const projects = sortResumableProjects((projectsQ.data as QuicksignProject[] | undefined) ?? [])

	function handleResume(project: QuicksignProject) {
		primeQuicksignProjectResume(project.id)
		router.push("/quicksign" as Route)
	}

	return (
		<div className="mx-auto w-full max-w-3xl space-y-3">
			<p className="text-muted-foreground text-sm leading-relaxed">
				Resume in-progress IEN QuickSign sessions. Pick up where you left off — witnesses and
				principals can sign later while you monitor progress from the signing step.
			</p>

			{projectsQ.isError ? (
				<p className="text-destructive text-sm">
					Could not load QuickSign sessions. Is the API running at {env.NEXT_PUBLIC_API_BASE_URL}?
				</p>
			) : null}

			{projectsQ.isLoading ? (
				<div className="text-muted-foreground text-sm">Loading…</div>
			) : projects.length === 0 ? (
				<div className="text-muted-foreground space-y-3 rounded-lg border border-dashed p-8 text-center text-sm">
					<p>No in-progress QuickSign sessions.</p>
					<Link href={"/quicksign" as Route} className={cn(buttonVariants({ size: "sm" }), "inline-flex")}>
						Start QuickSign
					</Link>
				</div>
			) : (
				projects.map(project => {
					const step = deriveWizardStepFromProject(project, persisted)
					const principal = project.signatories.find(s => s.role === "principal")
					const principalSigned = Boolean(principal?.signedAt)
					return (
						<Card key={project.id}>
							<CardContent className="space-y-3 py-4">
								<div className="flex items-start justify-between gap-3">
									<div className="min-w-0">
										<p className="text-sm font-semibold">{project.title}</p>
										<p className="text-muted-foreground text-xs">
											{formatQuicksignProjectLabel(project.id)} ·{" "}
											{quicksignWizardStepLabel(step)}
										</p>
									</div>
									<Badge variant="secondary" className="shrink-0">
										{projectStatusLabel(project)}
									</Badge>
								</div>
								<p className="text-muted-foreground text-xs">
									Updated {format(new Date(project.updatedAt), "MMM d, yyyy · h:mm a")}
								</p>
								{project.appointmentId && principal ? (
									<p className="text-muted-foreground text-xs leading-snug">
										Principal ({principal.name || principal.email}):{" "}
										{principalSigned ? "signed" : "pending"}
									</p>
								) : null}
								<Button type="button" size="sm" onClick={() => handleResume(project)}>
									Resume session
								</Button>
							</CardContent>
						</Card>
					)
				})
			)}
		</div>
	)
}
