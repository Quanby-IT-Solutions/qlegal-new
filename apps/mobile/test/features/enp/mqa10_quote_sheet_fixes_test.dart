import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/intl.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_fee_remarks.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';

/// What the MQA-10 device walk (2026-10-20, request 94C416A7) found on the lawyer's quote
/// sheet and appointment lists, one test per finding.
void main() {
  Future<void> mountSheet(
    WidgetTester tester, {
    Map<String, dynamic> file = const <String, dynamic>{},
  }) async {
    await tester.binding.setSurfaceSize(const Size(402, 874));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        home: EnpQuoteSheet(
          record: EnpRecord(<String, dynamic>{
            'id': 'review-1',
            'title': 'Affidavit',
            'clientName': 'Maria',
            'status': 'pending',
            'sessionMode': 'in_person',
            'files': <Map<String, dynamic>>[
              <String, dynamic>{
                'fileObjectId': 'file-1',
                'displayName': 'file-1.pdf',
                'documentType': 'Affidavit of Loss',
                'feePhp': 0,
                'edstCount': 0,
                ...file,
              },
            ],
          }),
          onSend: (_) async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  test(
    'F1: a disabled filled button on the lawyer theme reads as disabled',
    () {
      final ButtonStyle style = EnpTheme.from(
        ThemeData(fontFamily: 'Montserrat'),
      ).filledButtonTheme.style!;
      const Set<WidgetState> disabled = <WidgetState>{WidgetState.disabled};

      expect(
        style.backgroundColor!.resolve(disabled),
        AppSemanticColors.disabledSurface,
      );
      expect(
        style.foregroundColor!.resolve(disabled),
        AppSemanticColors.disabledForeground,
      );
      expect(style.backgroundColor!.resolve(<WidgetState>{}), EnpTheme.primary);
      expect(style.foregroundColor!.resolve(<WidgetState>{}), Colors.white);
    },
  );

  testWidgets('F2: the confirmation ticks are set in the form body size', (
    WidgetTester tester,
  ) async {
    await mountSheet(tester);
    final BuildContext context = tester.element(
      find.byType(CheckboxListTile).first,
    );
    final double body = Theme.of(context).textTheme.bodyMedium!.fontSize!;

    for (final Element tile in find.byType(CheckboxListTile).evaluate()) {
      final RenderParagraph label = tester.renderObject<RenderParagraph>(
        find
            .descendant(
              of: find.byWidget(tile.widget),
              matching: find.byType(RichText),
            )
            .first,
      );
      expect(label.text.style?.fontSize, body);
    }
  });

  testWidgets('F3: a long ₱0 reason wraps instead of being cut off', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: EnpTheme.from(AppTheme.light()),
        home: Scaffold(
          body: SingleChildScrollView(
            padding: const EdgeInsets.all(16),
            child: EnpQuoteFeeRemarks(
              controller: TextEditingController(),
              enabled: true,
              onChanged: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final AppL10n l10n = tester.element(find.byType(EnpQuoteFeeRemarks)).l10n;
    RenderParagraph label(String text) => tester.renderObject<RenderParagraph>(
      find.descendant(
        of: find.widgetWithText(ActionChip, text),
        matching: find.byType(RichText),
      ),
    );
    // The chip's own text style holds a label to one line and fades the rest; the
    // reason must escape that and fit whole.
    final RenderParagraph retainer = label(l10n.enpQuoteFeeReasonRetainer);
    expect(retainer.maxLines, isNot(1));
    expect(retainer.didExceedMaxLines, isFalse);
    expect(
      retainer.size.height,
      greaterThan(label(l10n.enpQuoteFeeReasonCourtesy).size.height),
    );
    expect(tester.takeException(), isNull);
  });

  group('F4: the schedule never opens on a time that has passed', () {
    String shown(DateTime at) => DateFormat('MMM d, yyyy · h:mm a').format(at);

    testWidgets('a saved slot in the past falls back to the next hour', (
      WidgetTester tester,
    ) async {
      final DateTime past = DateTime.now().subtract(const Duration(minutes: 5));
      final DateTime now = DateTime.now();
      final DateTime nextHour = DateTime(
        now.year,
        now.month,
        now.day,
        now.hour + 1,
      );
      await mountSheet(
        tester,
        file: <String, dynamic>{
          'sessionSignerSlots': <Map<String, dynamic>>[
            <String, dynamic>{'scheduledAt': past.toUtc().toIso8601String()},
            <String, dynamic>{'scheduledAt': past.toUtc().toIso8601String()},
          ],
        },
      );

      expect(find.textContaining(shown(past)), findsNothing);
      expect(find.textContaining(shown(nextHour)), findsOneWidget);
    });

    testWidgets('a saved slot in the future is kept', (
      WidgetTester tester,
    ) async {
      final DateTime future = DateTime.now().add(const Duration(days: 3));
      final DateTime at = DateTime(future.year, future.month, future.day, 10);
      await mountSheet(
        tester,
        file: <String, dynamic>{
          'sessionSignerSlots': <Map<String, dynamic>>[
            <String, dynamic>{'scheduledAt': at.toUtc().toIso8601String()},
            <String, dynamic>{'scheduledAt': at.toUtc().toIso8601String()},
          ],
        },
      );

      expect(find.textContaining(shown(at)), findsOneWidget);
    });
  });

  test(
    'F5: a status neither map knows reads as a label, not the raw value',
    () {
      EnpRecord row(String status) =>
          EnpRecord(<String, dynamic>{'id': 'x', 'status': status});

      expect(row('draft').statusLabel, 'Draft');
      expect(row('pending_signature').statusLabel, 'Pending signature');
      expect(row('quote_sent').statusLabel, 'Quoted');
    },
  );
}
