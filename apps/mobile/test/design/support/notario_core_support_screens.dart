import 'package:flutter/widgets.dart';

import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/documents/domain/document_preview.dart';
import 'package:mobile/features/documents/domain/document_status.dart';
import 'package:mobile/features/documents/domain/document_summary.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_preview_screen.dart';
import 'package:mobile/features/help/data/support_messages.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/help/presentation/screens/help_topic_screen.dart';
import 'package:mobile/features/help/presentation/screens/support_chat_screen.dart';
import 'package:mobile/features/help/presentation/screens/support_ticket_screen.dart';
import 'package:mobile/features/home/domain/home_summary.dart';
import 'package:mobile/features/home/presentation/screens/home_dashboard.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/domain/notification_category.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_screen.dart';
import 'package:mobile/features/help/presentation/screens/messages_screen.dart';

import 'notario_screen_entry.dart';
import 'notario_shell_fixture.dart';

const SupportContact _support = SupportContact(
  hotline: '(02) 8888 1234',
  hours: 'Mon-Fri 8AM-5PM',
);
final DateTime _now = DateTime.utc(2026, 9, 14, 10);
final List<DocumentSummary> _documents = <DocumentSummary>[
  const DocumentSummary(
    id: '1',
    title: 'Authorization Letter',
    reference: 'NPH-2026-0914-001',
    status: PlainStatus.waitingForNotary,
  ),
  const DocumentSummary(
    id: '2',
    title: 'Affidavit',
    reference: 'NPH-2026-0908-015',
    status: PlainStatus.notarized,
  ),
];

final List<NotarioScreenEntry> notarioCoreSupportScreens = <NotarioScreenEntry>[
  _entry(
    'home',
    '18-main-home-dashboard-final.png',
    (_) => _tabRoot(AppRoutes.home, _home(true)),
  ),
  _entry(
    'home',
    '19-main-home-empty-final.png',
    (_) => _tabRoot(AppRoutes.home, _home(false)),
  ),
  _entry(
    'documents',
    '20-documents-list-final.png',
    (_) => _tabRoot(AppRoutes.documents, _documentList(isStale: false)),
  ),
  _entry(
    'documents',
    '21-documents-list-offline-final.png',
    (_) => _tabRoot(AppRoutes.documents, _documentList(isStale: true)),
  ),
  _entry(
    'documents',
    '22-documents-preview-final.png',
    (_) => DocumentPreviewScreen(
      onGetHelp: _noop,
      document: const PreviewDocument(
        id: 'preview-1',
        title: 'Deed of Sale.pdf',
        pageCount: 2,
        pagePaths: <String>[],
      ),
      onBack: _noop,
      onRename: _ignoreString,
      onDelete: _noop,
    ),
  ),
  _entry(
    'notifications',
    '23-notifications-centre-final.png',
    (_) => _tabRoot(AppRoutes.notifications, _notifications()),
  ),
  // `WN-260` — web's `/messages?conversation=<id>`, at the same address here.
  _entry(
    'messages',
    '24-messages-final.png',
    (_) => MessagesScreen(
      conversations: <SupportConversation>[
        SupportConversation(
          id: 'conversation-1',
          unreadCount: 2,
          lastMessageAt: DateTime.utc(2026, 9, 1, 6),
          lastMessagePreview: 'Your document is ready for signing.',
          participantNames: const <String>['Atty. Maria Santos'],
          participantIds: const <String>['enp-1'],
        ),
      ],
      selfId: 'client-1',
      onOpen: _ignoreConversation,
      onBack: _noop,
    ),
  ),
  _entry(
    'help',
    '25-help-centre-final.png',
    (_) => _tabRoot(AppRoutes.help, _help()),
  ),
  _entry(
    'help',
    '26-help-topic-final.png',
    (_) => HelpTopicScreen(
      title: 'Proving who you are',
      body:
          'A notary must confirm who signed. You take a photo of your ID and a '
          'short video of your face.',
      isOffline: false,
      onChat: _noop,
      onCall: _noop,
      onBack: _noop,
    ),
  ),
  _entry(
    'help',
    '27-help-support-chat-final.png',
    (_) => SupportChatScreen(
      messages: <DirectMessage>[
        DirectMessage(
          id: 'm1',
          senderId: 'me',
          senderName: 'Me',
          content: 'My liveness check keeps failing.',
          sentAt: _now,
        ),
        DirectMessage(
          id: 'm2',
          senderId: 'support',
          senderName: 'Support Team',
          content: 'Try again in a brighter room with your face centred.',
          sentAt: _now.add(const Duration(minutes: 5)),
        ),
      ],
      selfId: 'me',
      onSend: _ignoreString,
      onBack: _noop,
    ),
  ),
  _entry(
    'help',
    '28-help-support-ticket-final.png',
    (_) => SupportTicketScreen(
      draft: const SupportTicketDraft(),
      onChanged: _ignoreTicket,
      onSend: _noop,
      onBack: _noop,
    ),
  ),
];

Widget _tabRoot(String location, Widget child) =>
    notarioShell(location: location, child: child);

NotarioScreenEntry _entry(
  String routeName,
  String fileName,
  WidgetBuilder builder,
) => NotarioScreenEntry(
  routeName: routeName,
  fileName: fileName,
  builder: builder,
);

Widget _home(bool populated) => HomeDashboard(
  summary: HomeSummary(
    firstName: 'Maria',
    isVerified: true,
    documents: populated
        ? <HomeDocument>[
            const HomeDocument(
              id: '1',
              title: 'Authorization Letter',
              status: HomeDocumentStatus.inProgress,
            ),
            HomeDocument(
              id: '2',
              title: 'Affidavit',
              status: HomeDocumentStatus.completed,
              completedOn: _now.subtract(const Duration(days: 4)),
            ),
          ]
        : const <HomeDocument>[],
  ),
  now: _now,
  onStartNotarization: _noop,
  onOpenSettings: _noop,
  onSeeAllDocuments: _noop,
  onOpenDocument: _ignoreHomeDocument,
);

Widget _documentList({required bool isStale}) => DocumentListScreen(
  list: DocumentList(
    documents: _documents,
    retrievedAt: isStale ? _now.subtract(const Duration(hours: 2)) : null,
    isStale: isStale,
  ),
  now: _now,
  // The stale frame has to show the reference's Retry, and the button is drawn only
  // where there is something to fetch.
  onRefresh: _noRefresh,
  onGetHelp: _ignoreDocument,
  onOpen: _ignoreDocument,
);

Future<void> _noRefresh() async {}

Widget _notifications() => NotificationCentreScreen(
  inbox: NotificationInbox(<AppNotification>[
    AppNotification(
      id: '1',
      category: NotificationCategory.session,
      title: 'Session starts soon',
      body: 'Your video session with Atty. Reyes starts at 2:00 PM.',
      receivedAt: _now,
    ),
    AppNotification(
      id: '2',
      category: NotificationCategory.document,
      title: 'Your document is ready',
      body: 'Your notarized document is ready to view.',
      receivedAt: _now.subtract(const Duration(hours: 2)),
    ),
    AppNotification(
      id: '3',
      category: NotificationCategory.account,
      title: 'Identity verified',
      body: 'Your identity has been confirmed.',
      receivedAt: _now.subtract(const Duration(days: 2)),
      isRead: true,
    ),
  ]),
  now: _now,
  onOpen: _ignoreNotification,
  onMarkAllRead: _noop,
);

Widget _help() => HelpScreen(
  contact: _support,
  onChat: _noop,
  onCall: _noop,
  onRefresher: _noop,
  onOpenFaq: _ignoreFaq,
  onOpenTopic: _ignoreHelpEntry,
  onLeaveMessage: _noop,
);

void _noop() {}
void _ignoreString(String _) {}
void _ignoreConversation(SupportConversation _) {}
void _ignoreDocument(DocumentSummary _) {}
void _ignoreHomeDocument(HomeDocument _) {}
void _ignoreNotification(AppNotification _) {}
void _ignoreFaq(FaqItem _) {}
void _ignoreHelpEntry(HelpEntry _) {}
void _ignoreTicket(SupportTicketDraft _) {}
