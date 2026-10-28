// MQA-10 (PAL-185), 2026-10-28: on a 375 dp phone the lawyer's first Appointments tab
// read "Session" / "s". Its segment gets 7 of 33 parts of the row, narrower than the word
// with its padding, and Flutter's line breaker split the word. Words now stay whole
// (QWordSafeText, NTF-22).
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_appointment_events.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/enp/presentation/enp_appointments_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const UserProfile enp = UserProfile(
    id: 'enp-1',
    name: 'enp test',
    email: 'enp@example.com',
    role: 'enp',
    appointmentsModuleEnabled: true,
  );

  Dio emptyBackend() => Dio()
    ..interceptors.add(
      InterceptorsWrapper(
        onRequest: (RequestOptions o, RequestInterceptorHandler h) {
          h.resolve(
            Response<Object?>(
              requestOptions: o,
              statusCode: 200,
              data:
                  o.path.endsWith('/in-person-sessions') ||
                      o.path.endsWith('/document-review-requests')
                  ? <Object?>[]
                  : <String, Object?>{
                      'items': <Object?>[],
                      'meta': <String, Object?>{'totalPages': 1},
                      'statusCounts': <String, Object?>{'all': 0},
                    },
            ),
          );
        },
      ),
    );

  /// How many lines [label] was laid out on.
  int linesOf(WidgetTester tester, String label) {
    final RenderParagraph paragraph = tester.renderObject<RenderParagraph>(
      find.descendant(of: find.byType(TextButton), matching: find.text(label)),
    );
    return paragraph
        .getBoxesForSelection(
          TextSelection(baseOffset: 0, extentOffset: label.length),
        )
        .map((TextBox box) => box.top.round())
        .toSet()
        .length;
  }

  testWidgets('at 375 x 667 every tab word stays whole', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(375, 667);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      ProviderScope(
        overrides: <Override>[
          enpAppointmentEventsProvider.overrideWith(
            (Ref ref) => const Stream<int>.empty(),
          ),
          enpAppointmentsClientProvider.overrideWithValue(
            EnpAppointmentsClient(emptyBackend()),
          ),
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: const EnpAppointmentsScreen(profile: enp),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

    expect(linesOf(tester, l10n.enpApptsSessions), 1);
  });
}
