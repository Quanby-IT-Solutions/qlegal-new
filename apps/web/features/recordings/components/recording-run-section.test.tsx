import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { MeetingRecording } from "@repo/contracts"

import type { RecordingRunGroup } from "../lib/group-recordings"
import { RecordingRunSection } from "./recording-run-section"

const recording = (n: number) => ({ id: `rec-${n}`, fileObjectId: `file-${n}` }) as MeetingRecording

function group(meetingNumber: number, parts = 2): RecordingRunGroup {
	return {
		run: meetingNumber,
		meetingNumber,
		recordings: Array.from({ length: parts }, (_, i) => recording(meetingNumber * 10 + i)),
		liveOnly: false,
		hasLive: false,
	}
}

describe("RecordingRunSection", () => {
	it("keeps one accessible name while open and closed, and carries the state in aria-expanded", async () => {
		render(
			<RecordingRunSection group={group(1)} isLatest={false}>
				<p>parts</p>
			</RecordingRunSection>
		)
		const toggle = screen.getByRole("button", {
			name: "Recordings of Meeting 1 (before reschedule)",
		})
		expect(toggle).toHaveAttribute("aria-expanded", "false")

		await userEvent.click(toggle)

		expect(toggle).toHaveAttribute("aria-expanded", "true")
		expect(toggle).toHaveAccessibleName("Recordings of Meeting 1 (before reschedule)")
	})

	it("has a 44px touch target", () => {
		render(
			<RecordingRunSection group={group(2)} isLatest>
				<p>parts</p>
			</RecordingRunSection>
		)
		const toggle = screen.getByRole("button", { name: "Recordings of Meeting 2" })
		expect(toggle.className).toContain("min-h-11")
		expect(toggle.className).toContain("min-w-11")
	})

	it("folds away when a newer meeting becomes the latest, and the new latest opens", () => {
		const { rerender } = render(
			<>
				<RecordingRunSection group={group(1)} isLatest>
					<p>one</p>
				</RecordingRunSection>
			</>
		)
		expect(screen.getByRole("button", { name: "Recordings of Meeting 1" })).toHaveAttribute(
			"aria-expanded",
			"true"
		)

		// A reschedule adds Meeting 2: Meeting 1 is no longer the latest.
		rerender(
			<>
				<RecordingRunSection group={group(2)} isLatest>
					<p>two</p>
				</RecordingRunSection>
				<RecordingRunSection group={group(1)} isLatest={false}>
					<p>one</p>
				</RecordingRunSection>
			</>
		)

		expect(screen.getByRole("button", { name: "Recordings of Meeting 2" })).toHaveAttribute(
			"aria-expanded",
			"true"
		)
		expect(
			screen.getByRole("button", { name: "Recordings of Meeting 1 (before reschedule)" })
		).toHaveAttribute("aria-expanded", "false")
	})

	it("shows Play all only when a handler is given and the meeting has several parts", () => {
		const onPlayAll = vi.fn()
		const { rerender } = render(
			<RecordingRunSection group={group(2)} isLatest onPlayAll={onPlayAll}>
				<p>parts</p>
			</RecordingRunSection>
		)
		expect(screen.getByRole("button", { name: "Play all parts of Meeting 2" })).toBeInTheDocument()

		rerender(
			<RecordingRunSection group={group(2)} isLatest>
				<p>parts</p>
			</RecordingRunSection>
		)
		expect(screen.queryByRole("button", { name: /Play all/ })).not.toBeInTheDocument()

		rerender(
			<RecordingRunSection group={group(2, 1)} isLatest onPlayAll={onPlayAll}>
				<p>parts</p>
			</RecordingRunSection>
		)
		expect(screen.queryByRole("button", { name: /Play all/ })).not.toBeInTheDocument()
	})
})
