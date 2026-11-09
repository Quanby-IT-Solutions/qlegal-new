import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_theme.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';
import 'package:mobile/features/messages/data/qchat.dart';

/// MQA-13 Q (iOS walk, 2026-11-06, `1106-81`): on the Messages list each preview was set
/// in about 11 pt, smaller than any other text on the screen. The preview is a server
/// message that carries file names ("ien-test-20261103-130529.pdf"); the word-safe text
/// shrank the whole preview until that one identifier fit. A preview keeps the reading
/// size and wraps instead.
void main() {
  testWidgets('MQA13-Q a preview with a long file name keeps the body size', (
    WidgetTester tester,
  ) async {
    await tester.binding.setSurfaceSize(const Size(375, 667));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    const String preview =
        'Signing request — Principal\nDocument: ien-test-20261103-130529.pdf\nScheduled signing: Nov 3';
    final ThemeData theme = AppTheme.light();
    await tester.pumpWidget(
      MaterialApp(
        theme: theme,
        locale: AppLocale.english,
        localizationsDelegates: AppL10n.localizationsDelegates,
        supportedLocales: AppLocale.supported,
        home: AnalyticsScope(
          service: AnalyticsService.disabled(),
          child: MessagesScreen(
            conversations: <DmConversation>[
              DmConversation(
                id: 'c-1',
                unreadCount: 2,
                participantNames: const <String>['Enp Testing'],
                participantIds: const <String>['enp-1'],
                lastMessagePreview: preview,
              ),
            ],
            selfId: 'client-1',
            onOpen: (_) {},
            onBack: () {},
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    final double body = theme.textTheme.bodyMedium!.fontSize!;
    final Iterable<RichText> previewText = tester
        .widgetList<RichText>(find.byType(RichText))
        .where((RichText t) => t.text.toPlainText().contains('ien-test-'));
    expect(previewText, isNotEmpty);
    for (final RichText t in previewText) {
      final double? size = t.text.style?.fontSize;
      expect(
        size == null || size >= body,
        isTrue,
        reason: 'preview drawn at $size, body is $body',
      );
    }
  });
}
