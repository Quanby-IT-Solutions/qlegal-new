/**
 * How a personal template looks as a document: the same rules style the editor's page and
 * the printed PDF, so what the ENP edits is what they export.
 *
 * `scope` prefixes every selector, so the editor can confine them to its page.
 */
export function personalTemplateDocumentCss(scope = ""): string {
	const s = (selector: string) =>
		selector
			.split(",")
			.map(part => `${scope} ${part.trim()}`.trim())
			.join(", ")
	return `
${s("")} {
	font-family: "Times New Roman", Times, serif;
	font-size: 12pt;
	line-height: 1.5;
	color: #000;
	position: relative;
	isolation: isolate;
}
${s("p")} { margin: 0 0 6pt; }
${s("p, h1, h2, h3, h4, li, td, th")} { position: relative; }
${s("p:empty::after")} { content: "\\00a0"; }
${s("h1, h2, h3, h4")} { font-weight: bold; line-height: 1.25; margin: 0.75em 0 0.5em; }
${s("h1")} { font-size: 18pt; }
${s("h2")} { font-size: 15pt; }
${s("h3")} { font-size: 13pt; }
${s("h4")} { font-size: 12pt; }
${s("ul, ol")} { margin: 0 0 0.75em; padding-left: 1.75em; }
${s("ul")} { list-style: disc; }
${s("ol")} { list-style: decimal; }
${s("li > p")} { margin: 0; }
${s("blockquote")} { margin: 0 0 0.75em 1.5em; }
${s("hr")} { border: 0; border-top: 1px solid #000; margin: 1em 0; }
${s("table")} { border-collapse: collapse; width: 100%; margin: 0 0 0.75em; table-layout: fixed; }
${s("th, td")} { border: 1px solid #000; padding: 4px 6px; vertical-align: top; }
${s("th")} { font-weight: bold; }
${s("td > p, th > p")} { margin: 0; }
${s("table.pt-borderless th, table.pt-borderless td")} { border: none; }
${s("img")} { max-width: 100%; height: auto; vertical-align: bottom; }
${s("a")} { color: inherit; text-decoration: underline; }
`
}

function escapeHtml(text: string): string {
	return text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`)
}

/**
 * Opens the browser's print dialog for the document alone, on letter paper with one-inch
 * margins; "Save as PDF" there produces the PDF. The title becomes the suggested file name.
 *
 * Browsers print their own header and footer (date, title, URL, page number) in the page's
 * top and bottom margins. Those margins are zero here so there is no room for them, and the
 * one-inch space comes from a table header and footer, which repeat on every printed page.
 */
export function printPersonalTemplate({ title, html }: { title: string; html: string }) {
	const frame = document.createElement("iframe")
	frame.setAttribute("aria-hidden", "true")
	frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;"
	document.body.appendChild(frame)

	const frameDocument = frame.contentDocument
	const frameWindow = frame.contentWindow
	if (!frameDocument || !frameWindow) {
		frame.remove()
		throw new Error("Could not open the print preview.")
	}

	frameDocument.open()
	frameDocument.write(`<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
@page { size: letter; margin: 0 1in; }
html, body { margin: 0; background: #fff; }
.print-page { width: 100%; border-collapse: collapse; }
.print-page > thead > tr > td, .print-page > tfoot > tr > td { height: 1in; padding: 0; }
.print-page > tbody > tr > td { padding: 0; }
${personalTemplateDocumentCss(".print-content")}
</style>
</head>
<body><table class="print-page">
<thead><tr><td></td></tr></thead>
<tfoot><tr><td></td></tr></tfoot>
<tbody><tr><td><div class="print-content">${html}</div></td></tr></tbody>
</table></body>
</html>`)
	frameDocument.close()

	const cleanUp = () => window.setTimeout(() => frame.remove(), 500)
	frameWindow.addEventListener("afterprint", cleanUp, { once: true })
	// Let inlined images decode before the print snapshot is taken.
	window.setTimeout(() => {
		frameWindow.focus()
		frameWindow.print()
	}, 250)
}
