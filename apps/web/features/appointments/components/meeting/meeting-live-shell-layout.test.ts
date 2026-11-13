import { describe, expect, it } from "vitest"

import {
	meetingLiveShellClassName,
	meetingLiveStageCardClassName,
	meetingSidebarColumnClassName,
	meetingVideoColumnClassName,
	meetingVideoSidebarGridClassName,
} from "./meeting-live-shell-layout"

describe("meeting live shell layout", () => {
	it("lets the mobile session page scroll and reserves a tall video stage", () => {
		expect(meetingLiveShellClassName).toContain("min-h-dvh")
		expect(meetingLiveShellClassName).toContain("overflow-y-auto")
		expect(meetingLiveShellClassName).toContain("overflow-x-hidden")
		expect(meetingLiveShellClassName).toContain("lg:h-dvh")
		expect(meetingLiveShellClassName).toContain("lg:max-h-dvh")
		expect(meetingLiveShellClassName).toContain("lg:overflow-hidden")
		expect(meetingLiveShellClassName).not.toContain("flex-col overflow-hidden")

		expect(meetingLiveStageCardClassName).toContain("overflow-x-hidden")
		expect(meetingLiveStageCardClassName).toContain("lg:overflow-hidden")

		expect(meetingVideoSidebarGridClassName).toContain(
			"grid-rows-[auto_minmax(min(50vh,28rem),1fr)]"
		)
		expect(meetingVideoSidebarGridClassName).not.toContain("minmax(0,1.15fr)")
		expect(meetingVideoSidebarGridClassName).toContain("lg:grid-rows-1")
		expect(meetingVideoSidebarGridClassName).toContain("lg:overflow-hidden")

		expect(meetingVideoColumnClassName).toContain("min-h-[min(50vh,24rem)]")
		expect(meetingVideoColumnClassName).toContain("pt-11")
		expect(meetingVideoColumnClassName).toContain("lg:min-h-0")
		expect(meetingVideoColumnClassName).toContain("lg:pt-0")

		expect(meetingSidebarColumnClassName).toContain("min-h-[min(50vh,28rem)]")
		expect(meetingSidebarColumnClassName).toContain("lg:min-h-0")
	})
})
