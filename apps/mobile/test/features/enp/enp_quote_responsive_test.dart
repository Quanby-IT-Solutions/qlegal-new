import 'package:flutter/material.dart';
import 'package:mobile/features/enp/presentation/enp_quote_document_type.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_quote_sheet.dart';

import 'enp_appointments_test.dart' show review;

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    await (FontLoader('Montserrat')..addFont(
          rootBundle.load('assets/fonts/montserrat/Montserrat-Regular.ttf'),
        ))
        .load();
  });

  Future<void> mount(
    WidgetTester tester, {
    bool consultation = false,
    Size size = const Size(320, 700),
    double textScale = 2,
  }) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = size;
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpWidget(
      MaterialApp(
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppL10n.supportedLocales,
        theme: AppTheme.light(),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(textScale)),
          child: child!,
        ),
        home: EnpQuoteSheet(
          record: EnpRecord(
            review({
              if (consultation) 'appointmentPurpose': 'consultation',
              'title': 'Affidavit with a long document title for the client',
              'files': consultation
                  ? []
                  : [
                      {
                        'fileObjectId': 'file-1',
                        'feeRemarks': 'Standard Rate',
                        'displayName':
                            'Affidavit-of-loss-document-with-a-long-filename.pdf',
                        'documentType': 'Affidavit',
                        'notarizationType': 'signature_witnessing',
                        'feePhp': 500,
                      },
                    ],
            }),
          ),
          onSend: (_) async {},
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  testWidgets('document dropdowns fit a small phone with large text', (
    tester,
  ) async {
    await mount(tester);
    expect(tester.takeException(), isNull);
    final act = find.widgetWithText(
      DropdownButtonFormField<String>,
      'Notarial act',
    );
    await tester.scrollUntilVisible(
      act.hitTestable(),
      180,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(act);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Signature Witnessing').last);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final mode = find.widgetWithText(
      DropdownButtonFormField<String>,
      'Signing mode',
    );
    await tester.scrollUntilVisible(
      mode.hitTestable(),
      180,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(mode);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await tester.tap(find.text('Pre-signed').last);
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
  });

  testWidgets('schedule button has a phone-sized touch target', (tester) async {
    await mount(tester, size: const Size(390, 844), textScale: 1);
    final schedule = find.byKey(const ValueKey('file-1-schedule-1'));
    await tester.scrollUntilVisible(
      schedule.hitTestable(),
      180,
      scrollable: find.byType(Scrollable).first,
    );
    expect(tester.getSize(schedule).height, greaterThanOrEqualTo(48));
  });

  testWidgets(
    'consultation fields are spaced and submission stays reachable with keyboard',
    (tester) async {
      await mount(tester, consultation: true);
      final duration = find.byType(DropdownButtonFormField<int>);
      final fee = find.widgetWithText(TextFormField, 'Consultation fee (PHP)');
      await tester.scrollUntilVisible(
        fee,
        180,
        scrollable: find.byType(Scrollable).first,
      );
      expect(
        tester.getTopLeft(fee).dy - tester.getBottomLeft(duration).dy,
        greaterThanOrEqualTo(16),
      );
      await tester.tap(fee);
      tester.view.viewInsets = const FakeViewPadding(bottom: 300);
      await tester.pumpAndSettle();
      await tester.enterText(fee, '500');
      final send = find.widgetWithText(FilledButton, 'Send quote to client');
      // A consultation quote carries the lawyer's eight-point acknowledgment above Send
      // (10/13), which at 2x text on 320 wide runs past 50 steps of 120.
      await tester.scrollUntilVisible(
        send.hitTestable(),
        400,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      expect(tester.getBottomLeft(send).dy, lessThanOrEqualTo(400));
      expect(tester.getSize(send).height, greaterThanOrEqualTo(48));
      expect(tester.takeException(), isNull);
    },
  );
  for (final size in [const Size(390, 844), const Size(844, 390)]) {
    testWidgets('document form stays reachable at $size', (tester) async {
      await mount(tester, size: size, textScale: 1);
      final act = find.widgetWithText(
        DropdownButtonFormField<String>,
        'Notarial act',
      );
      await tester.scrollUntilVisible(
        act.hitTestable(),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      expect(tester.getTopLeft(act).dx, greaterThanOrEqualTo(16));
      expect(tester.getBottomRight(act).dx, lessThanOrEqualTo(size.width - 16));
      await tester.tap(act);
      await tester.pumpAndSettle();
      // RON-127: a certified true copy is not quoted from a review.
      expect(find.text('Copy Certification'), findsNothing);
      await tester.tap(find.text('Signature Witnessing').last);
      await tester.pumpAndSettle();
      final send = find.widgetWithText(FilledButton, 'Send quote to client');
      await tester.scrollUntilVisible(
        send.hitTestable(),
        150,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(send);
      await tester.pumpAndSettle();
      expect(tester.getBottomRight(send).dy, lessThanOrEqualTo(size.height));
      expect(tester.getSize(send).height, greaterThanOrEqualTo(48));
      expect(tester.takeException(), isNull);
    });
  }
  testWidgets('document type search works with large text and keyboard', (
    tester,
  ) async {
    await mount(tester);
    final picker = find.descendant(
      of: find.byType(EnpQuoteDocumentType),
      matching: find.byType(OutlinedButton),
    );
    await tester.ensureVisible(picker);
    await tester.tap(picker);
    await tester.pumpAndSettle();
    final search = find.descendant(
      of: find.byType(Dialog),
      matching: find.byType(TextField),
    );
    await tester.tap(search);
    tester.view.viewInsets = const FakeViewPadding(bottom: 300);
    await tester.pumpAndSettle();
    await tester.enterText(search, 'General Power');
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('General Power of Attorney'));
    await tester.pumpAndSettle();
    expect(
      find.text('General Power of Attorney').hitTestable(),
      findsOneWidget,
    );
    await tester.tap(find.text('General Power of Attorney'));
    await tester.pumpAndSettle();
    expect(find.byType(Dialog), findsNothing);
    expect(find.text('General Power of Attorney'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
