import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// CON-DEV-19 (PAL-108): the iOS permission prompts named "QLegal" in the NotarioPH build.
///
/// iOS has one scheme and one Info.plist for every brand (no flavors, no per-scheme
/// `InfoPlist.strings`), so a usage string cannot follow the build's name. It names no
/// product at all instead, the way the macOS plist already does, and still says what the
/// permission is for.
void main() {
  final String plist = File('ios/Runner/Info.plist').readAsStringSync();
  final Map<String, String> usage = <String, String>{
    for (final RegExpMatch m in RegExp(
      r'<key>(NS\w+UsageDescription)</key>\s*<string>([^<]*)</string>',
    ).allMatches(plist))
      m.group(1)!: m.group(2)!,
  };

  test('CONDEV19-T01 — no iOS permission prompt names a product', () {
    expect(
      usage.keys,
      containsAll(<String>[
        'NSCameraUsageDescription',
        'NSFaceIDUsageDescription',
        'NSMicrophoneUsageDescription',
        'NSLocationWhenInUseUsageDescription',
      ]),
    );
    for (final MapEntry<String, String> entry in usage.entries) {
      expect(entry.value, isNot(contains('QLegal')), reason: entry.key);
      expect(entry.value, isNot(contains('NotarioPH')), reason: entry.key);
    }
  });

  test('CONDEV19-T02 — each prompt still says what the permission is for', () {
    expect(usage['NSCameraUsageDescription'], contains('government ID'));
    // MQA-13 L (iOS, 2026-11-06): the first time the camera is asked for is on Scan, so
    // the prompt has to say it scans QR codes, not only ID photos and session video.
    expect(usage['NSCameraUsageDescription'], contains('QR codes'));
    expect(usage['NSFaceIDUsageDescription'], contains('unlock'));
    expect(
      usage['NSMicrophoneUsageDescription'],
      contains('speak with your notary'),
    );
    expect(
      usage['NSLocationWhenInUseUsageDescription'],
      contains('in the Philippines'),
    );
  });
}
