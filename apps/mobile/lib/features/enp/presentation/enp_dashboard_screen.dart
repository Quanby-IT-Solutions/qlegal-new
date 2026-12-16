import 'dart:io';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:mobile/core/config/app_config.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/app_router.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart';
import 'package:mobile/features/help/presentation/screens/messages_route.dart';
import 'package:mobile/features/notifications/domain/app_notification.dart';
import 'package:mobile/features/notifications/presentation/screens/notification_centre_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'enp_dashboard_charts.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/shared/widgets/q_screen_header.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

class EnpDashboardScreen extends StatelessWidget {
  const EnpDashboardScreen({super.key, required this.profile});
  final UserProfile profile;
  @override
  Widget build(BuildContext context) => Theme(
    data: EnpTheme.from(Theme.of(context)),
    child: _Dashboard(profile: profile),
  );
}

class _Dashboard extends ConsumerStatefulWidget {
  const _Dashboard({required this.profile});
  final UserProfile profile;
  @override
  ConsumerState<_Dashboard> createState() => _DashboardState();
}

class _DashboardState extends ConsumerState<_Dashboard>
    with WidgetsBindingObserver {
  bool _certificateBusy = false;
  final _now = DateTime.now();
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      ref.invalidate(enpDashboardProvider);
    }
  }

  Future<DashboardData> _refresh() => ref.refresh(enpDashboardProvider.future);

  void _appointments([bool inPerson = false]) => context.go(
    '${AppRoutes.enpAppointments}${inPerson ? '?tab=in-person' : ''}',
  );
  void _say(Object e) {
    if (mounted) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(enpError(e))));
    }
  }

  Future<void> _web(String path) async {
    final base = AppConfig.webPortalUrl;
    final uri = path.startsWith('https://')
        ? Uri.parse(path)
        : Uri.parse(base).resolve(path);
    if (!['http', 'https'].contains(uri.scheme)) return;
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw StateError('Could not open the web portal.');
      }
    } catch (e) {
      _say(e);
    }
  }

  Future<void> _certificate({bool share = false, bool sync = false}) async {
    if (_certificateBusy) return;
    setState(() => _certificateBusy = true);
    try {
      final client = ref.read(enpDashboardClientProvider);
      if (sync) {
        await client.syncCertificate();
        await _refresh();
      } else {
        final bytes = Uint8List.fromList(await client.certificatePdf());
        if (!mounted) return;
        if (share) {
          final box = context.findRenderObject() as RenderBox;
          await SharePlus.instance.share(
            ShareParams(
              files: [XFile.fromData(bytes, mimeType: 'application/pdf')],
              fileNameOverrides: ['ENP-certificate.pdf'],
              sharePositionOrigin: box.localToGlobal(Offset.zero) & box.size,
            ),
          );
        } else {
          final dir = await Directory(
            '${(await getTemporaryDirectory()).path}/enp-certificate',
          ).create();
          final file = await File(
            '${dir.path}/certificate.pdf',
          ).writeAsBytes(bytes);
          try {
            if (mounted) {
              await Navigator.of(context).push(
                QPage.imperative<void>(
                  builder: (ctx) => Scaffold(
                    body: NotarizedPdfViewerScreen(
                      path: file.path,
                      title: ctx.l10n.enpDashCertificateTitle,
                      onBack: () => Navigator.pop(ctx),
                    ),
                  ),
                ),
              );
            }
          } finally {
            if (await file.exists()) await file.delete();
          }
        }
      }
    } catch (e) {
      _say(e);
    } finally {
      if (mounted) setState(() => _certificateBusy = false);
    }
  }

  Widget _copy(String text) => Text(
    text,
    style: TextStyle(
      fontSize: AppTypeScale.caption.fontSize,
      color: EnpTheme.muted,
      height: 1.6,
    ),
  );
  Widget _heading(String label, IconData icon) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Row(
      children: [
        Icon(icon, size: 16, color: EnpTheme.muted),
        const SizedBox(width: AppSpacing.xs),
        Expanded(
          child: Text(
            label.toUpperCase(),
            style: TextStyle(
              fontSize: AppTypeScale.caption.fontSize,
              fontWeight: FontWeight.w600,
              letterSpacing: .6,
              color: EnpTheme.muted,
            ),
          ),
        ),
      ],
    ),
  );
  Widget _tile(
    String label,
    IconData icon,
    List<Widget> children, {
    VoidCallback? onTap,
    double minHeight = 0,
    Color? tint,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.md),
    child: Material(
      color: tint ?? AppPalette.white,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(AppRadius.card),
        side: const BorderSide(color: EnpTheme.border),
      ),
      child: Semantics(
        container: true,
        button: onTap != null,
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppRadius.card),
          child: Container(
            constraints: BoxConstraints(minHeight: minHeight),
            padding: const EdgeInsets.all(AppSpacing.xl),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        label.toUpperCase(),
                        style: const TextStyle(
                          fontSize: AppTypeScale.sizeCompact,
                          fontWeight: FontWeight.w600,
                          letterSpacing: .6,
                          color: EnpTheme.muted,
                        ),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.xs),
                      decoration: BoxDecoration(
                        color: EnpTheme.primary.withValues(alpha: .1),
                        borderRadius: BorderRadius.circular(AppRadius.control),
                      ),
                      child: Icon(icon, size: 18, color: EnpTheme.primary),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.sm),
                ...children,
              ],
            ),
          ),
        ),
      ),
    ),
  );
  Widget _stat(
    String label,
    String value,
    String subtitle,
    IconData icon, {
    bool good = false,
    VoidCallback? tap,
  }) => _tile(label, icon, [
    Row(
      children: [
        if (good) ...[
          Container(
            width: AppSpacing.xs,
            height: 6,
            decoration: const BoxDecoration(
              color: EnpTheme.primary,
              shape: BoxShape.circle,
            ),
          ),
          const SizedBox(width: AppSpacing.xs),
        ],
        Expanded(
          child: Text(
            value,
            style: TextStyle(
              fontSize: AppTypeScale.bodyMedium.fontSize,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
      ],
    ),
    const SizedBox(height: AppSpacing.xs),
    _copy(subtitle),
  ], onTap: tap);
  Widget _error(String section, String message) =>
      _tile('$section unavailable', Icons.error_outline, [
        _copy(message),
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton(
            onPressed: () => ref.invalidate(enpDashboardProvider),
            child: Text(context.l10n.enpDashTryAgain),
          ),
        ),
      ]);
  Widget _service(
    String title,
    String subtitle,
    IconData icon,
    VoidCallback action,
  ) => Container(
    margin: const EdgeInsets.only(bottom: AppSpacing.sm),
    decoration: BoxDecoration(
      border: Border.all(color: EnpTheme.border),
      borderRadius: BorderRadius.circular(AppRadius.control),
    ),
    child: ListTile(
      contentPadding: const EdgeInsets.all(AppSpacing.sm),
      leading: Icon(icon, color: EnpTheme.primary),
      title: Text(
        title,
        style: TextStyle(
          fontSize: AppTypeScale.caption.fontSize,
          fontWeight: FontWeight.w600,
        ),
      ),
      subtitle: Text(
        subtitle,
        style: const TextStyle(
          fontSize: AppTypeScale.sizeCompact,
          color: EnpTheme.muted,
        ),
      ),
      trailing: const Icon(Icons.chevron_right, size: 18),
      onTap: action,
    ),
  );
  void _guide() => showModalBottomSheet<void>(
    context: context,
    useSafeArea: true,
    isScrollControlled: true,
    builder: (ctx) => Padding(
      padding: const EdgeInsets.all(AppSpacing.xl),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            ctx.l10n.enpDashPortalGuide,
            style: TextStyle(
              fontSize: AppTypeScale.headingSmall.fontSize,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          _copy(context.l10n.enpDashReviewYourQreditBalance),
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: Text(ctx.l10n.enpDashClose),
          ),
        ],
      ),
    ),
  );
  @override
  Widget build(BuildContext context) {
    if (!widget.profile.isEnp) {
      return Center(child: Text(context.l10n.enpDashNotEnpAccount));
    }
    final state = ref.watch(enpDashboardProvider);
    final profile = state.value?.profile;
    final name = '${profile?['name'] ?? widget.profile.name}'
        .trim()
        .split(RegExp(r'\s+'))
        .last;
    return Scaffold(
      body: SafeArea(
        bottom: false,
        child: RefreshIndicator(
          onRefresh: () async {
            try {
              await _refresh();
            } catch (_) {}
          },
          child: SingleChildScrollView(
            physics: const AlwaysScrollableScrollPhysics(),
            // Top as every other tab (MQA-13 I): see the Appointments screen.
            padding: EdgeInsets.fromLTRB(
              AppLayout.pageGutter,
              AppLayout.pagePadding.top,
              AppLayout.pageGutter,
              AppSpacing.md,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                // The same header as the client tabs, built once in `QScreenHeader`: logo
                // left, the account's initials right, opening account settings.
                QScreenHeader(
                  // ENP Home header (spec §4.1): QChat with its unread count, and the bell.
                  onOpenQchat: () => context.push(AppRoutes.messages),
                  qchatUnread:
                      ref.watch(unreadConversationsProvider).value ?? 0,
                  onOpenNotifications: () =>
                      context.go(AppRoutes.notifications),
                  unread: ref.watch(
                    notificationCentreProvider.select(
                      (AsyncValue<NotificationInbox> inbox) =>
                          inbox.value?.unreadCount ?? 0,
                    ),
                  ),
                  onOpenProfile: () => context.push(AppRoutes.settings),
                  initials: QScreenHeader.initialsFrom(
                    '${profile?['name'] ?? widget.profile.name}',
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                Text(
                  name.isEmpty
                      ? context.l10n.enpDashWelcomeBack
                      : context.l10n.enpDashWelcomeBackAttyName(name),
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
                const SizedBox(height: AppSpacing.xs),
                _copy(context.l10n.enpDashCertificationKycSupremeCourt),
                const SizedBox(height: AppSpacing.sm),
                Align(
                  alignment: Alignment.centerLeft,
                  child: OutlinedButton.icon(
                    onPressed: _guide,
                    icon: const Icon(Icons.help_outline, size: 16),
                    label: Text(context.l10n.enpDashPortalGuide),
                  ),
                ),
                const SizedBox(height: AppSpacing.xxl),
                if (state.isLoading) const LinearProgressIndicator(),
                if (state.hasError)
                  _error(context.l10n.enpDashDashboard, enpError(state.error!)),
                if (state.value != null) ..._content(state.value!),
              ],
            ),
          ),
        ),
      ),
    );
  }

  List<Widget> _content(DashboardData d) {
    final p = d.profile;
    final counts = d.counts;
    final active =
        (counts['confirmed'] as num? ?? 0) +
        (counts['in_session'] as num? ?? 0);
    final upcoming = d.upcoming(_now);
    final types = d.documentTypeCounts();
    final duplicate = p['identityReviewReason'] == 'dedupe_match';
    final verified = p['identityStatus'] == 'verified';
    final pendingKyc = p['identityStatus'] == 'pending';
    final certified = p['certificateStatus'] == 'active';
    final complete = p['onboardingStep'] == 'complete';
    final validation = Map<String, dynamic>.from(
      p['commissionValidation'] as Map? ?? {},
    );
    final sc = !certified
        ? '—'
        : validation['blocked'] == true
        ? context.l10n.enpDashBlocked
        : validation['status'] == 'expiring' &&
              validation['warningTier'] != null
        ? context.l10n.enpDashDayNotice(validation['warningTier'])
        : '${p['commissionNumber'] ?? ''}'.isEmpty || !complete
        ? context.l10n.enpDashPending
        : context.l10n.enpDashActive;
    final scHint = !certified
        ? context.l10n.enpDashCompleteCertificationFirst
        : validation['blocked'] == true
        ? '${validation['blockReason'] ?? context.l10n.enpDashCommissionNotActive}'
        : sc.contains('notice')
        ? context.l10n.enpDashCommissionExpiresInDays(
            validation['daysRemaining'] ?? 'a few',
          )
        : sc == context.l10n.enpDashPending
        ? context.l10n.enpDashAwaitingScActivation
        : context.l10n.enpDashCommissionOnFileWith;
    final lms = p['lmsCertificationEnabled'] == true;
    final cert = d.map('certificate');
    final canView =
        lms || (certified && '${p['certificateId'] ?? ''}'.startsWith('QLRN-'));
    final certId = cert['issued'] == true
        ? '${cert['certificateNumber']}'
        : lms
        ? certified
              ? context.l10n.enpDashCertifiedUseViewTo
              : context.l10n.enpDashNotIssuedByQlearn
        : _localCertificate(p);
    return [
      for (final key in ['maintenance', 'tokens', 'commissions'])
        if (d.errors[key] != null) _error(key, d.errors[key]!),
      for (final notice in d.list('maintenance'))
        _tile(
          context.l10n.enpDashUpcomingMaintenanceWindows,
          Icons.build_outlined,
          [
            Text(
              (notice['title']).toString(),
              style: TextStyle(
                fontSize: AppTypeScale.bodyMedium.fontSize,
                fontWeight: FontWeight.w600,
              ),
            ),
            _copy(
              '${notice['startsAt']} to ${notice['endsAt']} (${notice['durationMinutes']}m)',
            ),
            _copy('${notice['message']}'),
          ],
        ),
      if (!d.errors.containsKey('tokens')) ...[
        _balance(d),
        const SizedBox(height: AppSpacing.md),
      ],
      ..._hearing(d),
      _heading(context.l10n.enpDashActivityStatistics, Icons.approval_outlined),
      if (d.errors['appointments'] != null)
        _error(
          context.l10n.enpDashActivityStatistics,
          d.errors['appointments']!,
        )
      else ...[
        _stat(
          context.l10n.enpDashTotalAppointments,
          '${counts['all'] ?? d.appointments.length}',
          context.l10n.enpDashAllAppointmentRequests,
          Icons.chat_bubble_outline,
          tap: _appointments,
        ),
        _stat(
          context.l10n.enpDashActiveSessions,
          '$active',
          context.l10n.enpDashConfirmedOrCurrentlyIn,
          Icons.check_circle_outline,
          good: active > 0,
          tap: _appointments,
        ),
        _stat(
          context.l10n.enpDashTotalEarnings,
          '₱${NumberFormat('#,##0').format(d.earnings)}',
          context.l10n.enpDashQuotedEarningsFromLoaded,
          Icons.calendar_today,
          good: d.earnings > 0,
        ),
        _stat(
          context.l10n.enpDashUpcomingSessions,
          '${upcoming.length}',
          context.l10n.enpDashUpcomingActiveRequests,
          Icons.event_outlined,
          tap: _appointments,
        ),
        _tile(
          context.l10n.enpDashDocumentTypeOverview,
          Icons.approval_outlined,
          [
            DashboardDonut(
              items: [
                for (final t in types)
                  {'label': _documentTypeLabel(t.key), 'value': t.value},
              ],
              total: types.fold<num>(0, (sum, t) => sum + t.value),
            ),
          ],
          minHeight: 360,
          onTap: _appointments,
        ),
        _tile(context.l10n.enpDashMonthlyEarnings, Icons.calendar_today, [
          DashboardBars(values: d.monthly(_now)),
        ], minHeight: 360),
        _tile(
          context.l10n.enpDashUpcomingSessions,
          Icons.event_outlined,
          [
            if (upcoming.isEmpty)
              ChartEmpty(context.l10n.enpDashNoUpcomingSessions)
            else
              for (final (i, a) in upcoming.indexed) ...[
                if (i > 0) const Divider(height: 24),
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            a.clientName,
                            style: TextStyle(
                              fontSize: AppTypeScale.caption.fontSize,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          // The same label mapping as the Document type overview
                          // ("Acknowledgment"), not the raw key.
                          _copy(
                            a.text('notarizationType').isEmpty
                                ? ''
                                : _documentTypeLabel(
                                    a.text('notarizationType'),
                                  ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: AppSpacing.xs),
                    Flexible(
                      child: Text(
                        DateFormat(
                          'MMM d, h:mm a',
                        ).format(a.date('scheduledAt')!),
                        style: const TextStyle(
                          fontSize: AppTypeScale.sizeCompact,
                          color: EnpTheme.muted,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
          ],
          // Sized to its rows (at most four, see `DashboardData.upcoming`), not to a
          // fixed 360: one session used to sit above a large empty area.
          onTap: _appointments,
        ),
      ],
      const SizedBox(height: AppSpacing.md),
      _heading(
        context.l10n.enpDashAccountStatus,
        Icons.workspace_premium_outlined,
      ),
      _stat(
        context.l10n.enpDashCertification,
        certified
            ? context.l10n.enpDashEnpCertified
            : p['certificateStatus'] == 'passed'
            ? context.l10n.enpDashExamPassed
            : context.l10n.enpDashNotCertified,
        certified
            ? 'ID: ${p['commissionNumber'] ?? '${p['id']}'.replaceAll('-', '').toUpperCase().split('').reversed.take(8).toList().reversed.join()}'
            : p['certificateStatus'] == 'passed'
            ? context.l10n.enpDashFinalizeCertificate
            : context.l10n.enpDashCompleteCertification,
        Icons.workspace_premium_outlined,
        good: certified,
      ),
      _stat(
        context.l10n.enpDashOnboarding,
        complete
            ? context.l10n.enpDashComplete
            : p['onboardingStep'] == 'profile'
            ? context.l10n.enpDashGetStarted
            : p['onboardingStep'] == 'client_profile'
            ? context.l10n.enpDashClientProfile
            : context.l10n.enpDashInProgress,
        complete
            ? context.l10n.enpDashAllStepsComplete
            : p['onboardingStep'] == 'profile'
            ? context.l10n.enpDashAccountSetup
            : p['onboardingStep'] == 'client_profile'
            ? context.l10n.enpDashOptionalOrganizationDetails
            : context.l10n.enpDashFinishRemainingOnboardingSteps,
        Icons.task_alt,
        good: complete,
      ),
      _stat(
        context.l10n.enpDashAccountRole,
        p['accountRoleBadge'] == 'lawyer'
            ? context.l10n.enpDashLawyer
            : p['accountRoleBadge'] == 'client'
            ? context.l10n.enpDashClient
            : 'ENP',
        p['subOrgName'] == null
            ? context.l10n.enpDashPlatformAccessLevel
            : context.l10n.enpDashMemberOf(p['subOrgName']),
        Icons.admin_panel_settings_outlined,
      ),
      _stat(
        context.l10n.enpDashKycStatus,
        verified
            ? context.l10n.enpDashVerified
            : pendingKyc
            ? context.l10n.enpDashInProgress
            : context.l10n.enpDashNotDone,
        verified
            ? context.l10n.enpDashKycComplete
            : pendingKyc
            ? context.l10n.enpDashVerificationUnderReview
            : context.l10n.enpDashCompleteKycVerification,
        Icons.badge_outlined,
        good: verified,
      ),
      _stat(
        context.l10n.enpDashScCommission,
        sc,
        scHint,
        Icons.balance,
        good: sc == context.l10n.enpDashActive,
      ),
      const SizedBox(height: AppSpacing.md),
      _tile(
        d.missingCredentials.isEmpty
            ? context.l10n.enpDashEnpProfileAlreadySet
            : context.l10n.enpDashCompleteYourEnpProfile,
        d.missingCredentials.isEmpty
            ? Icons.check_circle_outline
            : Icons.error_outline,
        [
          _copy(
            d.missingCredentials.isEmpty
                ? context.l10n.enpDashYourNotarialCredentialsAre
                : context.l10n.enpDashCompleteTheseFieldsFor,
          ),
          if (d.missingCredentials.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            Text(
              context.l10n.enpDashMissingFields,
              style: TextStyle(
                fontSize: AppTypeScale.caption.fontSize,
                fontWeight: FontWeight.w500,
              ),
            ),
            for (final missing in d.missingCredentials) _copy('• $missing'),
            const SizedBox(height: AppSpacing.md),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(
                onPressed: () => _web('/profile?focus=notarial'),
                child: Text(context.l10n.enpDashCompleteProfile),
              ),
            ),
          ],
        ],
        tint: d.missingCredentials.isEmpty
            ? AppSemanticColors.successContainer
            : AppSemanticColors.warningContainer,
      ),
      if (certified && p['commissionApplicationsModuleEnabled'] == true)
        _tile(
          context.l10n.enpDashElectronicNotarialCommission,
          Icons.account_balance_outlined,
          [
            _copy(context.l10n.enpDashSubmitYourPersonalQualifications),
            const SizedBox(height: AppSpacing.md),
            Align(
              alignment: Alignment.centerLeft,
              child: FilledButton(
                onPressed: () => _web(_commissionAction(d).$2),
                child: Text(_commissionAction(d).$1),
              ),
            ),
          ],
        ),
      const SizedBox(height: AppSpacing.md),
      _tile(
        lms
            ? context.l10n.enpDashYourNotariophEnpCertificate
            : context.l10n.enpDashYourCertificate,
        Icons.article_outlined,
        [
          Container(
            padding: const EdgeInsets.all(AppSpacing.sm),
            decoration: BoxDecoration(
              color: EnpTheme.background,
              border: Border.all(color: EnpTheme.border),
              borderRadius: BorderRadius.circular(AppRadius.control),
            ),
            child: SelectableText(
              certId,
              style: TextStyle(fontSize: AppTypeScale.caption.fontSize),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          if (d.errors['certificate'] != null)
            _copy(context.l10n.enpDashQlearnMetadataUnavailableTry),
          if (cert['issued'] == true)
            _copy('Issued ${cert['issuedAt']} · ${cert['certificateNumber']}')
          else
            _copy(
              lms
                  ? context.l10n.enpDashClickViewToLoad
                  : context.l10n.enpDashViewDownloadAreUnavailable,
            ),
          const SizedBox(height: AppSpacing.md),
          if (canView) ...[
            FilledButton(
              onPressed: _certificateBusy ? null : () => _certificate(),
              child: Text(context.l10n.enpDashCertView),
            ),
            const SizedBox(height: AppSpacing.xs),
            OutlinedButton(
              onPressed: _certificateBusy
                  ? null
                  : () => _certificate(share: true),
              child: Text(context.l10n.enpDashCertDownload),
            ),
          ],
          if (lms)
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  onPressed: () =>
                      _web('https://qlearns.com/student/certificates'),
                  child: Text(context.l10n.enpDashCertCourse),
                ),
                OutlinedButton(
                  onPressed: _certificateBusy
                      ? null
                      : () => _certificate(sync: true),
                  child: Text(
                    _certificateBusy
                        ? context.l10n.enpDashRefreshing
                        : context.l10n.enpDashRefresh,
                  ),
                ),
              ],
            ),
          if (cert['publicVerifyUrl'] is String)
            OutlinedButton(
              onPressed: () => _web(cert['publicVerifyUrl'] as String),
              child: Text(context.l10n.enpDashCertVerify),
            ),
        ],
        minHeight: 360,
      ),
      _tile(
        context.l10n.enpDashIdentityVerification,
        Icons.shield_outlined,
        [
          Align(
            alignment: Alignment.centerLeft,
            child: Chip(
              label: Text(
                duplicate
                    ? context.l10n.enpDashBlocked
                    : verified
                    ? context.l10n.enpDashVerified
                    : pendingKyc
                    ? context.l10n.enpDashUnderReview
                    : p['identityStatus'] == 'rejected'
                    ? context.l10n.enpDashDeclined
                    : p['identityStatus'] == 'expired'
                    ? context.l10n.enpDashExpired
                    : context.l10n.enpDashNotVerified,
              ),
            ),
          ),
          _copy(
            duplicate
                ? context.l10n.enpDashThisIdentityIsAlready
                : verified
                ? context.l10n.enpDashYourIdentityIsVerified
                : context.l10n.enpDashCompleteLivenessCheckAnd,
          ),
          if (verified && p['identityDedupeEnrolled'] == true)
            Text(context.l10n.enpDashFaceAuthEnabled),
          if (duplicate && p['identityBlockedReference'] != null)
            _copy(context.l10n.enpDashReference(p['identityBlockedReference'])),
          const SizedBox(height: AppSpacing.md),
          for (final step in [
            (context.l10n.enpDashLivenessCheck, verified || pendingKyc),
            (context.l10n.enpDashGovernmentIdUpload, verified || pendingKyc),
            (context.l10n.enpDashIdentityVerification, verified),
          ]) ...[
            Row(
              children: [
                Expanded(child: _copy(step.$1)),
                Text(
                  step.$2
                      ? context.l10n.enpDashComplete
                      : context.l10n.enpDashPending,
                  style: TextStyle(
                    color: step.$2
                        ? AppSemanticColors.success
                        : AppSemanticColors.warning,
                  ),
                ),
              ],
            ),
            const Divider(height: 24),
          ],
        ],
        minHeight: 360,
        onTap: () => _web('/profile?focus=kyc'),
      ),
      _tile(context.l10n.enpDashNotarizationServices, Icons.approval_outlined, [
        _service(
          context.l10n.enpDashManageAppointments,
          (counts['pending'] as num? ?? 0) == 0
              ? context.l10n.enpDashNoPendingRequests
              : context.l10n.enpDashPendingRequests(counts['pending']),
          Icons.event,
          _appointments,
        ),
        _service(
          context.l10n.enpDashIenSession,
          context.l10n.enpDashResumeInPersonElectronic,
          Icons.draw_outlined,
          () => _appointments(true),
        ),
        _service(
          context.l10n.enpDashDocumentVerifier,
          context.l10n.enpDashConfirmANotarizedPdf,
          Icons.verified_user_outlined,
          () => _web('/verify/document'),
        ),
      ], minHeight: 360),
    ];
  }

  String _documentTypeLabel(String key) {
    final l10n = context.l10n;
    return switch (key) {
      '' => l10n.enpApptsOther,
      'acknowledgment' => l10n.enpDetailAcknowledgment,
      'jurat' => l10n.enpDetailJurat,
      'oath_affirmation' => l10n.enpDetailOathAffirmation,
      'copy_certification' => l10n.enpDetailCopyCertification,
      'signature_witnessing' => l10n.enpDetailSignatureWitnessing,
      'consultation' => l10n.enpDetailConsultation,
      _ => key.replaceAll('_', ' '),
    };
  }

  Widget _balance(DashboardData d) {
    final p = d.profile;
    final tokens = d.map('tokens');
    final debt = (tokens['tokenDebt'] as num? ?? 0) > 0;
    final grant = p['tokenGrantFromSubOrg'] == true;
    final enabled = p['tokenPurchaseModuleEnabled'] == true;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      margin: const EdgeInsets.only(bottom: AppSpacing.md),
      decoration: BoxDecoration(
        color: debt ? AppSemanticColors.warningContainer : AppPalette.white,
        border: Border.all(
          color: debt
              ? AppSemanticColors.warning.withValues(alpha: 0.4)
              : EnpTheme.border,
        ),
        borderRadius: BorderRadius.circular(AppRadius.card),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: AppSpacing.huge,
                height: 48,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: EnpTheme.primary.withValues(alpha: .08),
                  border: Border.all(
                    color: EnpTheme.primary.withValues(alpha: .25),
                    width: 2,
                  ),
                ),
                child: Text(
                  context.l10n.enpDashQreditSymbol,
                  // The symbol is the badge's icon, not reading text: scaled with the
                  // reader's text size it outgrew its 48 dp circle and was clipped
                  // (MQA-10, iOS 11/3 at 200%). Icons keep their size the same way.
                  textScaler: TextScaler.noScaling,
                  style: TextStyle(
                    fontSize: AppTypeScale.headingLarge.fontSize,
                    fontWeight: FontWeight.bold,
                    color: EnpTheme.primary,
                  ),
                ),
              ),
              const SizedBox(width: AppSpacing.md),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.l10n.enpDashAvailableQredits,
                      style: const TextStyle(
                        fontSize: AppTypeScale.sizeCompact,
                        color: EnpTheme.muted,
                        letterSpacing: .5,
                      ),
                    ),
                    Text(
                      (tokens['availableTokens'] ?? 0).toString(),
                      style: TextStyle(
                        fontSize: AppTypeScale.headingLarge.fontSize,
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    if (debt)
                      _copy(
                        context.l10n.enpDashOutstandingDebtQreditsClear(
                          tokens['tokenDebt'],
                        ),
                      )
                    // **Paid for, and not spendable yet** (`WN-289`). The wallet's
                    // `availableTokens` deliberately excludes Qredits whose AltPayNet
                    // approval has not come back — `storedPendingApprovalTokens` is
                    // exactly that gap — so an ENP who has just paid sees a balance that
                    // did not move and no reason for it. Said here rather than left to
                    // be discovered as a failed payment.
                    else if ((tokens['pendingApprovalTokens'] as num? ?? 0) > 0)
                      _copy(
                        context.l10n.enpDashQreditsPaidAndWaiting(
                          tokens['pendingApprovalTokens'],
                        ),
                      )
                    else if ((tokens['fromCancellationTokens'] as num? ?? 0) >
                        0)
                      _copy(
                        context.l10n.enpDashFromCancelledBookings(
                          tokens['fromCancellationTokens'],
                        ),
                      ),
                    if (!enabled && !grant)
                      Text(
                        context.l10n.enpDashQreditsComingSoon,
                        style: const TextStyle(
                          fontSize: AppTypeScale.sizeCompact,
                          color: EnpTheme.muted,
                          height: 1.5,
                        ),
                      ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          FilledButton(
            onPressed: grant || enabled
                ? () => _web('/profile?focus=tokens')
                : null,
            style: !enabled && !grant
                ? FilledButton.styleFrom(
                    disabledBackgroundColor: EnpTheme.accent.withValues(
                      alpha: .6,
                    ),
                    disabledForegroundColor: AppPalette.white,
                  )
                : null,
            child: Text(
              grant
                  ? context.l10n.enpDashRequestQredits
                  : enabled
                  ? context.l10n.enpDashPurchaseQredits
                  : context.l10n.enpDashAvailableSoon,
            ),
          ),
        ],
      ),
    );
  }

  String _localCertificate(Map<String, dynamic> p) {
    final certificate = '${p['certificateId'] ?? ''}';
    if (certificate.isNotEmpty && !certificate.startsWith('QL-ENP')) {
      return certificate;
    }
    final id = '${p['id']}'.replaceAll('-', '').toUpperCase();
    final date = DateTime.tryParse('${p['createdAt']}');
    return date == null
        ? 'QL-ENP-${id.substring(0, id.length.clamp(0, 20))}'
        : 'QL-ENP-${DateFormat('yyyyMMdd').format(date)}-${id.substring(0, id.length.clamp(0, 12))}';
  }

  (String, String) _commissionAction(DashboardData d) {
    final apps = d.list('commissions');
    const path = '/enp-commission-application/apply';
    if (apps.isEmpty) return (context.l10n.enpDashSubmitRequirements, path);
    final a = apps.first;
    final hearing = Map<String, dynamic>.from(
      a['summaryHearing'] as Map? ?? {},
    );
    if (hearing['roomId'] != null &&
        (a['hearingStatus'] == 'ended' ||
            ['approved', 'rejected'].contains(a['status']))) {
      return (
        context.l10n.enpDashViewHearingOutcome,
        '/commission-hearings/${hearing['roomId']}/notice',
      );
    }
    if (a['status'] == 'hearing_scheduled' && hearing['lobbyPath'] is String) {
      return (
        context.l10n.enpDashOpenHearingLobby2,
        hearing['lobbyPath'] as String,
      );
    }
    return (
      a['status'] == 'rejected'
          ? context.l10n.enpDashReviewApplication
          : context.l10n.enpDashViewSubmittedRequirements,
      path,
    );
  }

  List<Widget> _hearing(DashboardData d) {
    final scheduled = d
        .list('commissions')
        .map(
          (a) => Map<String, dynamic>.from(a['summaryHearing'] as Map? ?? {}),
        )
        .where((h) => h['scheduledAt'] != null);
    if (scheduled.isEmpty) return [];
    final hearing = scheduled.first;
    return [
      _tile(
        context.l10n.enpDashCommissionSummaryHearing,
        Icons.account_balance_outlined,
        [
          _copy(context.l10n.enpDashScheduled(hearing['scheduledAt'])),
          if (hearing['lobbyPath'] is String)
            FilledButton(
              onPressed: () => _web(hearing['lobbyPath'] as String),
              child: Text(context.l10n.enpDashOpenHearingLobby),
            ),
        ],
      ),
    ];
  }
}
