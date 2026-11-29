"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"

import type { NotarizedRevision } from "@repo/contracts"

import { Skeleton } from "@/core/components/ui/skeleton"

import {
	useCreateRevisionDraft,
	useRevisionEditorStateQuery,
} from "../api/notarized-revisions.hooks"
import { revisionErrorMessage } from "../lib/revision-errors"
import { RevisionEditor } from "./revision-editor"

type LaunchState =
	| { projectId: string; status: "pending" }
	| { projectId: string; status: "success"; revision: NotarizedRevision }
	| { projectId: string; status: "error"; error: unknown }

/**
 * `/admin/notarized-documents/[projectId]/edit`: open the project's draft (createDraft returns
 * the existing one, so a refresh or a second tab resumes instead of starting over).
 *
 * The result is read from the `mutateAsync` promise into local state, not from the
 * `useMutation` observer: under StrictMode the effect's simulated unmount unsubscribes the
 * observer, which detaches it from the in-flight mutation (TanStack Query never re-attaches it),
 * so `create.data` would stay unset and the page would sit on the skeleton forever. The ref keeps
 * it to one request per project even though StrictMode runs the effect twice.
 */
export function RevisionEditorLauncher({ projectId }: { projectId: string }) {
	const { mutateAsync } = useCreateRevisionDraft()
	const startedFor = React.useRef<string | null>(null)
	// A different projectId renders the skeleton until its own result lands (see `current`).
	const [launch, setLaunch] = React.useState<LaunchState>({ projectId, status: "pending" })
	React.useEffect(() => {
		if (startedFor.current === projectId) return
		startedFor.current = projectId
		mutateAsync({ projectId }).then(
			revision => {
				if (startedFor.current === projectId) {
					setLaunch({ projectId, status: "success", revision })
				}
			},
			(error: unknown) => {
				if (startedFor.current === projectId) setLaunch({ projectId, status: "error", error })
			}
		)
	}, [mutateAsync, projectId])

	const current = launch.projectId === projectId ? launch : null
	if (current?.status === "error") {
		return (
			<p
				role="alert"
				className="bg-destructive/10 dark:bg-destructive/20 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
			>
				{revisionErrorMessage(current.error, "The draft could not be opened.")}
			</p>
		)
	}
	if (current?.status !== "success") {
		return (
			<div className="space-y-4" aria-busy="true">
				<Skeleton className="h-10 w-1/2" />
				<Skeleton className="h-[70vh] w-full" />
			</div>
		)
	}
	return <RevisionEditor revisionId={current.revision.revisionId} />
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
