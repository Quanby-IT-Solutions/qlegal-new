import type { Route } from "next"
import Link from "next/link"

import { cn } from "@/core/lib/utils"
import type { FaqBlock } from "@/features/home/lib/faq-content"
import { extractFaqSections } from "@/features/home/lib/faq-section-utils"

export function FaqBlocks({
	blocks,
	withSectionIds = false,
	onNestedFaqClick,
}: {
	blocks: FaqBlock[]
	withSectionIds?: boolean
	onNestedFaqClick?: (question: string) => void
}) {
	const headingIds = withSectionIds ? extractFaqSections(blocks).map(section => section.id) : []
	let headingIndex = 0

	return (
		<div className="text-muted-foreground space-y-0 font-sans text-[11px] leading-[1.25]">
			{blocks.map((block, index) => {
				const key = `${block.type}-${index}`
				switch (block.type) {
					case "h": {
						const headingId = withSectionIds ? headingIds[headingIndex++] : undefined
						return (
							<p
								key={key}
								id={headingId}
								className={cn(
									"text-foreground mt-2 font-sans text-[11px] font-semibold first:mt-0",
									withSectionIds && "scroll-mt-3"
								)}
							>
								{block.text}
							</p>
						)
					}
					case "p":
						return (
							<p key={key} className="text-left">
								{block.linkLabel && block.href && block.text.includes(block.linkLabel) ? (
									<>
										{block.text.split(block.linkLabel)[0]}
										{block.href.startsWith("http://") || block.href.startsWith("https://") ? (
											<a
												href={block.href}
												target="_blank"
												rel="noopener noreferrer"
												className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
												style={{ textDecorationLine: "underline" }}
											>
												{block.linkLabel}
											</a>
										) : (
											<Link
												href={block.href as Route}
												className="text-primary font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
												style={{ textDecorationLine: "underline" }}
											>
												{block.linkLabel}
											</Link>
										)}
										{block.text.split(block.linkLabel)[1]}
									</>
								) : (
									block.text
								)}
							</p>
						)
					case "note":
						return (
							<p
								key={key}
								className="border-border/70 bg-muted/40 mt-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] leading-[1.25]"
							>
								{block.text}
							</p>
						)
					case "ul":
						return (
							<ul key={key} className="list-disc space-y-0 pl-5 text-left">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ul>
						)
					case "ol":
						return (
							<ol key={key} className="list-decimal space-y-0 pl-5 text-left">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ol>
						)
					case "nestedFaq":
						return (
							<p key={key}>
								<button
									type="button"
									onClick={() => onNestedFaqClick?.(block.question)}
									className="text-primary text-left font-medium decoration-solid decoration-from-font underline-offset-2 hover:opacity-90"
									style={{ textDecorationLine: "underline" }}
								>
									{block.question}
								</button>
							</p>
						)
					case "table":
						return (
							<div key={key} className="border-border/70 mt-2 overflow-x-auto rounded-lg border">
								<table className="w-full min-w-[20rem] text-left text-[11px] leading-[1.25]">
									<thead className="bg-muted/50">
										<tr>
											{block.headers.map(header => (
												<th
													key={header}
													className="text-foreground border-border/60 border-b px-2 py-1 font-semibold"
												>
													{header}
												</th>
											))}
										</tr>
									</thead>
									<tbody>
										{block.rows.map(row => (
											<tr key={row.join("|")} className="border-border/50 border-b last:border-0">
												{row.map((cell, cellIndex) => (
													<td
														key={`${row[0]}-${cellIndex}`}
														className="text-muted-foreground px-2 py-1 align-top"
													>
														{cell}
													</td>
												))}
											</tr>
										))}
									</tbody>
								</table>
							</div>
						)
				}
			})}
		</div>
	)
}
