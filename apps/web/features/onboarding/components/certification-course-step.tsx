"use client"

import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useCompleteCertificationCourseMutation } from "@/features/onboarding/api/onboarding.hooks"
import { CERTIFICATION_MODULES } from "@/features/onboarding/lib/certification-course-content"

export function CertificationCourseStep() {
	const complete = useCompleteCertificationCourseMutation()

	return (
		<Card className="border-border/80 w-full shadow-md">
			<CardHeader className="space-y-1">
				<CardTitle className="text-xl">Certification course</CardTitle>
				<CardDescription>
					Five modules · nine lessons · read-through only (no lesson quizzes). When you&apos;ve
					reviewed the material, mark the course complete to unlock the Philippine ENP exam.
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
