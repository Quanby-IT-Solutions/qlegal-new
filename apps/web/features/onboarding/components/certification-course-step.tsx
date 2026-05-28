"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

import type {
	LmsDemoCredentials,
	LmsTrainingProgress,
	StartLmsTrainingResponse,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { Input } from "@/core/components/ui/input"
import { Separator } from "@/core/components/ui/separator"
import { env } from "@/env"
import { useCompleteCertificationCourseMutation } from "@/features/onboarding/api/onboarding.hooks"
import {
	useLmsTrainingProgressQuery,
	useSimulateLmsCompletionMutation,
	useStartQLearnCourseMutation,
	useSyncAccountToLmsMutation,
	useSyncLmsCourseCompletionMutation,
} from "@/features/onboarding/api/lms-training.hooks"
import { CERTIFICATION_MODULES } from "@/features/onboarding/lib/certification-course-content"

const lmsIntegrationEnabled = env.NEXT_PUBLIC_ENABLE_LMS_INTEGRATION === "true"

function errMessage(e: unknown): string {
	if (
		e &&
		typeof e === "object" &&
		"message" in e &&
		typeof (e as { message: unknown }).message === "string"
	) {
		return (e as { message: string }).message
	}
	return "Could not open QLearn. Please try again."
}

function QLearnCertificationCourseStep() {
	const router = useRouter()
	const progressQ = useLmsTrainingProgressQuery()
	const start = useStartQLearnCourseMutation()
	const syncAccount = useSyncAccountToLmsMutation()
	const syncCompletion = useSyncLmsCourseCompletionMutation()
	const complete = useCompleteCertificationCourseMutation()
	const simulate = useSimulateLmsCompletionMutation()
	const [demoCreds, setDemoCreds] = React.useState<LmsDemoCredentials | null>(null)

	const devAssistEnabled = React.useMemo(() => {
		if (typeof window === "undefined") return env.NODE_ENV !== "production"
		const host = window.location.hostname
		return env.NODE_ENV !== "production" || host === "localhost" || host === "127.0.0.1"
	}, [])

	const openQLearn = () => {
		void start
			.mutateAsync(undefined)
			.then(res => {
				const data = res as StartLmsTrainingResponse
				const hmac = data.ssoHandoffMode === "hmac"
				toast.success(
					data.alreadyEnrolled
						? hmac
							? "Opening QLearn (auto sign-in)…"
							: "Opening your QLearn class…"
						: hmac
							? "Enrolled — opening QLearn with auto sign-in (link expires in ~2 min)"
							: "Enrolled — opening QLearn (sign-in link expires soon)"
				)
				if (data.demoCredentials) setDemoCreds(data.demoCredentials)
				// Same-tab navigation so QLearn session cookies attach reliably after SSO.
				window.location.assign(data.redirectUrl)
			})
			.catch((e: unknown) => toast.error(errMessage(e)))
	}

	const onSyncAccountOnly = () => {
		void syncAccount
			.mutateAsync(undefined)
			.then(() => {
				toast.success(
					"QLearn account updated (profile + class enrollment). Use “Open course” to sign in automatically when SSO is live."
				)
				void progressQ.refetch()
			})
			.catch((e: unknown) => toast.error(errMessage(e)))
	}

	const copyToClipboard = (value: string, label: string) => {
		if (!navigator?.clipboard) {
			toast.error("Clipboard not available")
			return
		}
		void navigator.clipboard
			.writeText(value)
			.then(() => toast.success(`${label} copied`))
			.catch(() => toast.error("Could not copy"))
	}

	const onSyncFromQlearn = () => {
		void syncCompletion
			.mutateAsync(undefined)
			.then(r => {
				if ((r as { completed?: boolean }).completed) {
					toast.success("Course complete — continuing onboarding")
					router.refresh()
					return
				}
				toast.message("QLearn has not marked this course complete yet")
			})
			.catch((e: unknown) => toast.error(errMessage(e)))
	}

	const progress = progressQ.data as LmsTrainingProgress | undefined
	const completed =
		progress?.completion === "completed" || progress?.passed || progress?.progressPercent === 100

	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-xl">Certification course on QLearn</CardTitle>
				<CardDescription>
					<strong>Auto sign-in</strong> uses a short-lived signed link (HMAC) to QLearn&apos;s{" "}
					<code className="text-xs">/sso/auto</code> handler. You should land in the course without
					typing a password. If you still see the login screen, QLearn may not have deployed SSO yet —
					use “Sync account” then sign in manually, or ask ops to set{" "}
					<code className="text-xs">QLEGAL_SSO_SHARED_SECRET</code> on QLearn to match QLegal.
					<br />
					<br />
					We upsert your learner profile, enroll you in the ENP class, then redirect your browser to
					QLearn.
					Complete the course on{" "}
					<a
						href="https://qlearn.quanbyit.com"
						target="_blank"
						rel="noopener noreferrer"
						className="text-primary underline-offset-4 hover:underline"
					>
						qlearn.quanbyit.com
					</a>{" "}
					and return here to sync progress.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-5">
				{progress ? (
					<p className="text-muted-foreground text-sm">
						QLearn progress: {progress.progressPercent}% · {progress.completion}
						{progress.passed ? " · passed" : ""}
					</p>
				) : null}

				<Button
					type="button"
					size="lg"
					className="min-h-11 w-full sm:w-auto"
					disabled={start.isPending}
					onClick={openQLearn}
				>
					{start.isPending ? "Connecting to QLearn…" : "Open course on QLearn"}
				</Button>

				<Button
					type="button"
					variant="outline"
					className="min-h-11 w-full sm:w-auto"
					disabled={syncAccount.isPending || start.isPending}
					onClick={onSyncAccountOnly}
				>
					{syncAccount.isPending ? "Syncing…" : "Sync my account to QLearn (no new tab)"}
				</Button>

				<Button
					type="button"
					variant="secondary"
					className="min-h-11 w-full sm:w-auto"
					disabled={syncCompletion.isPending}
					onClick={onSyncFromQlearn}
				>
					{syncCompletion.isPending ? "Checking QLearn…" : "I finished on QLearn — sync progress"}
				</Button>

				{demoCreds ? (
					<div className="border-border space-y-3 rounded-lg border p-4">
						<p className="text-sm font-medium">Demo QLearn login (staging only)</p>
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
							<Input readOnly value={demoCreds.email} aria-label="Demo email" />
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => copyToClipboard(demoCreds.email, "Email")}
							>
								Copy email
							</Button>
						</div>
						<div className="flex flex-col gap-2 sm:flex-row sm:items-center">
							<Input readOnly value={demoCreds.password} aria-label="Demo password" />
							<Button
								type="button"
								variant="outline"
								size="sm"
								onClick={() => copyToClipboard(demoCreds.password, "Password")}
							>
								Copy password
							</Button>
						</div>
					</div>
				) : null}

				<Separator />

				{(completed || devAssistEnabled) && (
					<details className="group">
						<summary className="text-muted-foreground marker:text-muted-foreground cursor-pointer text-xs font-medium outline-none">
							Advanced / manual completion
						</summary>
						<div className="mt-3 flex flex-wrap gap-2">
							<Button
								type="button"
								size="sm"
								variant="outline"
								disabled={complete.isPending}
								onClick={() =>
									void complete
										.mutateAsync(undefined)
										.then(() => toast.success("Course marked complete"))
										.catch(() => toast.error("Could not update course status"))
								}
							>
								Mark course complete manually
							</Button>
							{devAssistEnabled ? (
								<Button
									type="button"
									size="sm"
									variant="outline"
									disabled={simulate.isPending}
									onClick={() =>
										void simulate
											.mutateAsync(undefined)
											.then(() => {
												toast.success("Dev: training marked complete")
												router.refresh()
											})
											.catch((e: unknown) => toast.error(errMessage(e)))
									}
								>
									Dev: simulate QLearn pass
								</Button>
							) : null}
						</div>
					</details>
				)}
			</CardContent>
		</Card>
	)
}

function InlineCertificationCourseStep() {
	const complete = useCompleteCertificationCourseMutation()

	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-xl">Certification course</CardTitle>
				<CardDescription>
					Five modules · nine lessons · read-through only. Mark complete when finished to unlock the
					ENP exam.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-4">
				<div className="border-border space-y-2 rounded-lg border p-2">
					{CERTIFICATION_MODULES.map(mod => (
						<details key={mod.id} className="group border-border not-last:border-b open:pb-2">
							<summary className="marker:text-muted-foreground cursor-pointer py-3 text-sm font-semibold outline-none">
								{mod.title}
							</summary>
							<ul className="space-y-4 pb-2">
								{mod.lessons.map(lesson => (
									<li key={lesson.id} className="space-y-2">
										<p className="text-sm font-medium">{lesson.title}</p>
										<p className="text-muted-foreground text-sm leading-relaxed whitespace-pre-wrap">
											{lesson.body}
										</p>
									</li>
								))}
							</ul>
						</details>
					))}
				</div>
				<Button
					type="button"
					size="lg"
					className="min-h-11 w-full sm:w-auto"
					disabled={complete.isPending}
					onClick={() =>
						void complete
							.mutateAsync(undefined)
							.then(() => toast.success("Course marked complete"))
							.catch(() => toast.error("Could not update course status"))
					}
				>
					{complete.isPending ? "Saving…" : "Mark course complete"}
				</Button>
			</CardContent>
		</Card>
	)
}

export function CertificationCourseStep() {
	if (lmsIntegrationEnabled) {
		return <QLearnCertificationCourseStep />
	}
	return <InlineCertificationCourseStep />
}
