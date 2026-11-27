import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_screen.dart';
import 'package:mobile/features/settings/data/profile_client.dart';

/// UI pass 1015 finding 3: "Upcoming sessions" showed the raw key ("acknowledgment"); it now
/// reads through the same label mapping as the Document type overview.
void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('the upcoming card shows "Acknowledgment", not the raw key', (
    WidgetTester tester,
  ) async {
    tester.view.physicalSize = const Size(800, 3000);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    const UserProfile enp = UserProfile(
      id: 'enp-1',
      name: 'enp test',
      email: 'enp@example.com',
      role: 'enp',
      appointmentsModuleEnabled: true,
    );
    final DashboardData data = DashboardData(
      <String, dynamic>{'id': 'enp-1', 'role': 'enp', 'name': 'enp test'},
      <String, Object?>{
        'tokens': <String, Object?>{'availableTokens': 3},
        'maintenance': <Object?>[],
        'appointments': <String, Object?>{
          'items': <Object?>[
            <String, Object?>{
              'id': 'a',
              'clientName': 'Client A',
              'status': 'confirmed',
              'scheduledAt': '2099-10-02T08:00:00Z',
              'notarizationType': 'acknowledgment',
            },
          ],
          'statusCounts': <String, Object?>{},
        },
      },
      <String, String>{},
    );
    await tester.pumpWidget(
      ProviderScope(
        overrides: <Override>[
          enpDashboardProvider.overrideWith((Ref ref) async => data),
        ],
        child: MaterialApp.router(
          routerConfig: GoRouter(
            routes: <RouteBase>[
              GoRoute(
                path: '/',
                builder: (_, _) => const EnpDashboardScreen(profile: enp),
              ),
            ],
          ),
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppL10n.supportedLocales,
          theme: AppTheme.light(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Client A'), findsOneWidget);
    expect(find.text('acknowledgment'), findsNothing);
    expect(find.text('Acknowledgment'), findsWidgets);
  });
}
