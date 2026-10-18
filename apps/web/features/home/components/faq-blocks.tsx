import type { Route } from "next"
import Link from "next/link"

import { cn } from "@/core/lib/utils"
import type { FaqBlock } from "@/features/home/lib/faq-content"
import { faqSectionId } from "@/features/home/lib/faq-section-utils"

export function FaqBlocks({
	blocks,
	withSectionIds = false,
}: {
	blocks: FaqBlock[]
	withSectionIds?: boolean
}) {
	return (
		<div className="space-y-3">
			{blocks.map((block, index) => {
				const key = `${block.type}-${index}`
				switch (block.type) {
					case "h":
						return (
							<p
								key={key}
								id={withSectionIds ? faqSectionId(block.text) : undefined}
								className={cn(
									"text-foreground pt-1 text-sm font-semibold tracking-tight first:pt-0",
									withSectionIds && "scroll-mt-3"
								)}
							>
								{block.text}
							</p>
						)
					case "p":
						return (
							<p key={key} className="text-justify">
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
								className="border-border/70 bg-muted/40 text-foreground/90 rounded-lg border px-3 py-2 text-justify text-sm leading-relaxed"
							>
								{block.text}
							</p>
						)
					case "ul":
						return (
							<ul key={key} className="list-disc space-y-1.5 pl-5 text-justify">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ul>
						)
					case "ol":
						return (
							<ol key={key} className="list-decimal space-y-1.5 pl-5 text-justify">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ol>
						)
					case "table":
						return (
							<div key={key} className="border-border/70 overflow-x-auto rounded-lg border">
								<table className="w-full min-w-[20rem] text-left text-sm">
									<thead className="bg-muted/50">
										<tr>
											{block.headers.map(header => (
												<th
													key={header}
													className="text-foreground border-border/60 border-b px-3 py-2 font-semibold"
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
														className="text-muted-foreground px-3 py-2 align-top"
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
