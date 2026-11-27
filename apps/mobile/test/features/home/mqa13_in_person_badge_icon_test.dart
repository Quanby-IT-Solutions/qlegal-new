import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/home/domain/home_summary.dart';

/// MQA-13 (iOS walk, 2026-11-06, `1106-59`): the "In person" chip drew the rotating-arrows
/// icon of the in-progress tone, which MQA-7 had moved away from because it reads as
/// loading. An in-person booking is an appointment, so the chip shows one.
void main() {
  test(
    'MQA13-chip an in-person row badges as an appointment, not as loading',
    () {
      const HomeDocument row = HomeDocument(
        id: 'a1',
        title: 'Remote test',
        status: HomeDocumentStatus.inProgress,
        plainStatus: PlainStatus.waitingForNotary,
        isInPerson: true,
      );
      expect(row.badgeIcon, inPersonBadgeIcon);
      expect(row.badgeIcon, isNot(Icons.autorenew));
    },
  );

  test('MQA13-chip other rows keep their status icon', () {
    const HomeDocument row = HomeDocument(
      id: 'a2',
      title: 'Deed',
      status: HomeDocumentStatus.inProgress,
      plainStatus: PlainStatus.cancelled,
    );
    expect(row.badgeIcon, PlainStatus.cancelled.badgeIcon);
  });
}
