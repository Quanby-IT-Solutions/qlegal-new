import 'package:flutter/material.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/delivery/domain/notarized_document.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_document_screen.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';
import 'package:mobile/features/help/domain/help_entry.dart';
import 'package:mobile/features/help/presentation/screens/help_screen.dart';
import 'package:mobile/features/request/data/request_client.dart';
import 'package:mobile/features/request/presentation/screens/booking_quote_screen.dart';

typedef TabletPublicScreenCase = ({Widget screen, Key action});

List<TabletPublicScreenCase> wn242ExtractedPublicScreenCases() =>
    <TabletPublicScreenCase>[
      (
        screen: HelpScreen(
          contact: const SupportContact(
            hotline: '(02) 8888 1234',
            hours: 'Mon-Fri 8AM-5PM',
          ),
          onChat: _noop,
          onCall: _noop,
          onOpenFaq: _ignoreFaq,
          onBrowseQuestions: _noop,
          onRefresher: _noop,
          onOpenTopic: _ignoreHelpEntry,
          onOpenSupportSite: _noop,
        ),
        action: const Key('help-call-action'),
      ),
      (
        screen: CapturePagesScreen(
          session: CaptureSession(<CapturedPage>[
            const CapturedPage(id: 'page-1', path: '/tmp/page-1.jpg'),
          ]),
          onAddPage: _noop,
          onRetake: _ignoreString,
          onRemove: _ignoreString,
          onMoveUp: _ignoreString,
          onMoveDown: _ignoreString,
          onDone: _noop,
          onBack: _noop,
        ),
        action: const Key('capture-pages-primary-action'),
      ),
      (
        screen: BookingQuoteScreen(
          quote: const BookingQuote(
            appointmentId: 'appointment-1',
            isPaymentRequired: false,
            totalFeePhp: 0,
            isPaid: false,
          ),
          onAccept: _ignoreDate,
          onCancel: _noop,
          onBack: _noop,
        ),
        action: const Key('booking-quote-action'),
      ),
      (
        screen: NotarizedDocumentScreen(
          document: const NotarizedDocument(
            id: 'document-1',
            title: 'Deed of Sale.pdf',
            verificationCode: 'NPH-4K8M-2Q7P',
          ),
          onCopyCode: _noop,
          onCheckNow: _noop,
          onDownload: _noop,
          onShare: _noop,
          onBack: _noop,
        ),
        action: const Key('document-download-action'),
      ),
    ];

void _noop() {}
void _ignoreString(String _) {}
void _ignoreDate(DateTime? _) {}
void _ignoreFaq(FaqItem _) {}
void _ignoreHelpEntry(HelpEntry _) {}
