import { describe, expect, it } from "vitest"

import {
	canAccessRenSessionRecording,
	requireMeetingScreenShareForParticipant,
	shouldAutoStartRenRoomRecording,
} from "./ren-recording-preference.js"

describe("requireMeetingScreenShareForParticipant", () => {
	it("requires share only for the party that opted into recording", () => {
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				participantRole: "client",
				clientRecordingRequested: true,
				enpRecordingRequested: false,
				canShareScreen: true,
			})
		).toBe(true)
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				participantRole: "enp",
				clientRecordingRequested: true,
				enpRecordingRequested: false,
				canShareScreen: true,
			})
		).toBe(false)
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				participantRole: "enp",
				clientRecordingRequested: false,
				enpRecordingRequested: true,
				canShareScreen: true,
			})
		).toBe(true)
	})

	it("does not require share when neither party opted in", () => {
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				participantRole: "client",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
				canShareScreen: true,
			})
		).toBe(false)
	})

	it("skips share for in-person, consultation, hearings, and devices without share", () => {
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "in_person",
				participantRole: "client",
				clientRecordingRequested: true,
				canShareScreen: true,
			})
		).toBe(false)
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				participantRole: "client",
				clientRecordingRequested: true,
				canShareScreen: true,
			})
		).toBe(false)
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				kind: "commission_hearing",
				participantRole: "client",
				clientRecordingRequested: true,
				canShareScreen: true,
			})
		).toBe(false)
		expect(
			requireMeetingScreenShareForParticipant({
				sessionMode: "remote",
				participantRole: "client",
				clientRecordingRequested: true,
				canShareScreen: false,
			})
		).toBe(false)
	})
})

describe("shouldAutoStartRenRoomRecording", () => {
	it("starts when either party opted in", () => {
		expect(
			shouldAutoStartRenRoomRecording({
				sessionMode: "remote",
				clientRecordingRequested: true,
				enpRecordingRequested: false,
			})
		).toBe(true)
		expect(
			shouldAutoStartRenRoomRecording({
				sessionMode: "hybrid",
				clientRecordingRequested: false,
				enpRecordingRequested: true,
			})
		).toBe(true)
	})

	it("does not start when neither opted in", () => {
		expect(
			shouldAutoStartRenRoomRecording({
				sessionMode: "remote",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			})
		).toBe(false)
	})

	it("keeps commission hearing auto-record and skips consultation / in-person", () => {
		expect(
			shouldAutoStartRenRoomRecording({
				sessionMode: "remote",
				kind: "commission_hearing",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			})
		).toBe(true)
		expect(
			shouldAutoStartRenRoomRecording({
				sessionMode: "remote",
				appointmentPurpose: "consultation",
				clientRecordingRequested: true,
				enpRecordingRequested: true,
			})
		).toBe(false)
		expect(
			shouldAutoStartRenRoomRecording({
				sessionMode: "in_person",
				clientRecordingRequested: true,
				enpRecordingRequested: true,
			})
		).toBe(false)
	})
})

describe("canAccessRenSessionRecording", () => {
	it("allows both appointment parties when either party opted in", () => {
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "enp",
				clientRecordingRequested: false,
				enpRecordingRequested: true,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "client",
				clientRecordingRequested: false,
				enpRecordingRequested: true,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "hybrid",
				viewerRole: "client",
				clientRecordingRequested: true,
				enpRecordingRequested: false,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "hybrid",
				viewerRole: "enp",
				clientRecordingRequested: true,
				enpRecordingRequested: false,
			})
		).toBe(true)
	})

	it("keeps legacy access when neither flag is set", () => {
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "enp",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "client",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "guest",
				clientRecordingRequested: false,
				enpRecordingRequested: false,
			})
		).toBe(false)
	})

	it("allows both when both opted in; guests never access", () => {
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "enp",
				clientRecordingRequested: true,
				enpRecordingRequested: true,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "client",
				clientRecordingRequested: true,
				enpRecordingRequested: true,
			})
		).toBe(true)
		expect(
			canAccessRenSessionRecording({
				sessionMode: "remote",
				viewerRole: "guest",
				clientRecordingRequested: true,
				enpRecordingRequested: true,
			})
		).toBe(false)
	})
})
