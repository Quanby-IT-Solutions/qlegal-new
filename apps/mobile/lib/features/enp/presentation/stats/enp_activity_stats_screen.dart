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
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/core/theme/app_typography.dart';
import 'package:mobile/core/theme/enp_theme.dart';
import 'package:mobile/features/delivery/presentation/screens/notarized_pdf_viewer_screen.dart';
import 'package:mobile/features/enp/data/enp_appointments.dart'
    show EnpRecord, enpError, enpUpcomingAppointments;
import 'package:mobile/features/enp/data/enp_dashboard.dart';
import 'package:mobile/features/enp/presentation/enp_dashboard_charts.dart';
import 'package:mobile/features/enp/presentation/tools/enp_tools_widgets.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Charts, earnings tiles and former Home practice stats — More → Practice →
/// Activity & stats (clean layout §2.1 / §7).
class EnpActivityStatsScreen extends ConsumerStatefulWidget {
  const EnpActivityStatsScreen({super.key});

  @override
  ConsumerState<EnpActivityStatsScreen> createState() =>
      _EnpActivityStatsScreenState();
}

class _EnpActivityStatsScreenState
    extends ConsumerState<EnpActivityStatsScreen> {
  final DateTime _now = DateTime.now();
  bool _certificateBusy = false;

  Future<void> _web(String path) async {
    final String base = AppConfig.webPortalUrl;
    final Uri uri = path.startsWith('https://')
        ? Uri.parse(path)
        : Uri.parse(base).resolve(path);
    if (!<String>['http', 'https'].contains(uri.scheme)) return;
    final String portalFailed = context.l10n.enpDashOpenPortalFailed;
    try {
      if (!await launchUrl(uri, mode: LaunchMode.externalApplication)) {
        throw StateError(portalFailed);
      }
    } on Object catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(enpError(e))));
      }
    }
  }

  void _appointments({bool inPerson = false, bool sessions = false}) =>
      context.go(
        '${AppRoutes.enpAppointments}${inPerson
            ? '?tab=in-person'
            : sessions
            ? '?tab=sessions'
            : ''}',
      );

  Future<void> _certificate({bool share = false, bool sync = false}) async {
    if (_certificateBusy) return;
    setState(() => _certificateBusy = true);
    try {
      final EnpDashboardClient client = ref.read(enpDashboardClientProvider);
      if (sync) {
        await client.syncCertificate();
        ref.invalidate(enpDashboardProvider);
      } else {
        final Uint8List bytes = Uint8List.fromList(
          await client.certificatePdf(),
        );
        if (!mounted) return;
        if (share) {
          final RenderBox box = context.findRenderObject() as RenderBox;
          await SharePlus.instance.share(
            ShareParams(
              files: <XFile>[
                XFile.fromData(bytes, mimeType: 'application/pdf'),
              ],
              fileNameOverrides: <String>['ENP-certificate.pdf'],
              sharePositionOrigin: box.localToGlobal(Offset.zero) & box.size,
            ),
          );
        } else {
          final Directory dir = await Directory(
            '${(await getTemporaryDirectory()).path}/enp-certificate',
          ).create();
          final File file = await File(
            '${dir.path}/certificate.pdf',
          ).writeAsBytes(bytes);
          try {
            if (mounted) {
              await Navigator.of(context).push(
                QPage.imperative<void>(
                  builder: (BuildContext ctx) => Scaffold(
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
    } on Object catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(enpError(e))));
      }
    } finally {
      if (mounted) setState(() => _certificateBusy = false);
    }
  }

  String _documentTypeLabel(String key) {
    final AppL10n l10n = context.l10n;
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

  String _localCertificate(Map<String, dynamic> p) {
    final String certificate = '${p['certificateId'] ?? ''}';
    if (certificate.isNotEmpty && !certificate.startsWith('QL-ENP')) {
      return certificate;
    }
    final String id = '${p['id']}'.replaceAll('-', '').toUpperCase();
    final DateTime? date = DateTime.tryParse('${p['createdAt']}');
    return date == null
        ? 'QL-ENP-${id.substring(0, id.length.clamp(0, 20))}'
        : 'QL-ENP-${DateFormat('yyyyMMdd').format(date)}-${id.substring(0, id.length.clamp(0, 12))}';
  }

  (String, String) _commissionAction(DashboardData d) {
    final List<Map<String, dynamic>> apps = d.list('commissions');
    const String path = '/enp-commission-application/apply';
    if (apps.isEmpty) return (context.l10n.enpDashSubmitRequirements, path);
    final Map<String, dynamic> a = apps.first;
    final Map<String, dynamic> hearing = Map<String, dynamic>.from(
      a['summaryHearing'] as Map? ?? <dynamic, dynamic>{},
    );
    if (hearing['roomId'] != null &&
        (a['hearingStatus'] == 'ended' ||
            <String>['approved', 'rejected'].contains(a['status']))) {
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
      children: <Widget>[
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
      color: tint ?? Theme.of(context).colorScheme.surfaceContainer,
      borderRadius: AppRadius.cardAll,
      clipBehavior: Clip.antiAlias,
      child: Semantics(
        container: true,
        button: onTap != null,
        child: InkWell(
          onTap: onTap,
          child: Container(
            constraints: BoxConstraints(minHeight: minHeight),
            padding: const EdgeInsets.all(AppSpacing.lg),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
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
                        color: Theme.of(
                          context,
                        ).colorScheme.surfaceContainerLowest,
                        borderRadius: BorderRadius.circular(12),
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

  Widget _accountCell(String label, String value, {bool good = false}) =>
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xxs),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              label,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: AppTypeScale.sizeCompact,
                fontWeight: FontWeight.w500,
                color: Theme.of(context).hintColor,
              ),
            ),
            const SizedBox(height: AppSpacing.xxs),
            Row(
              children: <Widget>[
                if (good) ...<Widget>[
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
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: AppTypeScale.caption.fontSize,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      );

  Widget _stat(
    String label,
    String value,
    String subtitle,
    IconData icon, {
    bool good = false,
    VoidCallback? tap,
  }) => _tile(label, icon, <Widget>[
    Row(
      children: <Widget>[
        if (good) ...<Widget>[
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
      _tile('$section unavailable', Icons.error_outline, <Widget>[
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
  ) => Padding(
    padding: const EdgeInsets.only(bottom: AppSpacing.sm),
    child: Material(
      color: Theme.of(context).colorScheme.surfaceContainerLowest,
      borderRadius: BorderRadius.circular(12),
      clipBehavior: Clip.antiAlias,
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
    ),
  );

  List<Widget> _body(DashboardData d) {
    final Map<String, dynamic> p = d.profile;
    final Map<String, dynamic> counts = d.counts;
    final num active =
        (counts['confirmed'] as num? ?? 0) +
        (counts['in_session'] as num? ?? 0);
    // Same definition as Home KPI / Sessions Booked (N-04).
    final List<EnpRecord> upcoming = enpUpcomingAppointments(
      d.appointments,
      _now,
    );
    final List<({String key, int value})> types = d.documentTypeCounts();
    final bool duplicate = p['identityReviewReason'] == 'dedupe_match';
    final bool verified = p['identityStatus'] == 'verified';
    final bool pendingKyc = p['identityStatus'] == 'pending';
    final bool certified = p['certificateStatus'] == 'active';
    final bool complete = p['onboardingStep'] == 'complete';
    final Map<String, dynamic> validation = Map<String, dynamic>.from(
      p['commissionValidation'] as Map? ?? <dynamic, dynamic>{},
    );
    final String sc = !certified
        ? '—'
        : validation['blocked'] == true
        ? context.l10n.enpDashBlocked
        : validation['status'] == 'expiring' &&
              validation['warningTier'] != null
        ? context.l10n.enpDashDayNotice(validation['warningTier'])
        : '${p['commissionNumber'] ?? ''}'.isEmpty || !complete
        ? context.l10n.enpDashPending
        : context.l10n.enpDashActive;
    final String scHint = !certified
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
    final bool lms = p['lmsCertificationEnabled'] == true;
    final Map<String, dynamic> cert = d.map('certificate');
    final bool canView =
        lms || (certified && '${p['certificateId'] ?? ''}'.startsWith('QLRN-'));
    final String certId = cert['issued'] == true
        ? '${cert['certificateNumber']}'
        : lms
        ? certified
              ? context.l10n.enpDashCertifiedUseViewTo
              : context.l10n.enpDashNotIssuedByQlearn
        : _localCertificate(p);

    return <Widget>[
      _heading(context.l10n.enpDashActivityStatistics, Icons.approval_outlined),
      if (d.errors['appointments'] != null)
        _error(
          context.l10n.enpDashActivityStatistics,
          d.errors['appointments']!,
        )
      else ...<Widget>[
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
          tap: () => _appointments(sessions: true),
        ),
        _tile(
          context.l10n.enpDashDocumentTypeOverview,
          Icons.approval_outlined,
          <Widget>[
            DashboardDonut(
              items: <Map<String, dynamic>>[
                for (final t in types)
                  <String, dynamic>{
                    'label': _documentTypeLabel(t.key),
                    'value': t.value,
                  },
              ],
              total: types.fold<num>(0, (num sum, t) => sum + t.value),
            ),
          ],
          minHeight: 360,
          onTap: _appointments,
        ),
        _tile(context.l10n.enpDashMonthlyEarnings, Icons.calendar_today, <
          Widget
        >[DashboardBars(values: d.monthly(_now))], minHeight: 360),
      ],
      const SizedBox(height: AppSpacing.md),
      _heading(
        context.l10n.enpDashAccountStatus,
        Icons.workspace_premium_outlined,
      ),
      _tile(context.l10n.enpDashAccountStatus, Icons.workspace_premium_outlined, <
        Widget
      >[
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Expanded(
              child: _accountCell(
                context.l10n.enpDashCertification,
                certified
                    ? context.l10n.enpDashEnpCertified
                    : p['certificateStatus'] == 'passed'
                    ? context.l10n.enpDashExamPassed
                    : context.l10n.enpDashNotCertified,
                good: certified,
              ),
            ),
            Expanded(
              child: _accountCell(
                context.l10n.enpDashKycStatus,
                verified
                    ? context.l10n.enpDashVerified
                    : pendingKyc
                    ? context.l10n.enpDashInProgress
                    : context.l10n.enpDashNotDone,
                good: verified,
              ),
            ),
            Expanded(
              child: _accountCell(
                context.l10n.enpDashScCommission,
                sc,
                good: sc == context.l10n.enpDashActive,
              ),
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.sm),
        _copy(
          certified
              ? context.l10n.enpDashCommissionId(
                  '${p['commissionNumber'] ?? '${p['id']}'.replaceAll('-', '').toUpperCase().split('').reversed.take(8).toList().reversed.join()}',
                )
              : p['certificateStatus'] == 'passed'
              ? context.l10n.enpDashFinalizeCertificate
              : context.l10n.enpDashCompleteCertification,
        ),
        _copy(
          verified
              ? context.l10n.enpDashKycComplete
              : pendingKyc
              ? context.l10n.enpDashVerificationUnderReview
              : context.l10n.enpDashCompleteKycVerification,
        ),
        _copy(scHint),
      ]),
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
      _tile(
        d.missingCredentials.isEmpty
            ? context.l10n.enpDashEnpProfileAlreadySet
            : context.l10n.enpDashCompleteYourEnpProfile,
        d.missingCredentials.isEmpty
            ? Icons.check_circle_outline
            : Icons.error_outline,
        <Widget>[
          _copy(
            d.missingCredentials.isEmpty
                ? context.l10n.enpDashYourNotarialCredentialsAre
                : context.l10n.enpDashCompleteTheseFieldsFor,
          ),
          if (d.missingCredentials.isNotEmpty) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
            Text(
              context.l10n.enpDashMissingFields,
              style: TextStyle(
                fontSize: AppTypeScale.caption.fontSize,
                fontWeight: FontWeight.w500,
              ),
            ),
            for (final String missing in d.missingCredentials)
              _copy('• $missing'),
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
          <Widget>[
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
      _tile(
        lms
            ? context.l10n.enpDashYourNotariophEnpCertificate
            : context.l10n.enpDashYourCertificate,
        Icons.article_outlined,
        <Widget>[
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
          const SizedBox(height: AppSpacing.sm),
          if (d.errors['certificate'] != null)
            _copy(context.l10n.enpDashQlearnMetadataUnavailableTry),
          if (cert['issued'] == true)
            _copy(
              context.l10n.enpDashCertIssued(
                '${cert['issuedAt']}',
                '${cert['certificateNumber']}',
              ),
            )
          else
            _copy(
              lms
                  ? context.l10n.enpDashClickViewToLoad
                  : context.l10n.enpDashViewDownloadAreUnavailable,
            ),
          // N-15: no fixed minHeight / trailing gap when there are no actions.
          if (canView) ...<Widget>[
            const SizedBox(height: AppSpacing.md),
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
          if (lms) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: <Widget>[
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
          ],
          if (cert['publicVerifyUrl'] is String) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            OutlinedButton(
              onPressed: () => _web(cert['publicVerifyUrl'] as String),
              child: Text(context.l10n.enpDashCertVerify),
            ),
          ],
        ],
      ),
      _tile(context.l10n.enpDashIdentityVerification, Icons.shield_outlined, <
        Widget
      >[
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
        for (final (String, bool) step in <(String, bool)>[
          (context.l10n.enpDashLivenessCheck, verified || pendingKyc),
          (context.l10n.enpDashGovernmentIdUpload, verified || pendingKyc),
          (context.l10n.enpDashIdentityVerification, verified),
        ]) ...<Widget>[
          Row(
            children: <Widget>[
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
      ], minHeight: 360, onTap: () => _web('/profile?focus=kyc')),
      _tile(context.l10n.enpDashNotarizationServices, Icons.approval_outlined, <
        Widget
      >[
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
          () => _appointments(inPerson: true),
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

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final AsyncValue<DashboardData> state = ref.watch(enpDashboardProvider);
    return Theme(
      data: EnpTheme.from(theme),
      child: Scaffold(
        backgroundColor: theme.colorScheme.surface,
        body: SafeArea(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: <Widget>[
              Padding(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.xs,
                  AppSpacing.xs,
                  AppSpacing.md,
                  AppSpacing.xs,
                ),
                child: QPageHeader.pushed(
                  title: l10n.enpStatsTitle,
                  onBack: () => context.canPop()
                      ? context.pop()
                      : context.go(AppRoutes.others),
                ),
              ),
              Expanded(
                child: QRefreshable(
                  onRefresh: () async {
                    ref.invalidate(enpDashboardProvider);
                    try {
                      await ref.read(enpDashboardProvider.future);
                    } catch (_) {}
                  },
                  child: state.when(
                    loading: () => ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: enpToolsPagePadding,
                      children: const <Widget>[
                        QPageListSkeleton(groups: 2, rowsPerGroup: 3),
                      ],
                    ),
                    error: (Object e, _) => ListView(
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: enpToolsPagePadding,
                      children: <Widget>[
                        QPageErrorState(
                          message: enpError(e),
                          onRetry: () =>
                              ref.invalidate(enpDashboardProvider),
                        ),
                      ],
                    ),
                    data: (DashboardData d) => ListView(
                      key: const Key('enp-activity-stats-scroll'),
                      physics: const AlwaysScrollableScrollPhysics(),
                      padding: enpToolsPagePadding,
                      children: _body(d),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
