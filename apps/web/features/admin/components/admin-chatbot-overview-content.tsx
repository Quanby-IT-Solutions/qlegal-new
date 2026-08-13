"use client"

import Link from "next/link"
import {
	ArrowRight01Icon,
	BookOpen01Icon,
	BubbleChatIcon,
	Camera01Icon,
	DocumentAttachmentIcon,
	QuestionIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { Bar, BarChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from "recharts"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import {
	ChartContainer,
	ChartTooltip,
	ChartTooltipContent,
	type ChartConfig,
} from "@/core/components/ui/chart"
import { Skeleton } from "@/core/components/ui/skeleton"
import {
	useAdminChatbotConversationsQuery,
	useAdminChatbotKnowledgeQuery,
	useAdminChatbotRetrievalScoreStatsQuery,
	useChatbotDocumentPendingQuery,
	useChatbotOcrPendingQuery,
} from "@/features/admin/api/admin.hooks"

const scoreChartConfig = {
	unansweredCount: { label: "Unanswered", color: "#f43f5e" },
	answeredCount: { label: "Answered", color: "#8b5cf6" },
} satisfies ChartConfig

const BUCKET_WIDTH = 0.05

function bucketLabel(bucketStart: number): string {
	return bucketStart.toFixed(2)
}

function RetrievalScoreChart() {
	const query = useAdminChatbotRetrievalScoreStatsQuery()
	const stats = query.data

	if (query.isPending) {
		return <Skeleton className="h-[260px] w-full" />
	}
	if (query.isError || !stats) {
		return <p className="text-destructive text-sm">Could not load retrieval score stats.</p>
	}
	if (stats.totalScored === 0) {
		return (
			<p className="text-muted-foreground text-sm">
				No scored turns yet — this fills in once the chatbot has fielded some real questions.
			</p>
		)
	}

	const thresholdBucketStart = Math.floor(stats.currentThreshold / BUCKET_WIDTH) * BUCKET_WIDTH
	const thresholdLabel = bucketLabel(thresholdBucketStart)
	const data = stats.buckets.map(bucket => ({
		bucket: bucketLabel(bucket.bucketStart),
		answeredCount: bucket.answeredCount,
		unansweredCount: bucket.unansweredCount,
	}))

	return (
		<div className="space-y-3">
			<p className="text-muted-foreground text-sm">
				{stats.totalScored.toLocaleString()} scored turns. Dashed line marks the current
				retrieval threshold ({stats.currentThreshold.toFixed(2)}) — turns below it are declined
				before an LLM call; turns above it can still land in the unanswered-questions queue if the
				model finds no real answer in what was retrieved.
			</p>
			<ChartContainer config={scoreChartConfig} className="h-[240px] w-full">
				<BarChart data={data} margin={{ left: 4, right: 8 }}>
					<CartesianGrid vertical={false} strokeDasharray="3 3" />
					<XAxis dataKey="bucket" tickLine={false} axisLine={false} tick={{ fontSize: 11 }} />
					<YAxis allowDecimals={false} width={32} tick={{ fontSize: 11 }} />
					<ChartTooltip content={<ChartTooltipContent />} />
					<ReferenceLine x={thresholdLabel} stroke="#64748b" strokeDasharray="4 4" />
					<Bar dataKey="unansweredCount" stackId="score" fill="#f43f5e" radius={[0, 0, 0, 0]} />
					<Bar dataKey="answeredCount" stackId="score" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
				</BarChart>
			</ChartContainer>
		</div>
	)
}

function KpiCard({ label, value, loading }: { label: string; value: number; loading: boolean }) {
	return (
		<Card>
			<CardContent className="pt-6">
				<p className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
					{label}
				</p>
				{loading ? (
					<Skeleton className="mt-2 h-8 w-16" />
				) : (
					<p className="mt-1 text-2xl font-bold">{value.toLocaleString()}</p>
				)}
			</CardContent>
		</Card>
	)
}

function NavCard({
	href,
	icon,
	title,
	description,
	tag,
}: {
	href: string
	icon: typeof BookOpen01Icon
	title: string
	description: string
	tag?: string
}) {
	return (
		<Link href={href} className="group block">
			<Card className="hover:border-primary/40 h-full transition-all hover:shadow-md">
				<CardContent className="flex h-full flex-col gap-3 pt-6">
					<div className="flex items-start justify-between gap-2">
						<div className="bg-primary/10 text-primary flex size-10 shrink-0 items-center justify-center rounded-lg">
							<HugeiconsIcon icon={icon} className="size-5" strokeWidth={2} />
						</div>
						{tag ? (
							<span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2.5 py-1 text-xs font-medium">
								{tag}
							</span>
						) : null}
					</div>
					<div className="flex-1 space-y-1">
						<h3 className="text-sm font-semibold">{title}</h3>
						<p className="text-muted-foreground text-sm leading-relaxed">{description}</p>
					</div>
					<div className="text-primary flex items-center gap-1 text-xs font-medium opacity-0 transition-opacity group-hover:opacity-100">
						Open
						<HugeiconsIcon icon={ArrowRight01Icon} className="size-3.5" strokeWidth={2.5} />
					</div>
				</CardContent>
			</Card>
		</Link>
	)
}

export function AdminChatbotOverviewContent() {
	const knowledgeQ = useAdminChatbotKnowledgeQuery({ limit: 1, offset: 0 })
	const conversationsQ = useAdminChatbotConversationsQuery({ limit: 1, offset: 0 })
	const ocrPendingQ = useChatbotOcrPendingQuery()
	const documentPendingQ = useChatbotDocumentPendingQuery()

	const knowledgeCount = knowledgeQ.data?.total ?? 0
	const conversationCount = conversationsQ.data?.total ?? 0
	const ocrPendingCount = ocrPendingQ.data?.length ?? 0
	const documentPendingCount = documentPendingQ.data?.length ?? 0

	return (
		<div className="space-y-6">
			<div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
				<KpiCard label="Knowledge items" value={knowledgeCount} loading={knowledgeQ.isPending} />
				<KpiCard
					label="Conversations"
					value={conversationCount}
					loading={conversationsQ.isPending}
				/>
				<KpiCard label="Pending OCR" value={ocrPendingCount} loading={ocrPendingQ.isPending} />
				<KpiCard
					label="Pending documents"
					value={documentPendingCount}
					loading={documentPendingQ.isPending}
				/>
			</div>

			<div>
				<h2 className="mb-3 text-sm font-semibold">Manage</h2>
				<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
					<NavCard
						href="/admin/chatbot/faqs"
						icon={BookOpen01Icon}
						title="Knowledge base"
						description="Edit FAQ answers and retrieval content."
						tag={knowledgeQ.isPending ? undefined : `${knowledgeCount} items`}
					/>
					<NavCard
						href="/admin/chatbot/conversations"
						icon={BubbleChatIcon}
						title="Conversations"
						description="Browse logged chat sessions."
						tag={conversationsQ.isPending ? undefined : `${conversationCount} sessions`}
					/>
					<NavCard
						href="/admin/chatbot/knowledge-review"
						icon={Camera01Icon}
						title="OCR intake"
						description="Turn scanned documents into knowledge items."
						tag={ocrPendingCount > 0 ? `${ocrPendingCount} pending` : undefined}
					/>
					<NavCard
						href="/admin/chatbot/document-review"
						icon={DocumentAttachmentIcon}
						title="Document intake"
						description="Turn Word, Markdown, or text files into knowledge items."
						tag={documentPendingCount > 0 ? `${documentPendingCount} pending` : undefined}
					/>
					<NavCard
						href="/admin/chatbot/unanswered"
						icon={QuestionIcon}
						title="Unanswered questions"
						description="Questions the chatbot couldn't answer — the content gaps."
					/>
				</div>
			</div>

			<Card>
				<CardHeader>
					<CardTitle className="text-base">Retrieval score distribution</CardTitle>
					<CardDescription>
						Use this to sanity-check CHATBOT_RETRIEVAL_SCORE_THRESHOLD against real traffic.
					</CardDescription>
				</CardHeader>
				<CardContent>
					<RetrievalScoreChart />
				</CardContent>
			</Card>
		</div>
	)
}
