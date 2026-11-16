import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import { SessionRecordingsPanel } from "./session-recordings-panel"

vi.mock("@/features/recordings/components/recording-preview-dialog", () => ({
	RecordingPreviewDialog: () => null,
}))

const here = path.dirname(fileURLToPath(import.meta.url))

const recording = {
	id: "rec-1",
	appointmentId: "apt-1",
	appointmentTitle: "Deed",
	fileObjectId: "file-1",
	fileName: "Session recording 2026-11-14T01:00:00.000Z",
	linkedAt: "2026-11-14T01:00:00.000Z",
	sizeBytes: 100,
}

function segment(index: number) {
	return {
		...recording,
		id: `rec-${index}`,
		fileObjectId: `file-${index}`,
		fileName: `Session recording segment ${index}`,
		linkedAt: `2026-11-14T0${index}:00:00.000Z`,
	}
}

describe("SessionRecordingsPanel plural copy", () => {
	it("uses plural empty and header copy for the appointment panel and the library", () => {
		const { unmount } = render(
			<SessionRecordingsPanel recordings={[]} getRecordingHref={id => `/files/${id}`} />
		)
		expect(
			screen.getByText(
				"No recordings yet. One or more recordings are saved with this appointment when the notary ends the session."
			)
		).toBeInTheDocument()
		expect(
			screen.getByText(
				"All recordings from this appointment appear here after the notary ends the session."
			)
		).toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Recordings" })).toBeInTheDocument()
		unmount()

		render(
			<SessionRecordingsPanel
				variant="library"
				recordings={[]}
				getRecordingHref={id => `/files/${id}`}
			/>
		)
		expect(
			screen.getByText(
				"No recordings yet. When a live session ends, its recordings will appear here for playback and download."
			)
		).toBeInTheDocument()
		expect(screen.queryByText(/No recording yet/)).not.toBeInTheDocument()
		expect(screen.queryByText(/One recording per appointment/)).not.toBeInTheDocument()
		expect(screen.queryByText(/One continuous session recording/)).not.toBeInTheDocument()
	})

	it("renders zero, one, and many segments in the given order", () => {
		const { rerender } = render(
			<SessionRecordingsPanel
				recordings={[]}
				showHeader={false}
				getRecordingHref={id => `/files/${id}`}
			/>
		)
		expect(screen.getByText(/No recordings yet/)).toBeInTheDocument()

		rerender(
			<SessionRecordingsPanel
				recordings={[segment(1)]}
				showHeader={false}
				getRecordingHref={id => `/files/${id}`}
			/>
		)
		expect(screen.getAllByRole("button", { name: /^view$/i })).toHaveLength(1)
		expect(screen.getByText("Session recording segment 1")).toBeInTheDocument()

		rerender(
			<SessionRecordingsPanel
				recordings={[segment(1), segment(2), segment(3)]}
				showHeader={false}
				getRecordingHref={id => `/files/${id}`}
			/>
		)
		expect(screen.getAllByRole("button", { name: /^view$/i })).toHaveLength(3)
		const names = screen.getAllByText(/Session recording segment/).map(node => node.textContent)
		expect(names).toEqual([
			"Session recording segment 1",
			"Session recording segment 2",
			"Session recording segment 3",
		])
	})

	it("does not keep the old singular panel copy in source", () => {
		const source = readFileSync(path.join(here, "session-recordings-panel.tsx"), "utf8")
		expect(source).not.toContain("No recording yet")
		expect(source).not.toContain("One recording per appointment")
		expect(source).not.toContain("One continuous session recording")
		expect(source).toContain("One or more recordings")
		expect(source).toContain("All recordings from this appointment")
	})

	it("does not leave singular-only recording copy on the meeting and library surfaces", () => {
		const meeting = readFileSync(path.join(here, "../appointment-meeting-content.tsx"), "utf8")
		const library = readFileSync(
			path.join(here, "../../../recordings/components/recordings-content.tsx"),
			"utf8"
		)
		const banner = readFileSync(path.join(here, "meeting-recording-status-banner.tsx"), "utf8")
		const leftovers = [
			meeting.includes("The session recording is in Session Recordings.")
				? "appointment-meeting-content.tsx: The session recording is in Session Recordings."
				: null,
			library.includes("the recording appears here")
				? "recordings-content.tsx: the recording appears here"
				: null,
			library.includes("continuous video and screen-sharing recording, which is")
				? "recordings-content.tsx: continuous video and screen-sharing recording"
				: null,
			banner.includes("the session recording continues")
				? "meeting-recording-status-banner.tsx: the session recording continues"
				: null,
		].filter((line): line is string => Boolean(line))

		expect(leftovers).toEqual([])
		const adminPage = readFileSync(
			path.join(here, "../../../../app/(admin)/admin/recording-extensions/page.tsx"),
			"utf8"
		)
		expect(adminPage).not.toContain("keep a recording accessible")
		expect(adminPage).toContain("One payment covers all of its recordings")
		expect(library).not.toContain('title="Choose a recording"')
		const reviewDetail = readFileSync(
			path.join(
				here,
				"../../../document-review/components/document-review-detail-page-content.tsx"
			),
			"utf8"
		)
		expect(reviewDetail).not.toContain("access the session recording after")
		expect(banner).not.toContain("the session recording keeps running")
		expect(banner).toContain("recording for this session continues")
	})
})
