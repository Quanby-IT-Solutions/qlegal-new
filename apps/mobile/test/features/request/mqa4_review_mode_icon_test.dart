import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/request/domain/appointment_purpose.dart';
import 'package:mobile/features/request/domain/notarial_act.dart';
import 'package:mobile/features/request/domain/request_draft.dart';
import 'package:mobile/features/request/presentation/widgets/request_choice_steps.dart';
import 'package:mobile/features/request/presentation/widgets/request_review_step.dart';
import 'package:mobile/shared/widgets/q_icon.dart';

/// MQA-4 (PAL-179): the review step's "How you'll meet" line drew a video camera for
/// every mode, so an in-person request was confirmed under a video-call icon. It now
/// uses the icon the mode step showed for the same choice.
void main() {
  Future<void> pumpReview(WidgetTester tester, SessionMode mode) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.light(),
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: Scaffold(
          body: SizedBox(
            height: 2000,
            child: RequestReviewStep(
              draft: RequestDraft(
                purpose: AppointmentPurpose.notarization,
                documents: const <RequestDocument>[
                  RequestDocument(
                    fileObjectIds: <String>['file-1'],
                    title: 'Affidavit of Loss',
                  ),
                ],
                mode: mode,
                clientRecordingRequested: false,
              ),
              fee: null,
              onConfirm: () {},
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
  }

  for (final SessionMode mode in SessionMode.values) {
    testWidgets('MQA4-T01 — the review line for ${mode.name} carries the mode '
        "step's icon", (WidgetTester tester) async {
      await pumpReview(tester, mode);
      final AppL10n l10n = await AppL10n.delegate.load(AppLocale.english);
      final Finder row = find.ancestor(
        of: find.text(l10n.reqReviewMode),
        matching: find.byType(Row),
      );
      final Iterable<String> icons = tester
          .widgetList<QIcon>(
            find.descendant(of: row.first, matching: find.byType(QIcon)),
          )
          .map((QIcon i) => i.asset);
      expect(icons, contains(RequestModeStep.iconFor(mode)));
    });
  }
}
