"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"

import { Skeleton } from "@/core/components/ui/skeleton"

import {
	useCreateRevisionDraft,
	useRevisionEditorStateQuery,
} from "../api/notarized-revisions.hooks"
import { revisionErrorMessage } from "../lib/revision-errors"
import { RevisionEditor } from "./revision-editor"

/**
 * `/admin/notarized-documents/[projectId]/edit`: open the project's draft (createDraft returns
 * the existing one, so a refresh or a second tab resumes instead of starting over).
 */
export function RevisionEditorLauncher({ projectId }: { projectId: string }) {
	const create = useCreateRevisionDraft()
	const started = React.useRef(false)
	React.useEffect(() => {
		if (started.current) return
		started.current = true
		create.mutate({ projectId })
	}, [create, projectId])

	if (create.isError) {
		return (
			<p
				role="alert"
				className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
			>
				{revisionErrorMessage(create.error, "The draft could not be opened.")}
			</p>
		)
	}
	if (!create.data) {
		return (
			<div className="space-y-4" aria-busy="true">
				<Skeleton className="h-10 w-1/2" />
				<Skeleton className="h-[70vh] w-full" />
			</div>
		)
	}
	return <RevisionEditor revisionId={create.data.revisionId} />
}

/** `/admin/notarized-documents/revisions/[revisionId]` (email/audit links) → the project editor. */
export function RevisionRedirect({ revisionId }: { revisionId: string }) {
	const router = useRouter()
	const query = useRevisionEditorStateQuery(revisionId)
	React.useEffect(() => {
		if (query.data) {
			router.replace(
				`/admin/notarized-documents/${encodeURIComponent(query.data.projectId)}/edit` as Route
			)
		}
	}, [query.data, router])
	if (query.isError) {
		return (
			<p
				role="alert"
				className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
			>
				{revisionErrorMessage(query.error, "This draft is no longer open.")}
			</p>
		)
	}
	return <Skeleton className="h-10 w-1/2" />
}
