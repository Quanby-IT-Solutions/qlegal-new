"use client"

import * as React from "react"

import { normalizeTemplateMarkup, type NotarialLetterDocument } from "@repo/contracts"

import { CtcLetterhead } from "@/features/legal-templates/components/copy-request-verification-form-dialog"

/**
 * RON-148: live preview of any Inspection / Reproduction document. It renders the same block
 * model the backend draws on the RON-140 branded letterhead, so the preview, the stored PDF and
 * the email attachment always carry the same wording, sections and checkboxes.
 */
export function NotarialLetterPreview({
	document,
	signatureImageDataUrl,
}: {
	document: NotarialLetterDocument
	signatureImageDataUrl?: string | null
}) {
	const blocks = normalizeTemplateMarkup(document.blocks)
	return (
		<div
			className="max-w-204 w-full shrink-0 bg-white px-8 py-10 font-sans text-[10pt] leading-relaxed text-black shadow-lg sm:px-14"
			data-testid="notarial-letter-preview"
		>
			<CtcLetterhead />
			{blocks.map((block, i) => {
				const key = `${block.type}-${i}`
				switch (block.type) {
					case "title":
						return (
							<p key={key} className="mb-3 text-center text-[11pt] font-bold">
								{block.text}
							</p>
						)
					case "subtitle":
						return (
							<p key={key} className="mb-4 text-center font-semibold">
								{block.text}
							</p>
						)
					case "heading":
						return (
							<p key={key} className="mb-1 mt-4 font-bold">
								{block.text}
							</p>
						)
					case "subheading":
						return (
							<p key={key} className="mb-1 mt-2 font-semibold">
								{block.text}
							</p>
						)
					case "rows":
						return (
							<div key={key} className="mb-3 space-y-0.5">
								{block.rows.map(row => (
									<div key={row.label}>
										{row.label}: {row.value}
									</div>
								))}
							</div>
						)
					case "para":
						return (
							<p
								key={key}
								className={block.bold ? "mb-3 text-justify font-bold" : "mb-3 text-justify"}
							>
								{block.text}
							</p>
						)
					case "check":
						return (
							<div
								key={key}
								className="mb-1 ml-3 flex items-start gap-2"
								data-checked={block.checked}
							>
								<span
									aria-hidden
									className="mt-[0.2em] inline-flex size-3 shrink-0 items-center justify-center border border-black text-[8px] leading-none"
								>
									{block.checked ? "✓" : ""}
								</span>
								<span>{block.text}</span>
							</div>
						)
					case "numbered":
						return (
							<ol key={key} className="mb-3 list-decimal space-y-1 pl-7 text-justify">
								{block.items.map(item => (
									<li key={item}>{item}</li>
								))}
							</ol>
						)
					case "lines":
						return (
							<div key={key} className="mb-4 leading-snug">
								{block.lines.map((line, j) => (
									<div key={`${line}-${j}`}>{line || "\u00a0"}</div>
								))}
							</div>
						)
					case "signature":
						return (
							<div key={key} className="mb-4 mt-4">
								{signatureImageDataUrl ? (
									// eslint-disable-next-line @next/next/no-img-element -- data URL from the signature pad
									<img
										src={signatureImageDataUrl}
										alt="Signature of the requesting party"
										className="mb-1 h-16 w-auto object-contain"
									/>
								) : (
									<div className="h-10" />
								)}
								<div className="w-56 border-t border-black" />
								<div className="font-semibold">{block.name}</div>
								{block.lines.map(line => (
									<div key={line}>{line}</div>
								))}
							</div>
						)
				}
			})}
		</div>
	)
}
