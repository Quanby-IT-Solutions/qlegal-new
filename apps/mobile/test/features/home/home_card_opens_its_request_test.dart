import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/home/presentation/screens/home_route.dart';
import 'package:mobile/features/messages/data/qchat.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../messages/support/qchat_harness.dart';

/// Home's request cards open their own request.
///
/// stg-qlegal, 2026-11-02, twice: a "Join now" card on Home switched to the Requests tab
/// instead of opening its session, once landing on the Verify screen of a different
/// document because that was the last screen open in the tab. The card dropped the request
/// it showed (`onOpenDocument: (HomeDocument _) => context.go(AppRoutes.documents)`).
void main() {
  const DocumentSummary quoted = DocumentSummary(
    id: 'apt-quote-1',
    title: 'Deed of Sale',
    status: PlainStatus.quoteReady,
    kind: DocumentRowKind.appointment,
  );

  testWidgets('a quote card on Home opens that quote, not the Requests tab', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(390, 1600));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    final GoRouter router = GoRouter(
      routes: <RouteBase>[
        GoRoute(
          path: '/',
          builder: (_, _) => const Scaffold(body: HomeRoute()),
        ),
        GoRoute(
          path: AppRoutes.requestQuote,
          builder: (_, GoRouterState state) =>
              Scaffold(body: Text('quote ${state.pathParameters['id']}')),
        ),
        GoRoute(
          path: AppRoutes.documents,
          builder: (_, _) => const Scaffold(body: Text('requests tab')),
        ),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(
      ProviderScope(
        overrides: [
          qChatProvider.overrideWithValue(
            FakeQChat(conversations: const <DmConversation>[]),
          ),
          dmEventsProvider.overrideWithValue(FakeDmEvents()),
          currentProfileProvider.overrideWith((Ref ref) async => qchatSelf),
          documentListControllerProvider.overrideWith(() => _FixedList(quoted)),
        ],
        child: MaterialApp.router(
          theme: AppTheme.light(),
          locale: AppLocale.english,
          localizationsDelegates: AppL10n.localizationsDelegates,
          supportedLocales: AppLocale.supported,
          routerConfig: router,
          builder: (BuildContext context, Widget? child) => AnalyticsScope(
            service: AnalyticsService.disabled(),
            child: child!,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final Finder card = find.textContaining('Deed of Sale').first;
    await tester.ensureVisible(card);
    await tester.pumpAndSettle();
    await tester.tap(card);
    await tester.pumpAndSettle();

    expect(find.text('quote apt-quote-1'), findsOneWidget);
    expect(find.text('requests tab'), findsNothing);
  });
}

class _FixedList extends DocumentListController {
  _FixedList(this.row);
  final DocumentSummary row;

  @override
  Future<DocumentList> build() async =>
      DocumentList(documents: <DocumentSummary>[row], isStale: false);
}
