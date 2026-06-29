"use client"

import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import type { DraftStreamState } from "@/features/contract-copilot/api/contract-copilot.hooks"
import { ResultActions } from "@/features/contract-copilot/components/result-actions"
import { exportContractCopilotDraft } from "@/features/contract-copilot/lib/pdf-export"

interface CreateDocumentPreviewProps {
	state: DraftStreamState
	onReviewDraft?: (draft: string) => void
	printAreaId?: string
}

export function CreateDocumentPreview({
	state,
	onReviewDraft,
	printAreaId = "contract-copilot-print-area",
}: CreateDocumentPreviewProps) {
	if (state.status === "idle") {
		return (
			<div className="flex h-full items-center justify-center rounded-lg border border-dashed">
				<p className="text-muted-foreground text-sm">
					Fill in the form and click Generate to create your contract.
				</p>
			</div>
		)
	}

	if (state.status === "error") {
		return (
			<div className="flex h-full items-center justify-center rounded-lg border border-dashed">
				<p className="text-destructive text-sm">{state.message}</p>
			</div>
		)
	}

	const { draftText } = state
	const isDone = state.status === "done"

	return (
		<div className="flex h-full flex-col gap-3">
			<div className="flex-1 overflow-auto rounded-lg border bg-gray-100 p-6">
				<div
					style={{
						transform: "scale(0.75)",
						transformOrigin: "top left",
						width: "612pt",
						marginBottom: "-25%",
					}}
				>
					<div
						id={printAreaId}
						className="min-h-[792pt] w-[612pt] bg-white px-[72pt] py-[72pt] font-serif text-[10pt] leading-relaxed text-black shadow-lg"
						style={{ fontFamily: "Times New Roman, Times, serif" }}
					>
						<DocumentText text={draftText} isStreaming={state.status === "streaming"} />
					</div>
				</div>
			</div>

			{isDone && (
				<div className="bg-background shrink-0 space-y-3 rounded-lg border p-4">
					<p className="text-muted-foreground text-xs">{state.disclaimer}</p>

					{state.clauses.length > 0 && (
						<div className="space-y-1.5">
							<p className="text-xs font-medium">Sections</p>
							<div className="flex flex-wrap gap-1.5">
								{state.clauses.map((clause, i) => (
									<span key={i} className="bg-muted rounded-full px-2 py-0.5 text-xs">
										{clause}
									</span>
								))}
							</div>
						</div>
					)}

					{state.missingInfo.length > 0 && (
						<div className="space-y-1">
							<p className="text-xs font-medium text-amber-600">Missing information</p>
							<ul className="space-y-0.5">
								{state.missingInfo.map((item, i) => (
									<li key={i} className="text-muted-foreground text-xs">
										• {item}
									</li>
								))}
							</ul>
						</div>
					)}

					<ResultActions
						text={draftText}
						filename="contract-draft"
						exportPdf={() => exportContractCopilotDraft(draftText, "contract-draft")}
						extra={
							onReviewDraft ? (
								<Button
									type="button"
									variant="outline"
									size="sm"
									onClick={() => onReviewDraft(draftText)}
								>
									Review for risks
								</Button>
							) : undefined
						}
					/>
				</div>
			)}
		</div>
	)
}

function DocumentText({ text, isStreaming }: { text: string; isStreaming: boolean }) {
	const lines = text.split("\n")

	return (
		<div className="font-serif text-sm leading-relaxed text-gray-900">
			{lines.map((line, i) => {
				const trimmed = line.trim()
				const isTitle =
					trimmed.length > 3 &&
					trimmed.length < 80 &&
					trimmed === trimmed.toUpperCase() &&
					/[A-Z]/.test(trimmed)
				const isNumbered = /^\d+\./.test(trimmed)
				const isWhereas = /^(WHEREAS|RECITALS|NOW,?\s+THEREFORE)/i.test(trimmed)
				const isSignature = /^(IN WITNESS|SIGNED|SUBSCRIBED|ACKNOWLEDGE)/i.test(trimmed)

				return (
					<p
						key={i}
						className={cn(
							"min-h-[1.2em]",
							isTitle && "my-4 text-center font-bold",
							isNumbered && "mt-3 pl-2",
							isWhereas && "mt-4 font-semibold",
							isSignature && "mt-6 font-semibold",
							!trimmed && "mt-1"
						)}
					>
						{line || " "}
						{isStreaming && i === lines.length - 1 && (
							<span className="ml-0.5 animate-pulse">▌</span>
						)}
					</p>
				)
			})}
		</div>
	)
}
