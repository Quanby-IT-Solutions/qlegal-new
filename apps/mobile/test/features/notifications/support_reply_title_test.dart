import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/presentation/screens/help_route.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';

import '../../core/shell/in_memory_secure_store.dart';

class _Support implements SupportMessages {
  @override
  Future<List<SupportConversation>> unread() async => <SupportConversation>[
    SupportConversation(
      id: 'c1',
      unreadCount: 1,
      lastMessageAt: DateTime(2026, 10, 2, 9),
      participantIds: const <String>['notary-1'],
      participantNames: const <String>['Atty. Reyes'],
    ),
  ];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

/// A locale the test sets directly; the real controller only accepts selectable ones,
/// and the pseudo-locale is deliberately not.
class _TestLocale extends LocaleController {
  @override
  Locale build() => AppLocale.english;

  void set(Locale locale) => state = locale;
}

/// NTF-12 — a support reply's card is titled by the inbox itself, in the active language.
void main() {
  late ProviderContainer container;

  setUp(() {
    container = ProviderContainer(
      overrides: [
        notificationStorageProvider.overrideWithValue(InMemorySecureStore()),
        supportMessagesProvider.overrideWithValue(_Support()),
        currentProfileProvider.overrideWith((Ref ref) async => null),
        localeControllerProvider.overrideWith(_TestLocale.new),
      ],
    );
    addTearDown(container.dispose);
  });

  Future<String> cardTitle() async {
    final NotificationInbox inbox = await container.read(
      notificationCentreProvider.future,
    );
    return inbox.notifications.single.title;
  }

  test(
    'NTF12-T01 the inbox built with no screen ever mounted has a titled card',
    () async {
      final AppL10n en = lookupAppL10n(AppLocale.english);
      expect(await cardTitle(), en.notMessageFrom('Atty. Reyes'));
      expect(await cardTitle(), isNotEmpty);
    },
  );

  test('NTF12-T02 / T03 the title follows the active language', () async {
    expect(
      await cardTitle(),
      lookupAppL10n(AppLocale.english).notMessageFrom('Atty. Reyes'),
    );

    (container.read(localeControllerProvider.notifier) as _TestLocale).set(
      AppLocale.pseudo,
    );

    final String pseudo = await cardTitle();
    expect(
      pseudo,
      lookupAppL10n(AppLocale.pseudo).notMessageFrom('Atty. Reyes'),
    );
    // The pseudo-locale wraps every message in guillemets, so a title that skipped the
    // catalogue would show up here as plain English.
    expect(pseudo, startsWith('«'));
    expect(pseudo, contains('Atty. Reyes'));
  });

  test('the line names the count and falls back when nobody is named', () {
    final AppL10n en = lookupAppL10n(AppLocale.english);
    expect(
      NotificationCentre.supportReplyLine(en, 'Atty. Reyes', 3),
      en.notMessagesFrom(3, 'Atty. Reyes'),
    );
    expect(
      NotificationCentre.supportReplyLine(en, null, 1),
      en.notMessageFromUnknown,
    );
  });
}
