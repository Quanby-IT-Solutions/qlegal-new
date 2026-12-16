import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/enp/presentation/enp_stub_page.dart';

/// One billing account (spec §4.11).
///
/// Phase p0 stub owned by p6-tools: the route, its parameters and the page title are
/// final; the body is replaced by that phase without touching the router.
class EnpBillingAccountDetailScreen extends StatelessWidget {
  const EnpBillingAccountDetailScreen({super.key, required this.accountId});

  /// The billing account id from the route.
  final String accountId;

  @override
  Widget build(BuildContext context) => EnpStubPage(
    stubKey: const Key('enp-stub-EnpBillingAccountDetailScreen'),
    title: context.l10n.enpBillingAccountTitle,
    detail: accountId,
  );
}
