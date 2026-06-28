"use client"

import type {
	ContractCopilotFinding,
	ContractCopilotRisk,
	CreateContractCopilotResult,
	ReviewContractCopilotResult,
	SuggestContractCopilotResult,
} from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { cn } from "@/core/lib/utils"
import { ResultActions } from "@/features/contract-copilot/components/result-actions"

export function RiskBadge({ risk }: { risk: ContractCopilotRisk }) {
	return (
		<Badge
			className={cn(
				"uppercase",
				risk === "high" && "bg-destructive text-destructive-foreground",
				risk === "medium" && "bg-amber-500 text-white",
				risk === "low" && "bg-emerald-600 text-white"
			)}
		>
			{risk}
		</Badge>
	)
}

export function CreateResultMessage({
	result,
	onReviewDraft,
}: {
	result: CreateContractCopilotResult
	onReviewDraft: (draft: string) => void
}) {
	return (
		<div className="space-y-3">
			<p className="font-medium">Here is your draft</p>
			<pre className="bg-muted/50 max-h-80 overflow-auto rounded-md p-3 text-xs whitespace-pre-wrap">
				{result.draft}
			</pre>
			{result.clauses.length > 0 ? (
				<div>
					<p className="mb-1 text-xs font-semibold uppercase">Clauses</p>
					<ul className="list-disc space-y-0.5 pl-5 text-sm">
						{result.clauses.map(clause => (
							<li key={clause}>{clause}</li>
						))}
					</ul>
				</div>
			) : null}
			{result.missingInfo.length > 0 ? (
				<div>
					<p className="mb-1 text-xs font-semibold uppercase">Missing info to review</p>
					<ul className="list-disc space-y-0.5 pl-5 text-sm">
						{result.missingInfo.map(item => (
							<li key={item}>{item}</li>
						))}
					</ul>
				</div>
			) : null}
			<ResultActions
				text={result.draft}
				filename="contract-draft"
				extra={
					<Button type="button" size="sm" onClick={() => onReviewDraft(result.draft)}>
						Review this draft
					</Button>
				}
			/>
			<Disclaimer text={result.disclaimer} />
		</div>
	)
}

export function SuggestResultMessage({ result }: { result: SuggestContractCopilotResult }) {
	return (
		<div className="space-y-3">
			<p className="font-medium">Three alternatives</p>
			{result.alternatives.map((alternative, index) => (
				<div
					key={`${index}-${alternative.text}`}
					className={cn(
						"rounded-md border p-3",
						alternative.recommended && "border-primary bg-primary/5"
					)}
				>
					<div className="mb-1 flex items-center justify-between gap-2">
						<span className="text-sm font-semibold">Option {index + 1}</span>
						{alternative.recommended ? <Badge>Recommended</Badge> : null}
					</div>
					<p className="text-muted-foreground mb-2 text-xs">{alternative.explanation}</p>
					<p className="mb-2 text-sm whitespace-pre-wrap">{alternative.text}</p>
					<ResultActions text={alternative.text} filename={`clause-rewrite-${index + 1}`} />
				</div>
			))}
			<Disclaimer text={result.disclaimer} />
		</div>
	)
}

export function ReviewResultMessage({
	result,
	findings,
	onSuggestRewrite,
}: {
	result: ReviewContractCopilotResult
	findings: ContractCopilotFinding[]
	onSuggestRewrite: (clause: string) => void
}) {
	return (
		<div className="space-y-3">
			<div className="flex items-center gap-2">
				<span className="text-sm font-medium">Overall risk</span>
				<RiskBadge risk={result.overallRisk} />
			</div>
			<div className="border-primary/40 bg-primary/5 rounded-md border p-3">
				<p className="mb-1 text-xs font-semibold uppercase">Top 3 priority fixes</p>
				<ol className="list-decimal space-y-1 pl-5 text-sm">
					{result.top3.map(fix => (
						<li key={fix}>{fix}</li>
					))}
				</ol>
			</div>
			<div className="space-y-2">
				<p className="text-xs font-semibold uppercase">Findings</p>
				{findings.map((finding, index) => (
					<div key={`${index}-${finding.evidence}`} className="rounded-md border p-3">
						<div className="mb-2 flex items-center justify-between gap-2">
							<span className="text-sm font-semibold">Finding {index + 1}</span>
							<RiskBadge risk={finding.severity} />
						</div>
						<blockquote className="border-primary/40 text-muted-foreground mb-2 border-l-4 pl-3 text-sm italic">
							&quot;{finding.evidence}&quot;
						</blockquote>
						<p className="mb-2 text-sm whitespace-pre-wrap">{finding.suggestedRewrite}</p>
						<ResultActions
							text={finding.suggestedRewrite}
							filename={`review-finding-${index + 1}`}
							extra={
								<Button
									type="button"
									size="sm"
									onClick={() => onSuggestRewrite(finding.evidence)}
								>
									Suggest rewrite
								</Button>
							}
						/>
					</div>
				))}
			</div>
			<Disclaimer text={result.disclaimer} />
		</div>
	)
}

function Disclaimer({ text }: { text: string }) {
	return <p className="text-muted-foreground border-t pt-2 text-xs">{text}</p>
}
