import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/delivery/domain/delivery_readiness.dart';

/// NPR-5 — completion tells the truth about what exists.
///
/// The delivery surface answered one question: is there a file id to fetch? Six different
/// server states produce "no", and they are not the same thing to tell a client. The one
/// that matters most is an unsealed original: presented as notarised, it is a client taking
/// an unnotarised PDF to a bank.
void main() {
  group('NPR5 — an original is never described as notarised', () {
    test('a source file with no seal reads as the original', () {
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{'documentFileId': 'file-1'},
      );

      expect(state, DeliveryReadiness.originalOnly);
      expect(state.isNotarized, isFalse);
      expect(
        state.allowsExport,
        isFalse,
        reason: 'exporting it would hand over an unnotarised PDF as a notarised one',
      );
    });

    test('only a published seal counts as notarised', () {
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{
          'documentFileId': 'file-1',
          'notarizedFileObjectId': 'sealed-1',
        },
      );

      expect(state, DeliveryReadiness.sealedReady);
      expect(state.isNotarized, isTrue);
      expect(state.allowsExport, isTrue);
    });

    test('a blank seal id is not a seal', () {
      expect(
        DeliveryReadiness.fromJson(<String, Object?>{
          'documentFileId': 'file-1',
          'notarizedFileObjectId': '   ',
        }),
        DeliveryReadiness.originalOnly,
      );
    });
  });

  group('NPR5 — finalization in progress is progress, not readiness', () {
    test('the server saying the PDF is not ready reads as processing', () {
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{'notarizedPdfReady': false},
      );

      expect(state, DeliveryReadiness.processing);
      expect(state.isNotarized, isFalse);
      expect(state.resolvesByRefreshing, isTrue);
    });

    test('a row naming nothing at all is still processing, not ready', () {
      expect(
        DeliveryReadiness.fromJson(<String, Object?>{'appointmentId': 'a-1'}),
        DeliveryReadiness.processing,
      );
    });
  });

  group('NPR5 — each refusal keeps its own reason', () {
    test('a voided entry outranks everything, including a published seal', () {
      // The artefact still exists; it is no longer a valid output. Offering it for export
      // because the bytes are there would hand over a voided instrument.
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{
          'notarizedFileObjectId': 'sealed-1',
          'registryStatus': 'void',
        },
      );

      expect(state, DeliveryReadiness.voided);
      expect(state.allowsExport, isFalse);
    });

    test('an unauthorized caller is not told the document is unready', () {
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{
          'authorized': false,
          'notarizedFileObjectId': 'sealed-1',
        },
      );

      expect(state, DeliveryReadiness.unauthorized);
      expect(state.resolvesByRefreshing, isFalse);
    });

    test('refusal, unpublished and scan-blocked share one remedy and one state', () {
      for (final Map<String, Object?> row in <Map<String, Object?>>[
        <String, Object?>{'refused': true},
        <String, Object?>{'published': false},
        <String, Object?>{'scanBlocked': true},
      ]) {
        expect(
          DeliveryReadiness.fromJson(row),
          DeliveryReadiness.refused,
          reason: row.keys.first,
        );
      }
    });

    test('a refused seal never falls back to the original', () {
      // The ticket's technical note, asserted directly.
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{'refused': true, 'documentFileId': 'file-1'},
      );

      expect(state, DeliveryReadiness.refused);
      expect(state, isNot(DeliveryReadiness.originalOnly));
      expect(state.allowsExport, isFalse);
    });
  });

  group('NPR5 — every state says something different', () {
    test('an empty row is unknown, and unknown is never ready', () {
      final DeliveryReadiness state = DeliveryReadiness.fromJson(
        <String, Object?>{},
      );

      expect(state, DeliveryReadiness.unknown);
      expect(state.isNotarized, isFalse);
      expect(state.allowsExport, isFalse);
      expect(state.resolvesByRefreshing, isTrue);
    });

    testWidgets('no two states share a sentence', (WidgetTester tester) async {
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final List<String> labels = DeliveryReadiness.values
          .map((DeliveryReadiness s) => s.labelOf(l10n))
          .toList();

      expect(
        labels.toSet().length,
        labels.length,
        reason:
            'a shared sentence is how "not ready" and "belongs to another account" '
            'became the same message',
      );
      // And the original's label must not borrow the word.
      expect(
        DeliveryReadiness.originalOnly.labelOf(l10n).toLowerCase(),
        contains('not been notarised'),
      );
    });
  });
}
