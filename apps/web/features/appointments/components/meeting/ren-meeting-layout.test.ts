import { describe, expect, it } from "vitest"

import { deriveRenMeetingLayout, type RenMediaTrack } from "./ren-meeting-layout"

const camera = (id: string): RenMediaTrack => ({ id, kind: "camera" })
const share = (id: string): RenMediaTrack => ({ id, kind: "screenShare" })

describe("deriveRenMeetingLayout", () => {
	it("keeps cameras in a grid when nobody is sharing", () => {
		expect(deriveRenMeetingLayout([camera("c1"), camera("c2")])).toEqual({
			mode: "participant-grid",
			stageTrackIds: [],
			stripTrackIds: ["c1", "c2"],
		})
	})

	it("makes one screen share the stage and cameras the bottom strip", () => {
		expect(deriveRenMeetingLayout([camera("c1"), share("s1")])).toEqual({
			mode: "screen-share-stage",
			stageTrackIds: ["s1"],
			stripTrackIds: ["c1"],
		})
	})

	it("splits concurrent screen shares across the upper stage", () => {
		expect(deriveRenMeetingLayout([camera("c1"), share("s1"), share("s2")])).toEqual({
			mode: "screen-share-grid",
			stageTrackIds: ["s1", "s2"],
			stripTrackIds: ["c1"],
		})
	})

	it("keeps a pinned screen share as the only large tile", () => {
		expect(deriveRenMeetingLayout([camera("c1"), share("s1"), share("s2")], "s2")).toEqual({
			mode: "pinned-stage",
			stageTrackIds: ["s2"],
			stripTrackIds: ["c1", "s1"],
		})
	})

	it("falls back to automatic selection when the pinned track disappears", () => {
		expect(deriveRenMeetingLayout([camera("c1"), share("s1")], "missing")).toEqual({
			mode: "screen-share-stage",
			stageTrackIds: ["s1"],
			stripTrackIds: ["c1"],
		})
	})
})
