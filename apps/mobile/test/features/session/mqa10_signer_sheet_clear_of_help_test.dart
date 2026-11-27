import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/presentation/widgets/enp_session_documents_panel.dart';

import '../../support/harness.dart';

/// MQA-10 walk, 10/29 — the notary's "Assign signers" sheet in the REN room.
///
/// On the emulator (375x667) the Get help pill covered the right half of "Save signer
/// assignments", cutting its label to "Save signer assign". A modal sheet's `useSafeArea`
/// pads only the top and sides, so the sheet has to leave the reserved bottom inset
/// itself, as the app's other sheets do.
void main() {
  Future<void> openPicker(WidgetTester tester, {double textScale = 1}) async {
    await tester.binding.setSurfaceSize(kSmallestSupportedScreen);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    tester.platformDispatcher.textScaleFactorTestValue = textScale;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    final Dio dio = Dio()
      ..interceptors.add(
        InterceptorsWrapper(
          onRequest: (RequestOptions o, RequestInterceptorHandler h) {
            final Object data = o.path.endsWith('/attachments')
                ? <Object>[
                    <String, Object>{
                      'fileObjectId': 'doc',
                      'documentName': 'Document',
                      'doconchainProjectUuid': 'project',
                    },
                  ]
                : o.path.endsWith('/signer-participants')
                ? <Object>[
                    <String, Object>{
                      'userId': 'notary',
                      'displayName': 'Notary',
                      'role': 'enp',
                    },
                    <String, Object>{
                      'userId': 'principal',
                      'displayName': 'Principal',
                      'role': 'client',
                      'intendedSignerRole': 'principal',
                    },
                  ]
                : <String, Object>{'signers': <Object>[]};
            h.resolve(Response<Object>(requestOptions: o, data: data));
          },
        ),
      );
    final Map<String, MeetingDocumentSigners> rosters =
        <String, MeetingDocumentSigners>{};
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          builder: (BuildContext context, Widget? child) =>
              SupportScope(child: child!),
          // SafeArea, as every screen wraps its body: the reserved gutter keeps the
          // panel's own buttons off the pill, so the tap reaches "Assign signers".
          home: Scaffold(
            body: SafeArea(
              child: EnpSessionDocumentsPanel(
                api: EnpSessionDocuments(dio),
                meetingId: 'apt',
                onSelectDocument: (_) {},
                rosterOf: (String doc) => rosters[doc],
                readRoster: (String doc) async =>
                    rosters[doc] = await HttpIenSigningClient(dio).signers(
                      meetingId: 'apt',
                      documentId: doc,
                      awaitProviderSync: true,
                    ),
              ),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Assign signers'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Assign signers'));
    await tester.pumpAndSettle();
  }

  for (final double scale in <double>[1, 2]) {
    testWidgets('MQA10-P01 Save signer assignments is clear of the pill at '
        '${scale}x', (WidgetTester tester) async {
      await openPicker(tester, textScale: scale);
      final Rect save = tester.getRect(
        find.widgetWithText(FilledButton, 'Save signer assignments'),
      );
      final Rect pill = tester.getRect(
        find
            .ancestor(
              of: find.byIcon(Icons.support_agent),
              matching: find.byType(Material),
            )
            .first,
      );
      expect(save.overlaps(pill), isFalse, reason: 'save $save, pill $pill');
    });
  }
}
