// MQA-10 (PAL-185), 2026-10-29: at 200% text on a 375 dp phone the lawyer's
// Appointments heading read "Appointmen" / "ts" (device, after the tab fix of 10/28).
// The heading was a plain Text; it is now word-safe like the tab labels (NTF-22).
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
      find.text(label).first,
    );
    return paragraph
        .getBoxesForSelection(
          TextSelection(baseOffset: 0, extentOffset: label.length),
        )
        .map((TextBox box) => box.top.round())
        .toSet()
        .length;
  }

  testWidgets('at 375 x 667 and 200% the heading stays one word', (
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
          builder: (BuildContext context, Widget? child) => MediaQuery(
            data: MediaQuery.of(
              context,
            ).copyWith(textScaler: const TextScaler.linear(2)),
            child: child!,
          ),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          home: const EnpAppointmentsScreen(profile: enp),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final AppL10n l10n = await AppL10n.delegate.load(const Locale('en'));

    expect(linesOf(tester, l10n.enpApptsTitle), 1);
  });
}
