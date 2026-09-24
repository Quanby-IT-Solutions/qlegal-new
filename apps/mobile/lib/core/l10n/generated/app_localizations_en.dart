// ignore: unused_import
import 'package:intl/intl.dart' as intl;
import 'app_localizations.dart';

// ignore_for_file: type=lint

/// The translations for English (`en`).
class AppL10nEn extends AppL10n {
  AppL10nEn([String locale = 'en']) : super(locale);

  @override
  String get appTitle => 'QLegal';

  @override
  String get appTagline => 'Your Electronic Notarization Guide';

  @override
  String get commonContinue => 'Continue';

  @override
  String get commonRefresh => 'Refresh';

  @override
  String get commonCancel => 'Cancel';

  @override
  String get commonBack => 'Back';

  @override
  String commonStepOf(int current, int total) {
    return 'Step $current of $total';
  }

  @override
  String routeNotFound(String location) {
    return 'Page not found: $location';
  }

  @override
  String get onbWelcomeGreeting => 'Hi! I\'m Qee. 👋';

  @override
  String get onbWelcomeIntro => 'I\'ll guide you through QLegal.';

  @override
  String get onbWelcomeReassurance =>
      'You don\'t need to be tech-savvy. I\'ll walk you through each step.';

  @override
  String get onbWelcomeAction => 'Let\'s get started';

  @override
  String get onbHowItWorksTitle => 'Here\'s how QLegal works';

  @override
  String get onbHowItWorksSubtitle =>
      'Notarize your documents online in just a few simple steps.';

  @override
  String get onbHowItWorksStepUpload => 'Upload your document';

  @override
  String get onbHowItWorksStepVerify => 'Verify your identity';

  @override
  String get onbHowItWorksStepMeet => 'Meet with a notary';

  @override
  String get onbHowItWorksStepReceive => 'Receive your notarized document';

  @override
  String get onbIntentTitle => 'What would you like to do today?';

  @override
  String get onbIntentSubtitle => 'This helps us personalize your experience.';

  @override
  String get onbIntentNotarize => 'Notarize a document';

  @override
  String get onbIntentSign => 'Sign a document';

  @override
  String get onbIntentInvited => 'I was invited to sign';

  @override
  String get onbIntentExploring => 'I\'m just exploring';

  @override
  String get onbNameTitle => 'What\'s your name?';

  @override
  String get onbNameSubtitle => 'Let\'s start with the basics.';

  @override
  String get onbNameFirstLabel => 'First name';

  @override
  String get onbNameFirstHint => 'Enter your first name';

  @override
  String get onbNameLastLabel => 'Last name';

  @override
  String get onbNameLastHint => 'Enter your last name';

  @override
  String get onbEmailTitle => 'What\'s your email?';

  @override
  String get onbEmailSubtitle =>
      'We\'ll use your email to secure your account and send important updates.';

  @override
  String get onbPasswordLabel => 'Create a password';

  @override
  String get onbPasswordHint => 'At least 8 characters';

  @override
  String get onbPasswordRequired => 'Please choose a password.';

  @override
  String onbPasswordTooShort(int count) {
    return 'That password is a little short. It needs at least $count characters.';
  }

  @override
  String get onbPasswordShow => 'Show password';

  @override
  String get onbPasswordHide => 'Hide password';

  @override
  String get onbEmailLabel => 'Email address';

  @override
  String get onbEmailHint => 'Enter your email address';

  @override
  String get onbVerifyEmailTitle => 'Let\'s verify your email';

  @override
  String onbVerifyEmailSentTo(String email) {
    return 'We sent a verification link to $email';
  }

  @override
  String get onbVerifyEmailInstruction =>
      'Open your email and tap Verify my email to continue.';

  @override
  String get onbVerifyEmailOpenAction => 'Open Email';

  @override
  String get onbVerifyEmailNotReceived => 'Didn\'t receive the email?';

  @override
  String get onbVerifyEmailResend => 'Resend email';

  @override
  String get onbVerifyEmailChange => 'Change email';

  @override
  String get onbConsentTitle => 'Let\'s verify your identity';

  @override
  String get onbConsentExplanation =>
      'Because notarization is a legal process, we need to confirm that you are really you.';

  @override
  String get onbConsentAssuranceSecure => 'Secure & private';

  @override
  String get onbConsentAssuranceQuick => 'Quick & easy';

  @override
  String get onbConsentAssuranceCompliant => 'Legally compliant';

  @override
  String get onbIdCaptureTitle => 'Take a photo of your ID';

  @override
  String get onbIdCaptureInstruction => 'Place your ID inside the frame.';

  @override
  String get onbIdCaptureTipCorners => 'Make sure all corners are visible';

  @override
  String get onbIdCaptureTipGlare => 'Avoid glare and shadows';

  @override
  String get onbIdCaptureTipReadable => 'Make sure text is readable';

  @override
  String get onbLivenessTitle => 'One last quick check';

  @override
  String get onbLivenessSubtitle =>
      'Look at the camera and follow the instructions.';

  @override
  String get onbLivenessPromptTurnRight =>
      'Great! Now turn your head slightly to the right.';

  @override
  String get onbSuccessTitle => 'You\'re all set! 🎉';

  @override
  String get onbSuccessSubtitle =>
      'Your identity has been successfully verified.';

  @override
  String get onbSuccessNextSteps =>
      'You can now start notarizing or signing documents with QLegal.';

  @override
  String get onbSuccessAction => 'Go to QLegal';

  @override
  String get textSizeTitle => 'Text size';

  @override
  String get textSizeDescription =>
      'Choose the size that is easiest for you to read. It applies everywhere in the app.';

  @override
  String get textSizePreview => 'Your notarized document is ready to download.';

  @override
  String get textSizeStepNormal => 'Normal';

  @override
  String get textSizeStepLarge => 'Large';

  @override
  String get textSizeStepLarger => 'Larger';

  @override
  String get textSizeStepLargest => 'Largest';

  @override
  String get textSizeStepMaximum => 'Biggest';

  @override
  String textSizeStepSemantics(
    String label,
    int percent,
    int index,
    int total,
  ) {
    return '$label, $percent percent, $index of $total';
  }

  @override
  String get navHome => 'Home';

  @override
  String get navDocuments => 'Documents';

  @override
  String get navNotifications => 'Notifications';

  @override
  String get navHelp => 'Help';

  @override
  String get supportTitle => 'Need help?';

  @override
  String get supportSubtitle => 'We\'re here for you!';

  @override
  String get supportBody =>
      'Our support team is ready to assist you at any step of the way.';

  @override
  String get supportChatTitle => 'Chat with us';

  @override
  String get supportChatSubtitle => 'We usually reply within minutes.';

  @override
  String get supportCallTitle => 'Call us';

  @override
  String supportCallNumber(String number) {
    return '$number';
  }

  @override
  String supportCallHours(String hours) {
    return '$hours';
  }

  @override
  String get supportOpenLabel => 'Get help';

  @override
  String get supportCloseLabel => 'Close help';

  @override
  String get supportCallUnavailable =>
      'Our phone line isn\'t set up in this version yet. Chat with us instead — we\'re here for you.';

  @override
  String get supportCallbackTitle => 'Request a call back';

  @override
  String get supportCallbackBody =>
      'We\'re closed right now. Leave your number and we\'ll call you when we open.';

  @override
  String get supportProactiveTitle => 'Having trouble? Let us help.';

  @override
  String get supportProactiveDismiss => 'No thanks, I\'ll keep trying';

  @override
  String get supportOfflineNote =>
      'You\'re offline, but you can still call us.';

  @override
  String get securityNoticeTitle => 'Your data is safe with us.';

  @override
  String get securityNoticeBody =>
      'We use industry-standard security to protect your information and documents.';

  @override
  String get securityNoticeAction => 'Learn more about security';

  @override
  String get securityExplainerTitle => 'How we protect your data';

  @override
  String get securityExplainerUnavailable =>
      'The full details aren\'t in this version of the app yet. If you have a question about your data right now, we can answer it.';

  @override
  String securityExplainerVersion(String version) {
    return 'Version $version';
  }

  @override
  String get localeNameEnglish => 'English';

  @override
  String get shellOfflineTitle => 'No connection right now';

  @override
  String get shellOfflineBody => 'Don\'t worry — we saved your work.';

  @override
  String get shellRetryAction => 'Try again';

  @override
  String get shellDraftSafeTitle => 'Everything you typed is safe.';

  @override
  String get shellDraftSafeBody => 'We\'ll pick up right where you left off.';

  @override
  String get shellConnectionRequiredTitle =>
      'You\'ll need a connection for this';

  @override
  String get shellConnectionRequiredBody =>
      'This step needs to reach our service. We\'ll start it as soon as you\'re back online.';

  @override
  String get shellLoadingLabel => 'Just a moment';

  @override
  String get shellLoadingBody => 'We\'re getting this ready for you.';

  @override
  String shellSupportCode(String code) {
    return 'Reference: $code';
  }

  @override
  String get shellErrorOfflineTitle => 'We can\'t reach our service';

  @override
  String get shellErrorOfflineBody =>
      'Your device isn\'t connected right now. Nothing you entered has been lost.';

  @override
  String get shellErrorTimeoutTitle => 'That took longer than expected';

  @override
  String get shellErrorTimeoutBody =>
      'The connection is slow at the moment. Trying again usually works.';

  @override
  String get shellErrorServerTitle => 'Something went wrong on our side';

  @override
  String get shellErrorServerBody =>
      'This isn\'t anything you did. Please try again in a moment.';

  @override
  String get shellErrorSessionTitle => 'Please sign in again';

  @override
  String get shellErrorSessionBody =>
      'For your security, we signed you out after a while away. Your progress is saved.';

  @override
  String get shellErrorForbiddenTitle => 'This isn\'t available to you';

  @override
  String get shellErrorForbiddenBody =>
      'Your account doesn\'t have access to this. Our team can tell you why.';

  @override
  String get shellErrorNotFoundTitle => 'We couldn\'t find that';

  @override
  String get shellErrorNotFoundBody =>
      'It may have been moved or removed. Going back should help.';

  @override
  String get shellErrorConflictTitle =>
      'This looks like it already went through';

  @override
  String get shellErrorConflictBody =>
      'We didn\'t send it twice. Please check before trying again.';

  @override
  String get shellErrorValidationTitle => 'Some details need another look';

  @override
  String get shellErrorValidationBody => 'We\'ve marked the ones to check.';

  @override
  String get shellErrorValidationBodyUnmarked =>
      'Please check the details you entered.';

  @override
  String get shellErrorUnknownTitle => 'Something unexpected happened';

  @override
  String get shellErrorUnknownBody =>
      'We\'re not sure what went wrong. Our team can help you from here.';

  @override
  String get shellTimeoutWarningTitle => 'Do you need more time?';

  @override
  String get shellTimeoutWarningBody =>
      'We\'ll close this shortly to keep your details secure. Everything you\'ve entered is saved either way.';

  @override
  String get shellTimeoutExtendAction => 'I need more time';

  @override
  String get shellTimeoutContinueAction => 'I\'m still here';

  @override
  String get shellTimeoutExpiredTitle => 'We closed this to keep it secure';

  @override
  String get shellTimeoutExpiredBody =>
      'Everything you entered is still here. Pick up where you left off.';

  @override
  String get shellOfflineIndicatorSemantics =>
      'You are offline. Your work is saved.';

  @override
  String get onbWelcomeSignInPrompt => 'Already have an account?';

  @override
  String get onbWelcomeSignInAction => 'Sign in';

  @override
  String get onbStepWelcome => 'Welcome';

  @override
  String get onbHowItWorksIntro =>
      'Notarize your documents online in just a few simple steps.';

  @override
  String get onbHowStepUploadTitle => 'Upload';

  @override
  String get onbHowStepUploadDetail => 'your document';

  @override
  String get onbHowStepVerifyTitle => 'Verify';

  @override
  String get onbHowStepVerifyDetail => 'your identity';

  @override
  String get onbHowStepNotaryTitle => 'Meet with';

  @override
  String get onbHowStepNotaryDetail => 'a notary';

  @override
  String get onbHowStepReceiveTitle => 'Receive your';

  @override
  String get onbHowStepReceiveDetail => 'notarized document';

  @override
  String get onbHowItWorksStepsLabel => 'How notarizing works, in four steps';

  @override
  String get onbContinueAction => 'Continue';

  @override
  String get onbStepHowItWorks => 'How it works';

  @override
  String get onbChooseOptionTitle => 'What would you like to do today?';

  @override
  String get onbChooseOptionIntro =>
      'This helps us personalize your experience.';

  @override
  String get onbIntentExplore => 'I\'m just exploring';

  @override
  String get onbChooseOptionListLabel =>
      'What would you like to do? Four options';

  @override
  String onbIntentSelected(String option) {
    return '$option selected';
  }

  @override
  String get onbStepChooseOption => 'Choose an option';

  @override
  String get onbUseGoogleAction => 'Continue with Google';

  @override
  String get onbUseGoogleHint =>
      'We\'ll use your Google name and email, so you can skip these steps.';

  @override
  String get onbYourNameTitle => 'What\'s your name?';

  @override
  String get onbYourNameIntro => 'Let\'s start with the basics.';

  @override
  String get onbFirstNameLabel => 'First name';

  @override
  String get onbFirstNameHint => 'Enter your first name';

  @override
  String get onbMiddleNameLabel => 'Middle name (optional)';

  @override
  String get onbMiddleNameHint => 'e.g. Santos';

  @override
  String get onbSuffixLabel => 'Suffix (optional)';

  @override
  String get onbSuffixHint => 'e.g. Jr.';

  @override
  String get onbLastNameLabel => 'Last name';

  @override
  String get onbLastNameHint => 'Enter your last name';

  @override
  String get onbNameLegalNote =>
      'Use the name exactly as it appears on your government-issued ID. It will appear on your notarial record.';

  @override
  String get onbNameErrorEmptyFirst =>
      'Please enter your first name. We need it to match your ID later.';

  @override
  String get onbNameErrorEmptyLast =>
      'Please enter your last name. We need it to match your ID later.';

  @override
  String get onbNameErrorCharacters =>
      'Names can use letters, spaces, hyphens and apostrophes. Please remove anything else.';

  @override
  String get onbNameErrorTooLong =>
      'That name is longer than we can store. Please shorten it.';

  @override
  String get onbStepYourName => 'Your name';

  @override
  String get onbYourEmailTitle => 'What\'s your email?';

  @override
  String get onbYourEmailIntro =>
      'We\'ll use your email to secure your account and send important updates.';

  @override
  String get onbEmailErrorEmpty =>
      'Please enter your email address. We\'ll send your verification message there.';

  @override
  String get onbEmailErrorIncomplete =>
      'That email address doesn\'t look complete. It should look like juan@email.com.';

  @override
  String get onbEmailAlreadyRegisteredTitle => 'You already have an account';

  @override
  String get onbEmailAlreadyRegisteredBody =>
      'This email is already registered. Sign in instead and we\'ll pick up where you left off.';

  @override
  String get onbEmailSignInInstead => 'Sign in instead';

  @override
  String get onbStepYourEmail => 'Your email';

  @override
  String get onbVerifySentTo => 'We sent a verification code to';

  @override
  String get onbVerifyInstruction =>
      'Open your email and enter the 6-digit code to continue.';

  @override
  String get onbVerifySpamReminder =>
      'Can\'t find it? Have a look in your spam or junk folder.';

  @override
  String get onbVerifyCodeLabel => '6-digit code';

  @override
  String get onbVerifyCodeHint => 'Enter the code';

  @override
  String get onbVerifyOpenEmail => 'Open Email';

  @override
  String get onbVerifySubmitCode => 'Verify my email';

  @override
  String get onbVerifyNotReceived => 'Didn\'t receive the email?';

  @override
  String get onbVerifyResend => 'Resend email';

  @override
  String onbVerifyResendIn(int seconds) {
    return 'Resend email in ${seconds}s';
  }

  @override
  String get onbVerifyChangeEmail => 'Change email';

  @override
  String get onbVerifyExpiredTitle => 'That code has expired';

  @override
  String get onbVerifyExpiredBody =>
      'Codes last a few minutes for your security. We can send you a new one now.';

  @override
  String get onbVerifySendNewCode => 'Send me a new code';

  @override
  String get onbVerifyCodeWrong =>
      'That code didn\'t match. Please check it and try again, or ask for a new one.';

  @override
  String get onbVerifyCodeMalformed =>
      'The code is 6 digits. Please enter all of them.';

  @override
  String get onbVerifyResendAnnouncement => 'A new code is on its way.';

  @override
  String get onbStepVerifyEmail => 'Verify email';

  @override
  String get onbIdentityIntroTitle => 'Let\'s verify your identity';

  @override
  String get onbAssuranceSecure => 'Secure & private';

  @override
  String get onbAssuranceQuick => 'Quick & easy';

  @override
  String get onbAssuranceCompliant => 'Legally compliant';

  @override
  String get onbAssuranceListLabel => 'What this means for you';

  @override
  String get onbAcceptedIdsHeading => 'IDs we accept';

  @override
  String get onbAcceptedIdsUnavailable =>
      'We\'ll show the full list of accepted IDs here. In the meantime, our team can tell you whether yours will work.';

  @override
  String get onbConsentLabel =>
      'I agree to QLegal verifying my identity using my government ID and a photo of my face.';

  @override
  String get onbConsentRequired =>
      'Please agree above so we can verify your identity.';

  @override
  String get onbConsentVersionUnavailable => 'Privacy Notice version pending';

  @override
  String get onbCameraPrePermissionTitle => 'Next, we\'ll need your camera';

  @override
  String get onbCameraPrePermissionBody =>
      'Your phone will ask for permission. We use the camera only to photograph your ID and take a short video of your face, and nothing else.';

  @override
  String get onbCameraPrePermissionAction => 'Continue';

  @override
  String get onbCameraDeniedTitle => 'We can\'t verify without the camera';

  @override
  String get onbCameraDeniedBody =>
      'Identity verification needs a photo of your ID and of you. You can turn the camera on in Settings, or talk to us and we\'ll find another way.';

  @override
  String get onbCameraOpenSettings => 'Open Settings';

  @override
  String get onbStepIdentityIntro => 'Identity intro';

  @override
  String get onbIdCaptureIntro => 'Place your ID inside the frame.';

  @override
  String get onbIdCaptureBackTitle => 'Now the back of your ID';

  @override
  String get onbIdTipCorners => 'Make sure all corners are visible';

  @override
  String get onbIdTipGlare => 'Avoid glare and shadows';

  @override
  String get onbIdTipReadable => 'Make sure text is readable';

  @override
  String get onbIdTipsLabel => 'Tips for a good photo';

  @override
  String get onbIdTakePhoto => 'Take photo';

  @override
  String get onbIdChooseFromGallery => 'Choose from gallery';

  @override
  String get onbIdReviewTitle => 'Does this look right?';

  @override
  String get onbIdRetake => 'Retake';

  @override
  String get onbIdUsePhoto => 'Use this photo';

  @override
  String get onbIdRejectBlurry =>
      'The photo was a bit blurry. Let\'s take it again — hold the phone steady and tap the button once.';

  @override
  String get onbIdRejectGlare =>
      'There\'s a reflection across your ID. Let\'s take it again — tilt the card slightly away from the light.';

  @override
  String get onbIdRejectCorners =>
      'A corner was outside the frame. Let\'s take it again — move the phone back a little so the whole card fits.';

  @override
  String get onbIdRejectTooDark =>
      'It was too dark to read. Let\'s take it again — move somewhere brighter.';

  @override
  String get onbIdRejectWrongDocument =>
      'That doesn\'t look like a government ID. Let\'s try again with one from the accepted list.';

  @override
  String get onbIdRejectUnclear =>
      'That one didn\'t come through. Let\'s take it again in good light.';

  @override
  String get onbIdNeedsReviewTitle => 'We\'re checking your ID';

  @override
  String get onbIdNeedsReviewBody =>
      'Someone from our team is taking a look. We\'ll let you know as soon as it\'s done — you don\'t need to wait here.';

  @override
  String get onbIdCameraBlockedTitle => 'We can\'t open the camera';

  @override
  String get onbIdCameraBlockedBody =>
      'The ID check needs your camera. Check that camera access is allowed for Q-Legal in your device settings, then try again.';

  @override
  String get onbIdUnavailableTitle => 'We can\'t open the ID check yet';

  @override
  String get onbIdUnavailableBody =>
      'This part of verification isn\'t ready on this version of the app. Our team can tell you what to do next.';

  @override
  String get onbStepIdVerification => 'ID verification';

  @override
  String get onbLivenessIntro =>
      'Look at the camera and follow the instructions.';

  @override
  String get onbLivenessStepCentre => 'Look straight at the camera.';

  @override
  String get onbLivenessStepTurnRight =>
      'Great! Now turn your head slightly to the right.';

  @override
  String get onbLivenessStepTurnLeft =>
      'Nearly done. Now turn your head slightly to the left.';

  @override
  String onbLivenessProgress(int current, int total) {
    return 'Step $current of $total';
  }

  @override
  String get onbLivenessReadyTitle => 'Get comfortable';

  @override
  String get onbLivenessReadyBody =>
      'Hold your phone at eye level. We\'ll start in a moment — there\'s no rush.';

  @override
  String onbLivenessCountdown(int seconds) {
    return 'Starting in $seconds';
  }

  @override
  String get onbLivenessStart => 'I\'m ready';

  @override
  String get onbLivenessFailFaceNotFound =>
      'We lost sight of your face. Let\'s try again — hold the phone at eye level.';

  @override
  String get onbLivenessFailTooFast =>
      'That was a little quick for us. Let\'s try again — move slowly.';

  @override
  String get onbLivenessFailTooDark =>
      'It was too dark to see clearly. Let\'s try again somewhere brighter.';

  @override
  String get onbLivenessFailUnclear =>
      'That check didn\'t complete. Let\'s try again in good light.';

  @override
  String get onbLivenessAssistedTitle => 'We can do this with you instead';

  @override
  String get onbLivenessAssistedBody =>
      'If this check is difficult, a member of our team can verify you directly. It takes a few minutes and works the same way.';

  @override
  String get onbLivenessAssistedAction => 'Verify with our team instead';

  @override
  String get onbLivenessAssistedRequested =>
      'We\'ve asked our team to help. They\'ll be in touch shortly, and you don\'t need to wait here.';

  @override
  String get onbStepLiveness => 'Liveness check';

  @override
  String get onbSuccessActionNotarize => 'Start my notarization';

  @override
  String get onbSuccessActionSign => 'Start signing my document';

  @override
  String get onbSuccessActionInvited => 'Open my invitation';

  @override
  String get onbSuccessActionExplore => 'Take a look around';

  @override
  String get onbPendingTitle => 'We\'re checking your details';

  @override
  String get onbPendingBody =>
      'Someone from our team is reviewing your ID. We\'ll notify you as soon as it\'s done — you don\'t need to stay on this screen.';

  @override
  String onbPendingWindow(String window) {
    return 'Most reviews finish within $window.';
  }

  @override
  String get onbStepCompleted => 'Completed';

  @override
  String get mfaTitle => 'Enter your code';

  @override
  String mfaSentTo(String email) {
    return 'We sent a 6-digit code to $email.';
  }

  @override
  String get mfaSentToUnknown =>
      'We sent a 6-digit code to your email address.';

  @override
  String get mfaCodeFieldLabel => '6-digit code';

  @override
  String mfaResendIn(String countdown) {
    return 'Didn\'t get it? Resend in $countdown';
  }

  @override
  String get mfaResendNow => 'Didn\'t get it? Send a new code';

  @override
  String get mfaResendAnnouncement => 'A new code is on its way.';

  @override
  String get mfaReassurance =>
      'Take your time — this code won\'t expire for 5 minutes.';

  @override
  String get mfaErrorWrongCode =>
      'That code doesn\'t match. Check the six digits in your email and enter them again.';

  @override
  String get mfaErrorExpired =>
      'That code has expired. Codes last 5 minutes — send a new one and we\'ll email it straight away.';

  @override
  String get mfaErrorNoChallenge =>
      'We don\'t have a code waiting for you. Send a new one to continue.';

  @override
  String get mfaCodeIncomplete => 'Please enter all 6 digits.';

  @override
  String get mfaSubmitting => 'Checking your code';

  @override
  String get mfaUnavailableTitle => 'We can\'t check your code yet';

  @override
  String get mfaUnavailableBody =>
      'Signing in on this app isn\'t finished yet, so we can\'t send or check codes here. Get help and we\'ll sort it out with you.';

  @override
  String get signInTitle => 'Welcome back';

  @override
  String get signInSubtitle => 'Sign in to continue';

  @override
  String get signInAction => 'Sign in';

  @override
  String get signInPasswordLabel => 'Password';

  @override
  String get signInPasswordRequired => 'Please enter your password.';

  @override
  String get signInPasswordTooShort => 'Passwords are at least 8 characters.';

  @override
  String get signInSuccessTitle => 'Welcome back!';

  @override
  String get signInSuccessBody => 'You have signed in successfully.';

  @override
  String get signInNoAccountPrompt => 'Don\'t have an account?';

  @override
  String get signInCreateAccountAction => 'Sign Up';

  @override
  String get signInOrDivider => 'or';

  @override
  String get signInWithGoogle => 'Continue with Google';

  @override
  String get signInWithGoogleUnavailable =>
      'We couldn\'t sign you in with Google just then. Please try again, or use your email.';

  @override
  String get signInWithGoogleNotSupported =>
      'Google sign-in isn\'t available for this app right now. Please sign in with your email address.';

  @override
  String get signInThrottledTitle => 'Too many attempts';

  @override
  String get signInThrottledBody =>
      'For your security we\'ve paused sign-in for a moment. Wait a minute and try again.';

  @override
  String get signInWrongCredentialsTitle => 'That didn\'t match';

  @override
  String get signInWrongCredentialsBody =>
      'That email and password don\'t match an account. Check them and try again, or reset your password.';

  @override
  String get signInCodeNeedsEmailTitle => 'Check your email address';

  @override
  String get signInWithCodeEntry => 'Email me a sign-in code';

  @override
  String get recoveryEntry => 'Can\'t get in?';

  @override
  String get recoveryTitle => 'Can\'t get in?';

  @override
  String get recoveryIntro =>
      'No problem. Choose the way that\'s easiest for you.';

  @override
  String get recoveryEmailTitle => 'Reset by email';

  @override
  String get recoveryEmailSubtitle => 'We\'ll send you a simple link';

  @override
  String get recoveryCallTitle => 'Call us and we\'ll help';

  @override
  String recoveryCallSubtitle(String hotline, String hours) {
    return '$hotline · $hours';
  }

  @override
  String get recoveryCallUnavailable =>
      'Our phone line isn\'t set up in the app yet';

  @override
  String get recoveryChatTitle => 'Chat with support';

  @override
  String get recoveryChatSubtitle => 'We usually reply within minutes';

  @override
  String get recoveryChatUnavailable =>
      'Chat isn\'t switched on in the app yet';

  @override
  String get recoveryUnavailableHint =>
      'Use one of the other options above and we\'ll help you from there.';

  @override
  String get recoveryEmailPromptTitle => 'What\'s your email address?';

  @override
  String get recoveryEmailPromptBody =>
      'We\'ll send a link to this address so you can set a new password.';

  @override
  String get recoveryEmailFieldLabel => 'Email address';

  @override
  String get recoveryEmailAction => 'Send the link';

  @override
  String get recoveryEmailSending => 'Sending your link';

  @override
  String get recoverySignOutWarning =>
      'Setting a new password signs you out on your other devices. You\'ll just sign in again there.';

  @override
  String get recoverySentTitle => 'Check your email';

  @override
  String recoverySentBody(String email) {
    return 'If $email has a QLegal account, a link is on its way. It works for the next hour.';
  }

  @override
  String get recoverySentNotArrived => 'Nothing arrived?';

  @override
  String get recoverySentResend => 'Send it again';

  @override
  String get recoverySentOtherWays => 'Try another way in';

  @override
  String get recoveryErrorThrottled =>
      'We\'ve just sent one. Give it a minute, then check your email — including your spam folder.';

  @override
  String get recoveryErrorFailed =>
      'We couldn\'t send the link just now. Try again, or use one of the other ways in.';

  @override
  String get recoveryEmailInvalid =>
      'That doesn\'t look like an email address. It should look like juan@example.com.';

  @override
  String get navSelectedSuffix => 'selected';

  @override
  String homeGreetingMorning(String name) {
    return 'Good morning, $name! 👋';
  }

  @override
  String homeGreetingAfternoon(String name) {
    return 'Good afternoon, $name! 👋';
  }

  @override
  String homeGreetingEvening(String name) {
    return 'Good evening, $name! 👋';
  }

  @override
  String get homeGreetingNoName => 'Welcome back! 👋';

  @override
  String get homeGreetingSubtitle => 'Qee is here to help you.';

  @override
  String get homePrimaryTitle => 'Need a document notarized?';

  @override
  String get homePrimaryAction => 'Start notarization';

  @override
  String get homeDocumentsTitle => 'Your notarizations';

  @override
  String get homeDocumentsSeeAll => 'See all';

  @override
  String get homeHelpTitle => 'Need help?';

  @override
  String get homeHelpSubtitle => 'Talk to QLegal Support';

  @override
  String get homeEmptyDocumentsTitle => 'Nothing here yet';

  @override
  String get homeEmptyDocumentsBody =>
      'When you notarize or sign something, it will appear here so you can find it again.';

  @override
  String get verifyNeededTitle => 'We need to check who you are first';

  @override
  String get verifyNeededBody =>
      'Notarization is a legal process, so we have to confirm your identity before you can start. It takes a few minutes and you\'ll come straight back here afterwards.';

  @override
  String get verifyNeededAction => 'Verify my identity';

  @override
  String get verifyNeededLater => 'Not right now';

  @override
  String get statusInProgress => 'In Progress';

  @override
  String get statusCompleted => 'Completed';

  @override
  String get statusWaitingForNotary => 'Waiting for notary';

  @override
  String get docAddTitle => 'Add your document';

  @override
  String get docAddIntro => 'Choose whichever is easiest.';

  @override
  String get docSourcePhotosTitle => 'Take photos of paper pages';

  @override
  String get docSourcePhotosSubtitle => 'We\'ll guide you page by page';

  @override
  String get docSourceFileTitle => 'Choose a file on this phone';

  @override
  String get docSourceFileSubtitle => 'PDF, Word, or images';

  @override
  String get docSourceCloudTitle => 'From Google Drive or iCloud';

  @override
  String get docSourceCloudSubtitle => 'Pick from your cloud files';

  @override
  String get docLimitsTypesOnly =>
      'You can add a PDF, a Word document, or photos. We\'ll check every file for safety before your notary sees it.';

  @override
  String docLimitsWithSize(String limit) {
    return 'You can add a PDF, a Word document, or photos, up to $limit. We\'ll check every file for safety before your notary sees it.';
  }

  @override
  String get helpTopicAddDocumentTitle => 'Adding your document';

  @override
  String get helpTopicAddDocumentBody =>
      'You can photograph paper pages one at a time, choose a file already on this phone, or pick one from Google Drive or iCloud. We accept PDFs, Word documents and photos. If a page comes out blurry you can retake just that page — you won\'t have to start again.';

  @override
  String get docCameraDeniedTitle => 'The camera is switched off for this app';

  @override
  String get docCameraDeniedBody =>
      'Turn the camera on in Settings to photograph your pages. You can also choose a file already on this phone, or from Google Drive or iCloud.';

  @override
  String get docCameraOpenSettings => 'Open Settings';

  @override
  String get docSourceUnavailable =>
      'We couldn\'t open that just now. Try one of the other ways to add your document.';

  @override
  String get docRejectUnsupported =>
      'We can\'t use that kind of file. Try a PDF, a Word document, or a photo instead.';

  @override
  String docRejectTooLarge(String limit) {
    return 'That file is bigger than $limit. Try photographing the pages instead — we\'ll keep them small for you.';
  }

  @override
  String get docRejectLegacyWord =>
      'That\'s an older Word file (.doc). Open it in Word and choose Save As, then pick Word Document (.docx) or PDF — either will work.';

  @override
  String get docRejectEmpty =>
      'That file seems to be empty. Open it to check it saved properly, then try again.';

  @override
  String get docCaptureTitle => 'Photograph your pages';

  @override
  String docCapturePageCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString pages',
      one: '1 page',
      zero: 'No pages yet',
    );
    return '$_temp0';
  }

  @override
  String get docCaptureAddPage => 'Take a photo';

  @override
  String get docCaptureRetake => 'Retake';

  @override
  String get docCaptureRemove => 'Remove';

  @override
  String get docCaptureMoveUp => 'Move earlier';

  @override
  String get docCaptureMoveDown => 'Move later';

  @override
  String docCapturePageLabel(num position, num total) {
    return 'Page $position of $total';
  }

  @override
  String get docCaptureEmpty =>
      'No pages yet. Take a photo of the first page and we\'ll go from there.';

  @override
  String get docCaptureDone => 'Use these pages';

  @override
  String get docCaptureUnavailable =>
      'The camera isn\'t switched on in the app yet';

  @override
  String get docUploadQueuedLabel => 'Waiting to send';

  @override
  String docUploadSendingLabel(num percent) {
    return 'Sending — $percent%';
  }

  @override
  String get docUploadWaitingLabel =>
      'Paused — we\'ll carry on when you\'re back online';

  @override
  String get docUploadFailedLabel => 'That didn\'t send';

  @override
  String get docUploadRetry => 'Try again';

  @override
  String get docUploadCompletedLabel => 'Sent';

  @override
  String get docUploadRestartsWarning =>
      'If the connection drops we\'ll start this file again from the beginning — we can\'t pick up part-way yet.';

  @override
  String docUploadPagesKept(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Your $count pages are saved and won\'t need retaking.',
      one: 'Your page is saved and won\'t need retaking.',
    );
    return '$_temp0';
  }

  @override
  String get docTypePdf => 'PDF';

  @override
  String get docTypeWord => 'Word document';

  @override
  String get docTypePhoto => 'Photo';

  @override
  String get docListTitle => 'My Documents';

  @override
  String get docListSearchHint => 'Search documents';

  @override
  String get docListFilterAll => 'All';

  @override
  String docListFilterCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count documents',
      one: '1 document',
    );
    return '$_temp0';
  }

  @override
  String docListFilterSelected(String status, String count) {
    return 'Showing $status. $count.';
  }

  @override
  String get docListSectionInProgress => 'In Progress';

  @override
  String get docListSectionCompleted => 'Finished';

  @override
  String docListReference(String reference) {
    return 'Ref No. $reference';
  }

  @override
  String get docStatusBeingChecked => 'Being checked';

  @override
  String get docStatusBeingCheckedDetail =>
      'We check every file for safety. This usually takes a moment.';

  @override
  String get docStatusNeedsAnotherCopy => 'Needs another copy';

  @override
  String get docStatusNeedsAnotherCopyDetail =>
      'We couldn\'t open this file safely. Adding it again usually fixes it — or we can help.';

  @override
  String get reqQuotePerDocumentTitle => 'What you\'re paying for';

  @override
  String get reqQuoteSlotsTitle => 'Choose a time';

  @override
  String get reqQuoteSlotsIntro =>
      'Your notary is free at these times. Pick the one that suits you.';

  @override
  String get reqQuoteSlotRequired => 'Choose one of the times above first.';

  @override
  String get reqQuoteNotesTitle => 'From your notary';

  @override
  String reqQuotePayAction(Object amount) {
    return 'Pay $amount and accept';
  }

  @override
  String get reqQuotePayOpening => 'Opening a secure payment page…';

  @override
  String get reqQuotePayReturned =>
      'Finished paying? Tap below and we\'ll check.';

  @override
  String get reqQuotePayCheck => 'I\'ve paid — check now';

  @override
  String get reqQuotePayNotYet =>
      'We can\'t see your payment yet. If you\'ve just paid, give it a moment and check again.';

  @override
  String get reqQuotePayCouldNotOpen =>
      'We couldn\'t open the payment page. Please try again, or ask us for help.';

  @override
  String get reqQuotePaymentNotInApp =>
      'This price has to be paid before your notary can start. Payments are paused for a short time, so please try again later, or ask us for help.';

  @override
  String get reqQuoteAcceptedAlready => 'You\'ve already accepted this price.';

  @override
  String get reqQuoteAcceptedVideo =>
      'Accepted. Your online meeting will be ready at the time you chose — we\'ll tell you when to join.';

  @override
  String get reqQuoteAcceptedInPerson =>
      'Accepted. Please visit your notary at the agreed time to sign in person.';

  @override
  String get reqQuoteDeclineTitle => 'Decline this quote?';

  @override
  String get reqQuoteDeclineConsequence =>
      'Your notary will be told and this request will close. Nothing is charged, and you can send the document again to another notary.';

  @override
  String get reqQuoteDeclineReasonPrompt =>
      'Anything you\'d like your notary to know? (optional)';

  @override
  String get reqQuoteDeclineDefaultReason => 'The client declined the quote.';

  @override
  String get reqQuoteDeclineDone => 'Your notary has been told.';

  @override
  String get docStatusOffersReady => 'Notaries have quoted';

  @override
  String docStatusOffersReadyCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count notaries have quoted',
      one: '1 notary has quoted',
    );
    return '$_temp0';
  }

  @override
  String get docStatusOffersReadyDetail =>
      'Compare their prices and times, then choose one. Nothing is charged until you agree a price.';

  @override
  String get docStatusQuoteReady => 'Your quote is ready';

  @override
  String get docStatusQuoteReadyDetail =>
      'Your notary has sent a price. Open it to accept or decline — nothing is charged until you agree.';

  @override
  String get docStatusSessionLive => 'Join now';

  @override
  String get docStatusSessionLiveDetail =>
      'Your notary is waiting for you. Tap to join.';

  @override
  String get docStatusWaitingForNotary => 'Waiting for notary';

  @override
  String get docStatusWaitingForNotaryDetail =>
      'We\'ll notify you once a notary is ready.';

  @override
  String get docStatusReadyToSign => 'Ready to sign';

  @override
  String get docStatusInvitedToSign => 'You are invited to sign';

  @override
  String get docStatusNotarized => 'Notarized';

  @override
  String get docStatusExpired => 'No longer available';

  @override
  String get docStatusCancelled => 'Cancelled';

  @override
  String get docListNotActionable =>
      'You\'ll be able to open this once the check finishes.';

  @override
  String get docListGetHelp => 'Get help with this';

  @override
  String docListOfflineNotice(String when) {
    return 'You\'re offline. This list was last updated $when and may not be current.';
  }

  @override
  String get docListOfflineNoticeUnknown =>
      'You\'re offline. This list may not be current.';

  @override
  String get docListEmptyTitle => 'No documents yet';

  @override
  String get docListEmptyBody =>
      'Add a document and it will appear here, with its progress in plain words.';

  @override
  String docListNoMatches(String query) {
    return 'Nothing matched \"$query\". Try part of the name or the reference number.';
  }

  @override
  String get docListRelativeJustNow => 'just now';

  @override
  String docListRelativeMinutes(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count minutes ago',
      one: '1 minute ago',
    );
    return '$_temp0';
  }

  @override
  String docListRelativeHours(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count hours ago',
      one: '1 hour ago',
    );
    return '$_temp0';
  }

  @override
  String docListRelativeDays(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count days ago',
      one: 'yesterday',
    );
    return '$_temp0';
  }

  @override
  String docPreviewPageOf(num position, num total) {
    return 'Page $position of $total';
  }

  @override
  String get docPreviewPreviousPage => 'Previous page';

  @override
  String get docPreviewNextPage => 'Next page';

  @override
  String get docPreviewZoomIn => 'Zoom in';

  @override
  String get docPreviewZoomOut => 'Zoom out';

  @override
  String get docPreviewZoomReset => 'Fit to screen';

  @override
  String docPreviewZoomLevel(num percent) {
    return 'Zoom $percent%';
  }

  @override
  String get docPreviewNoInline => 'Open it on your phone';

  @override
  String get docPreviewNoInlineBody =>
      'We can’t show the pages here, but you can open the document with your usual reader — or save and share it from there.';

  @override
  String get docPreviewOpen => 'Open document';

  @override
  String get docPreviewOpening => 'Getting your document…';

  @override
  String get docPreviewUnavailable => 'We can\'t show this document yet';

  @override
  String get docPreviewUnavailableBody =>
      'Downloading documents isn\'t finished in the app yet. Get help and we\'ll send you a copy.';

  @override
  String get docDeleteAction => 'Withdraw this request';

  @override
  String get docDeleteTitle => 'Withdraw this request?';

  @override
  String docDeleteConsequence(String title) {
    return '\"$title\" will be withdrawn, so no notary will act on it. It stays in your list, marked Cancelled.';
  }

  @override
  String get docDeleteConfirm => 'Withdraw request';

  @override
  String get docDeleteKeep => 'Keep it';

  @override
  String docDeleteDone(String title) {
    return '\"$title\" was withdrawn.';
  }

  @override
  String get docWithdrawFailed =>
      'We couldn\'t withdraw that just now. Please try again.';

  @override
  String get reqInstrumentTitle => 'What kind of document is this?';

  @override
  String get reqInstrumentIntro =>
      'Choose the closest one, so your notary knows what they\'re being asked to do.';

  @override
  String get reqDocumentNeeded => 'Add a document to continue.';

  @override
  String get reqInstrumentNeeded =>
      'Choose what kind of document this is to continue.';

  @override
  String get reqReviewIncomplete =>
      'Finish the earlier steps to send this request.';

  @override
  String get reqInstrumentOther => 'Something else';

  @override
  String get reqInstrumentPrompt => 'What is your document called?';

  @override
  String get reqStepDocument => 'Document';

  @override
  String get reqStepMode => 'How to meet';

  @override
  String get reqStepNotary => 'Your notary';

  @override
  String get reqStepSigners => 'Other signers';

  @override
  String get reqStepSchedule => 'When';

  @override
  String get reqStepReview => 'Check and confirm';

  @override
  String get reqActTitle => 'What does this document need?';

  @override
  String get reqActIntro =>
      'Choose the one that matches what you were asked for. If you\'re not sure, we can explain the difference.';

  @override
  String get reqActCompare => 'What\'s the difference?';

  @override
  String get reqActAcknowledgmentLabel => 'Acknowledgment';

  @override
  String get reqActAcknowledgmentExplain =>
      'You confirm the signature is yours and you signed freely.';

  @override
  String get reqActAcknowledgmentDifference =>
      'Use this when someone asks for a document to be \"notarized\" without saying more. You do not swear to the contents.';

  @override
  String get reqActJuratLabel => 'Jurat';

  @override
  String get reqActJuratExplain =>
      'You swear the contents are true, and sign in front of the notary.';

  @override
  String get reqActJuratDifference =>
      'Use this for affidavits and sworn statements. You must sign during the session, not before.';

  @override
  String get reqActOathLabel => 'Oath or affirmation';

  @override
  String get reqActOathExplain =>
      'You promise out loud that what you are saying is true.';

  @override
  String get reqActOathDifference =>
      'Use this when you are being sworn in, rather than having a document notarized.';

  @override
  String get reqActCopyLabel => 'Certified copy';

  @override
  String get reqActCopyExplain =>
      'The notary confirms your copy matches the original.';

  @override
  String get reqActCopyDifference =>
      'Use this when you need a copy accepted in place of the original. You will need the original with you.';

  @override
  String get reqActWitnessLabel => 'Signature witnessing';

  @override
  String get reqActWitnessExplain =>
      'The notary watches you sign and records that they did.';

  @override
  String get reqActWitnessDifference =>
      'Use this when the person receiving the document asked for a witness rather than a notarization.';

  @override
  String docRejectAggregateTooLarge(String total, String limit) {
    return 'These files come to $total together, and a request can carry $limit.';
  }

  @override
  String get docUploadLimitUpgradeTitle => 'Need more room?';

  @override
  String docUploadLimitUpgradeOption(String limit, String price) {
    return 'Raise the limit to $limit — $price';
  }

  @override
  String docUploadLimitInsufficientBalance(String balance) {
    return 'Your wallet has $balance. Top it up to buy this, or send fewer files for now.';
  }

  @override
  String docUploadLimitPaid(String limit) {
    return 'Your upload limit is now $limit. It applies to the request you send next.';
  }

  @override
  String get reqRecordingTitle => 'Should this session be recorded?';

  @override
  String get reqRecordingIntro =>
      'Your notary keeps any recording. You can ask for one, or go ahead without it — either way your notarisation is just as valid.';

  @override
  String get reqRecordingYes => 'Yes, please record it';

  @override
  String get reqRecordingNo => 'No, don\'t record it';

  @override
  String get reqRecordingNeeded =>
      'Choose whether this session should be recorded to continue.';

  @override
  String get reqReviewRecording => 'Recording';

  @override
  String get reqReviewRecordingYes => 'You asked for a recording';

  @override
  String get reqReviewRecordingNo => 'No recording requested';

  @override
  String get reqReviewRecordingNotApplicable =>
      'Not recorded — this is an in-person session';

  @override
  String get reqQuoteAcceptCash => 'Pay your notary in person';

  @override
  String reqQuoteAcceptCashDetail(String amount) {
    return 'You\'ll settle $amount with your notary at the session. Accepting now books the appointment.';
  }

  @override
  String get reqQuoteCashAccepted =>
      'Booked. Pay your notary in person at the session.';

  @override
  String get reqQuoteSigningTitle => 'Who signs';

  @override
  String get reqQuoteSigningModeLive => 'Everyone signs during the session.';

  @override
  String get reqQuoteSigningModePreSigned =>
      'The document was signed before the session. Your notary confirms it.';

  @override
  String reqQuoteSignerCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count people in the session',
      one: '1 person in the session',
    );
    return '$_temp0';
  }

  @override
  String get reqQuoteSignerRoleEnp => 'Your notary';

  @override
  String get reqQuoteSignerRolePrincipal => 'You';

  @override
  String get reqQuoteSignerRoleWitness => 'Witness';

  @override
  String reqQuoteSignerSlot(String role, String when) {
    return '$role — $when';
  }

  @override
  String get reqQuoteSchedulesSplit =>
      'Each signer has their own time. You\'ll join at yours.';

  @override
  String get apptCancelTitle => 'Cancel this appointment?';

  @override
  String get apptCancelFree => 'Cancelling this one costs you nothing.';

  @override
  String apptCancelFeeDeferred(String amount) {
    return 'A $amount cancellation fee will be added to your next paid quote. It is not charged today.';
  }

  @override
  String apptCancelCredit(String amount) {
    return '$amount you have already paid becomes wallet credit, not a refund to your card.';
  }

  @override
  String get apptCancelReasonPrompt => 'Why are you cancelling?';

  @override
  String get apptCancelReasonSchedule => 'Schedule conflict';

  @override
  String get apptCancelReasonChangedMind => 'I changed my mind';

  @override
  String get apptCancelReasonOtherNotary => 'I found another notary';

  @override
  String get apptCancelReasonDocuments => 'My documents aren\'t ready';

  @override
  String get apptCancelReasonEmergency => 'Personal emergency';

  @override
  String get apptCancelReasonOther => 'Something else';

  @override
  String get apptCancelConfirm => 'Cancel the appointment';

  @override
  String get apptCancelKeep => 'Keep it';

  @override
  String get apptCancelDone => 'Your appointment is cancelled.';

  @override
  String get apptCancelAction => 'Cancel appointment';

  @override
  String get apptCancelPreviewFailed =>
      'We couldn\'t check what cancelling would cost. Please try again.';

  @override
  String get apptEntryUnknown =>
      'We can\'t tell how this session runs yet. Pull to refresh and try again.';

  @override
  String get apptEntryChildMissing =>
      'We\'re still working out which session is yours. Pull to refresh and try again.';

  @override
  String get apptEntryNoDocument =>
      'There\'s no document booked for this session yet. Your notary will add it.';

  @override
  String get apptEntryAcknowledgementFirst =>
      'Your notary will ask you to confirm a statement before you can sign.';

  @override
  String get apptEntryOpening => 'Opening your signing page…';

  @override
  String get apptEntryCouldNotOpen =>
      'We couldn\'t open your signing page. Please try again.';

  @override
  String get apptNoShowCancelled =>
      'This appointment was cancelled because you didn\'t join in time. You can book a new one.';

  @override
  String get delStateProcessing =>
      'Your notary is finalising the document. This usually takes a few minutes.';

  @override
  String get delStateOriginalOnly =>
      'This is the document you uploaded. It has not been notarised.';

  @override
  String get delStateSealedReady => 'Your notarised document is ready.';

  @override
  String get delStateRefused =>
      'Your notary couldn\'t publish this document. Please contact support with your reference.';

  @override
  String get delStateVoided =>
      'This notarial entry was voided, so the document is no longer valid.';

  @override
  String get delStateUnauthorized =>
      'This document belongs to a different account.';

  @override
  String get delStateUnknown =>
      'We can\'t tell whether this document is ready yet. Pull to refresh and try again.';

  @override
  String get ctcStageAvailable =>
      'You can ask your notary for a certified true copy.';

  @override
  String get ctcStageAwaitingQuote =>
      'Your notary is working out the fee for your certified copy.';

  @override
  String ctcStagePaymentDue(String amount) {
    return 'Your certified copy costs $amount. Pay from your wallet to continue.';
  }

  @override
  String ctcStageInsufficientBalance(String amount, String balance) {
    return 'Your certified copy costs $amount and your wallet has $balance. Top up to continue.';
  }

  @override
  String ctcStageCheckingBalance(String amount) {
    return 'Your certified copy costs $amount. Checking your wallet…';
  }

  @override
  String get ctcStagePaidAwaitingGrant =>
      'Paid. Your notary is preparing the certified copy.';

  @override
  String get ctcStageGranted => 'Your certified copy is ready.';

  @override
  String get ctcStageRefused => 'Your notary couldn\'t issue a certified copy.';

  @override
  String get ctcStageUnknown =>
      'We can\'t tell where your certified copy request has got to. Pull to refresh.';

  @override
  String get voidStageAvailable =>
      'You can ask your notary to void this entry.';

  @override
  String get voidStagePending =>
      'Your notary is reviewing your request to void this entry.';

  @override
  String get voidStageVoided => 'This entry has been voided.';

  @override
  String get voidStageUnknown =>
      'We can\'t tell where your void request has got to. Pull to refresh.';

  @override
  String get ctcAccessLockedTitle => 'Certified true copy needed';

  @override
  String get ctcAccessLocked =>
      'You can open and download this document once your notary grants your certified true copy.';

  @override
  String get ctcSectionHeading => 'Certified true copy';

  @override
  String get ctcRequestAction => 'Request certified true copy';

  @override
  String get ctcRequestAgainAction => 'Submit a new request';

  @override
  String get ctcPayAction => 'Pay from wallet';

  @override
  String get ctcPaying => 'Paying…';

  @override
  String get ctcPaidConfirmation =>
      'Payment received. Your notary has been told.';

  @override
  String get ctcRefreshing => 'Checking…';

  @override
  String ctcRefusalReason(String reason) {
    return 'Your notary\'s reason: $reason';
  }

  @override
  String ctcRequestSent(String enp) {
    return 'Request sent to $enp.';
  }

  @override
  String get ctcFormTitle => 'Request certified true copy';

  @override
  String ctcFormIntro(String enp) {
    return '$enp reviews this request. Answer every question below, then sign as the requesting party.';
  }

  @override
  String ctcFormDocument(String title) {
    return 'Document: $title';
  }

  @override
  String ctcFormEntry(String entry) {
    return 'Registry entry: $entry';
  }

  @override
  String get ctcFieldAddress => 'Your address';

  @override
  String get ctcFieldAddressHelper =>
      'This goes on the record of your request.';

  @override
  String get ctcFieldRequester => 'Requesting party';

  @override
  String get ctcFieldIdentityCheck => 'How your identity was checked';

  @override
  String get ctcFieldActDate => 'Date of the notarial act';

  @override
  String get ctcFieldDocumentType => 'Type of notarial document';

  @override
  String get ctcFieldPrincipals => 'Name of principals';

  @override
  String get ctcFieldWitnesses => 'Name of witnesses (if any)';

  @override
  String get ctcFieldPurpose => 'Purpose of the request';

  @override
  String get ctcFieldEntry => 'Entry requested';

  @override
  String get ctcFieldEntryHint => 'Book 6 / Entry 103';

  @override
  String get ctcFieldEntryLocked =>
      'Taken from the registry entry for this document.';

  @override
  String get ctcFieldPayment => 'How you will pay';

  @override
  String get ctcPaymentCash => 'Cash';

  @override
  String get ctcPaymentCashDetail => 'You settle the fee with your notary.';

  @override
  String get ctcPaymentOnline => 'Online';

  @override
  String get ctcPaymentOnlineDetail =>
      'Pay from your wallet once your notary sends the fee.';

  @override
  String get ctcFieldCourtOrder =>
      'I am law enforcement and a court order is attached';

  @override
  String get ctcFieldCourtOrderNotes => 'Describe the court order';

  @override
  String get ctcIdentityCheckDefault => 'E KYC (LIVENESS AND DETECTION)';

  @override
  String get ctcSignTapAlternative =>
      'If drawing is hard, tap here to get help.';

  @override
  String get ctcSignatureHeading => 'Sign as the requesting party';

  @override
  String get ctcFormAddressMissing => 'Please give your address.';

  @override
  String get ctcFormIncomplete => 'Please answer every question above.';

  @override
  String get ctcFormCourtOrderMissing =>
      'Please describe the court order you attached.';

  @override
  String get ctcFormSignatureMissing =>
      'Draw your signature, then choose \"Use this signature\".';

  @override
  String get ctcFormSubmit => 'Send request';

  @override
  String get ctcFormSubmitting => 'Sending…';

  @override
  String get voidSectionHeading => 'Void this entry';

  @override
  String get voidRequestAction => 'Void request';

  @override
  String get voidRequestTitle => 'Ask your notary to void this entry?';

  @override
  String get voidRequestBody =>
      'Your notary reads your reason and decides. The document itself is not deleted.';

  @override
  String get voidReasonLabel => 'Why should this entry be voided?';

  @override
  String get voidReasonHelper => 'Your notary reads this.';

  @override
  String get voidReasonMissing => 'Please say why this entry should be voided.';

  @override
  String get voidSubmitAction => 'Send void request';

  @override
  String get voidSubmitting => 'Sending…';

  @override
  String get voidRequestSent => 'Void request sent to your notary.';

  @override
  String voidYourReason(String reason) {
    return 'Your reason: $reason';
  }

  @override
  String voidEnpReason(String reason) {
    return 'Your notary\'s reason: $reason';
  }

  @override
  String get verifyOpenAction => 'Verify';

  @override
  String get verifyScanAction => 'Scan the QR code';

  @override
  String get verifyScanTitle => 'Scan the document\'s QR code';

  @override
  String get verifyScanInstruction =>
      'Point your camera at the QR code on the notarized document.';

  @override
  String get verifyScanTypeInstead => 'Type the reference instead';

  @override
  String get verifyScanUnreadable =>
      'That QR code isn\'t a QLegal document. Try the reference printed beside it.';

  @override
  String get verifyScanNoCamera =>
      'We can\'t open the camera. Type the reference instead.';

  @override
  String get verifyReferenceLabel => 'Verification reference';

  @override
  String get verifyReferenceHelper =>
      'The reference printed on your notarized document.';

  @override
  String get verifyReferenceMissing =>
      'Enter the reference from your document.';

  @override
  String get reqModeTitle => 'How would you like to meet your notary?';

  @override
  String get reqModeRemoteLabel => 'Online';

  @override
  String get reqModeRemoteExplain => 'A video call from wherever you are.';

  @override
  String get reqModeInPersonLabel => 'In person';

  @override
  String get reqModeInPersonExplain => 'You visit the notary in their office.';

  @override
  String get reqModeHybridLabel => 'Either';

  @override
  String get reqModeHybridExplain =>
      'Some people join online and some in person.';

  @override
  String get reqNotaryTitle => 'Choose your notary';

  @override
  String get reqNotaryAssignedTitle => 'We\'ll assign your notary';

  @override
  String get reqNotaryAssignedBody =>
      'A commissioned Electronic Notary Public will be assigned to your session. We\'ll tell you who it is before you meet.';

  @override
  String reqNotaryFee(String fee) {
    return 'From $fee';
  }

  @override
  String reqNotaryRating(String rating, num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count reviews',
      one: '1 review',
    );
    return '$rating out of 5, $_temp0';
  }

  @override
  String get reqNotaryNone => 'No notaries match what you\'ve chosen';

  @override
  String get reqNotaryNoneBody =>
      'Try a different way of meeting, and we\'ll look again.';

  @override
  String get reqSignersTitle => 'Does anyone else need to sign?';

  @override
  String get reqSignersIntro =>
      'Add them one at a time. We\'ll email each person an invitation.';

  @override
  String reqSignersWhatHappens(String name) {
    return '$name will get an email with a link. They\'ll verify who they are, then sign the document — the same way you did.';
  }

  @override
  String get reqSignersNameLabel => 'Their full name';

  @override
  String get reqSignersEmailLabel => 'Their email address';

  @override
  String get reqSignersAdd => 'Add this signer';

  @override
  String reqSignersRemove(String name) {
    return 'Remove $name';
  }

  @override
  String get reqSignersNone => 'No one else — just me';

  @override
  String reqSignersDuplicate(String email) {
    return '$email is already on the list.';
  }

  @override
  String get reqSignersSelf =>
      'That\'s your own address. You\'re already signing.';

  @override
  String get reqScheduleTitle => 'When would you like to meet?';

  @override
  String get reqScheduleDateLabel => 'Pick a day';

  @override
  String get reqScheduleTimeLabel => 'Pick a time';

  @override
  String get reqScheduleTimezone => 'All times are Philippine time.';

  @override
  String get reqScheduleNoSlots => 'No times left on that day';

  @override
  String get reqScheduleNoSlotsBody =>
      'Choose another day and we\'ll show you what\'s free.';

  @override
  String get reqScheduleOnDemand => 'As soon as a notary is free';

  @override
  String reqScheduleOnDemandWait(String window) {
    return 'Most sessions start within $window.';
  }

  @override
  String get reqReviewTitle => 'Check this over before you pay';

  @override
  String get reqReviewDocument => 'Document';

  @override
  String get reqReviewMode => 'How you\'ll meet';

  @override
  String get reqReviewNotary => 'Your notary';

  @override
  String get reqReviewWhen => 'When';

  @override
  String get reqReviewParties => 'Who is signing';

  @override
  String get reqReviewYou => 'You';

  @override
  String get reqReviewTotal => 'Total to pay';

  @override
  String get reqReviewTotalInclusive =>
      'Everything is included. There is nothing to add at the end.';

  @override
  String get reqReviewFeeNotarial => 'Notarial fee';

  @override
  String get reqReviewFeePlatform => 'Platform fee';

  @override
  String get reqReviewFeeConvenience => 'Service fee';

  @override
  String get reqReviewFeeProcessing => 'Payment processing';

  @override
  String get reqReviewFeeVat => 'VAT';

  @override
  String get reqReviewFeeUnavailable =>
      'We\'ll show the full price before you pay.';

  @override
  String get reqReviewConfirm => 'Continue to payment';

  @override
  String get reqTypesTitle => 'What do you need notarised?';

  @override
  String get reqTypesBody => 'Pick each one. Your notary sets these prices.';

  @override
  String reqTypesPrice(String amount) {
    return '$amount';
  }

  @override
  String get reqTypesNone =>
      'This notary has not listed anything yet. Please pick another, or ask us and we will help.';

  @override
  String get reqTypesRequired => 'Pick at least one thing to notarise';

  @override
  String get reqReviewSend => 'Send request';

  @override
  String get reqSentTitle => 'Your request is with the notary';

  @override
  String reqSentReference(String reference) {
    return 'Your reference: $reference';
  }

  @override
  String get reqSentBody =>
      'We will tell you as soon as they send a price. Nothing is charged yet.';

  @override
  String get reqSentAlready =>
      'You had already sent this one, so we did not send it twice.';

  @override
  String get reqOffersTitle => 'Choose your notary';

  @override
  String reqOffersSubtitle(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count notaries have quoted your request.',
      one: '1 notary has quoted your request.',
    );
    return '$_temp0';
  }

  @override
  String get reqOffersChoose => 'Choose this notary';

  @override
  String reqOffersClosesAt(String date) {
    return 'Offers close $date.';
  }

  @override
  String reqOffersDuration(num minutes) {
    return '$minutes min';
  }

  @override
  String get reqOffersTimeToBeConfirmed =>
      'This notary will confirm the time with you.';

  @override
  String get reqOffersEmptyTitle => 'No offers right now';

  @override
  String get reqOffersEmptyBody =>
      'Nobody has a standing offer on this request. We will tell you as soon as one arrives.';

  @override
  String get reqOffersChooseFailed =>
      'We could not choose that notary. Their offer may have just been withdrawn — pull to refresh and try again.';

  @override
  String get reqOffersChoosing => 'Assigning your notary…';

  @override
  String get reqQuoteTitle => 'Your price';

  @override
  String get reqQuoteWaiting =>
      'Your notary has not sent a price yet. We will let you know when they do.';

  @override
  String get reqQuoteAccept => 'Accept this price';

  @override
  String get reqQuoteAccepted =>
      'Price accepted. We will take you to payment next.';

  @override
  String get reqQuoteCancel => 'Decline this price';

  @override
  String get reqQuoteNotItemisable =>
      'These lines don\'t add up to the total, so this price can\'t be accepted. Ask the notary to send it again.';

  @override
  String get reqQuoteCheckingTotal =>
      'We\'re checking the exact total before you pay.';

  @override
  String get reqCancelTitle => 'Cancel this request?';

  @override
  String get reqCancelFree =>
      'This one is free to cancel. Anything you have paid comes back as credit you can use on your next booking.';

  @override
  String reqCancelFee(String amount) {
    return 'Cancelling costs $amount. You are not charged now — it is added to your next price.';
  }

  @override
  String reqCancelCredit(String amount) {
    return '$amount of what you have paid comes back as credit for your next booking.';
  }

  @override
  String get reqCancelConfirm => 'Yes, cancel it';

  @override
  String get reqCancelDone => 'Your request is cancelled.';

  @override
  String get reqCancelReason => 'Cancelled by the client from the app';

  @override
  String get vidCheckLocation => 'Where you are';

  @override
  String get vidFixOutsideJurisdiction =>
      'A notary here can only act while you are in the Philippines. Ask us and we will tell you what your options are.';

  @override
  String get vidFixBehindVpn =>
      'Turn off your VPN and check again — it hides where you really are, and a notary has to know.';

  @override
  String get signingPresenceRequiredTitle => 'One step first';

  @override
  String get signingPresenceRequired =>
      'Stand near your notary and complete the presence check. The document opens once that is done.';

  @override
  String get signingScheduleNotOpenTitle => 'Not open yet';

  @override
  String get signingScheduleNotOpen =>
      'Your signing window hasn\'t opened yet. Try again closer to your appointment time.';

  @override
  String get signingSessionNotActiveTitle => 'Not yet';

  @override
  String get signingSessionNotActive =>
      'You can sign once your notary starts the session. The link stays valid until then.';

  @override
  String get supChatOpenSigning => 'Go to signing';

  @override
  String get supChatOpenLink => 'Open link';

  @override
  String get supChatLinkFailed =>
      'We couldn\'t open that link. Copy it into your browser.';

  @override
  String get supChatTitle => 'Message us';

  @override
  String get supChatEmpty =>
      'Say what is going wrong and someone will reply here.';

  @override
  String get supChatField => 'Your message';

  @override
  String get supChatSend => 'Send';

  @override
  String get supChatSending => 'Sending…';

  @override
  String get supChatFailed =>
      'That did not send. Check your connection and try again — your words are still here.';

  @override
  String get supChatUnavailable =>
      'Nobody is on chat right now. Leave us a message and we\'ll get back to you.';

  @override
  String get supChatNoteFrom => 'Note';

  @override
  String get notSupportReplyTitle => 'Support replied';

  @override
  String get opsPlannedTitle => 'Planned maintenance';

  @override
  String opsPlannedWindow(String start, String end) {
    return 'The app will be unavailable from $start to $end.';
  }

  @override
  String get payHandoffTitle => 'You\'re going to our payment page';

  @override
  String get payHandoffBody =>
      'We\'ll open a secure page to take your payment. When you\'re done, come back here and we\'ll tell you straight away whether it went through.';

  @override
  String get payHandoffAction => 'Go to the payment page';

  @override
  String payAmount(String amount) {
    return 'You\'re paying $amount';
  }

  @override
  String get paySuccessTitle => 'Paid — thank you';

  @override
  String get paySuccessBody =>
      'Your payment went through. We\'ve told your notary and your session is confirmed.';

  @override
  String payReference(String reference) {
    return 'Reference number $reference';
  }

  @override
  String get payReferencePending =>
      'Your reference number is on its way — it will appear on your receipt.';

  @override
  String get payReceiptAction => 'View receipt';

  @override
  String get payRefunded => 'This payment was refunded.';

  @override
  String get payFailedTitle => 'That payment didn\'t go through';

  @override
  String get payFailedBody =>
      'Nothing has been charged. You can try again, or use a different payment method.';

  @override
  String get payRetryAction => 'Try paying again';

  @override
  String get payCancelledTitle => 'You didn\'t complete the payment';

  @override
  String get payCancelledBody =>
      'Nothing has been charged. Your request is saved — you can pay whenever you\'re ready.';

  @override
  String get payPendingTitle => 'We\'re confirming your payment';

  @override
  String get payPendingBody =>
      'Your bank is still processing this. It usually takes a few moments — you can stay here and we\'ll update this screen.';

  @override
  String get payTimeoutTitle => 'We don\'t have an answer yet';

  @override
  String get payTimeoutBody =>
      'Your bank hasn\'t told us either way. Don\'t pay again — check your messages from your bank, and we\'ll email you as soon as we know.';

  @override
  String get payTimeoutCheck => 'Check again';

  @override
  String get payBackToRequest => 'Back to my request';

  @override
  String get payPolicyTitle => 'If you need to cancel or move this';

  @override
  String get payPolicyUnavailable =>
      'We\'ll show the cancellation and reschedule terms here before you pay.';

  @override
  String get payPolicyAcknowledge => 'I understand the cancellation terms';

  @override
  String get payUnavailableTitle => 'We can\'t take payments in the app yet';

  @override
  String get payUnavailableBody =>
      'Payment isn\'t switched on here yet. Get help and we\'ll take you through it.';

  @override
  String get payAlreadyPaid =>
      'You\'ve already paid for this. There\'s nothing more to do.';

  @override
  String get paySubmitting => 'Setting up your payment';

  @override
  String get signHoldingTitle => 'Signing is coming soon';

  @override
  String get signHoldingBody =>
      'You chose to sign a document rather than have one notarized. We\'re still setting that part up — it isn\'t ready yet, and we didn\'t want to send you somewhere that doesn\'t work.';

  @override
  String get signHoldingNotarize => 'Have a document notarized instead';

  @override
  String get signHoldingHelp => 'Talk to us about signing';

  @override
  String get invOpeningTitle => 'Opening your invitation';

  @override
  String get invInvalidTitle => 'We couldn\'t open that invitation';

  @override
  String get invInvalidBody =>
      'The link may have been copied incompletely. Try opening it again from the email, or we can look it up for you.';

  @override
  String get invExpiredTitle => 'That invitation has expired';

  @override
  String get invExpiredBody =>
      'Invitations don\'t last forever. Ask the person who sent it to send a new one — it only takes them a moment.';

  @override
  String get invCompletedTitle => 'You\'ve already signed this';

  @override
  String get invCompletedBody =>
      'Nothing more is needed from you. You\'ll find the document in your list.';

  @override
  String get invRevokedTitle => 'That invitation was withdrawn';

  @override
  String get invRevokedBody =>
      'The person who sent it has cancelled it. If you were expecting to sign something, they\'ll know why.';

  @override
  String get invMismatchTitle => 'This invitation is for a different email';

  @override
  String invMismatchBody(String invited, String current) {
    return 'It was sent to $invited, and you\'re signed in as $current. Sign out and sign in with $invited to continue, or ask for a new invitation to this address.';
  }

  @override
  String invMismatchBodyUnknownAccount(String invited) {
    return 'It was sent to $invited, and you\'re signed in with a different account. Sign out and sign in with $invited to continue, or ask for a new invitation to this address.';
  }

  @override
  String invMismatchSwitch(String invited) {
    return 'Sign in as $invited';
  }

  @override
  String get invUnavailableTitle => 'We can\'t open invitations yet';

  @override
  String get invUnavailableBody =>
      'Opening invitations from a link isn\'t finished in the app yet. Get in touch and we\'ll find the document for you.';

  @override
  String get invPendingTitle => 'Someone asked you to sign';

  @override
  String invPendingBody(String sender, String document) {
    return '$sender sent you $document to sign.';
  }

  @override
  String get invOpenAction => 'Open the document';

  @override
  String get invGetHelp => 'Get help with this invitation';

  @override
  String get vidLobbyTitle => 'Your notary session is ready!';

  @override
  String get vidLobbySubtitle => 'Your notary is now available.';

  @override
  String get vidLobbyDuration => 'The session usually takes 10-15 minutes.';

  @override
  String get vidLobbyJoin => 'Join session';

  @override
  String get vidLobbyReschedule => 'Reschedule';

  @override
  String get vidLobbyChecksTitle => 'Let\'s check everything works';

  @override
  String get vidCheckCamera => 'Camera';

  @override
  String get vidCheckMicrophone => 'Microphone';

  @override
  String get vidCheckConnection => 'Connection';

  @override
  String get vidCheckBattery => 'Battery';

  @override
  String get vidCheckPassed => 'Ready';

  @override
  String get vidCheckFailed => 'Needs attention';

  @override
  String get vidCheckUnknown => 'We couldn\'t check this';

  @override
  String get vidCheckChecking => 'Checking';

  @override
  String get vidFixCameraDenied =>
      'Turn on camera access for QLegal in Settings, then come back.';

  @override
  String get vidFixMicrophoneDenied =>
      'Turn on microphone access for QLegal in Settings, then come back.';

  @override
  String get vidFixCameraUnavailable =>
      'Close any other app that might be using your camera, then check again.';

  @override
  String get vidFixMicrophoneUnavailable =>
      'Unplug any headset and check again, or use the audio-only option below.';

  @override
  String get vidFixConnectionWeak =>
      'Move closer to your wifi router, or switch to mobile data.';

  @override
  String get vidFixConnectionOffline =>
      'You\'re not connected right now. Reconnect and we\'ll check again.';

  @override
  String get vidFixBatteryLow =>
      'Plug your phone in before you start — video calls use a lot of battery.';

  @override
  String get vidFixUnknown =>
      'We couldn\'t check this one. You can still join, and we\'ll help if anything goes wrong.';

  @override
  String get vidOpenSettings => 'Open Settings';

  @override
  String get vidCheckAgain => 'Check again';

  @override
  String get vidSelfViewTitle => 'Can you see yourself?';

  @override
  String get vidSelfViewConfirm => 'Yes, I can see myself';

  @override
  String get vidAudioTestTitle => 'Say something — can you hear it back?';

  @override
  String get vidAudioTestConfirm => 'Yes, I could hear it';

  @override
  String get vidReadinessPending =>
      'Confirm you can be seen and heard before joining.';

  @override
  String vidReadinessBlockedBy(Object check) {
    return 'Fix the $check check above before joining.';
  }

  @override
  String get vidPoorConnectionTitle => 'Your connection looks weak';

  @override
  String get vidPoorConnectionBody =>
      'Video may freeze. You can join with audio only — the notary can still verify you and the session still counts.';

  @override
  String get vidNoCameraTitle => 'No camera available';

  @override
  String get vidNoCameraBody =>
      'You can join with audio only. The notary can still verify you and the session still counts.';

  @override
  String get vidAudioOnlyConfirmAudio =>
      'Confirm you can be heard before joining.';

  @override
  String get vidAudioOnlyJoin => 'Join with audio only';

  @override
  String get vidCheckLiveness => 'Identity check';

  @override
  String get vidFixLivenessRequired =>
      'A quick selfie confirms you\'re the account holder. Your notary can\'t start without it.';

  @override
  String get vidFixLivenessRefused =>
      'That check didn\'t pass. Try again somewhere brighter, with your face fully in frame.';

  @override
  String get vidLivenessVerify => 'Verify my identity';

  @override
  String get vidLivenessOpening => 'Opening…';

  @override
  String get vidLivenessCouldNotOpen =>
      'We couldn\'t open the identity check. Get in touch and we\'ll help you through it.';

  @override
  String get vidLivenessPassed => 'Identity confirmed. You can join now.';

  @override
  String get vidLobbyGateBlockedTitle => 'We can\'t let you into this session';

  @override
  String get vidLobbyGateBlockedBody =>
      'Something about this session means we can\'t let you in right now. Get in touch and we\'ll sort it out with you.';

  @override
  String get vidLobbyUnavailableTitle => 'We couldn\'t start your session';

  @override
  String get vidLobbyUnavailableBody =>
      'Something stopped us opening the video. Try again in a moment — if it keeps happening, get in touch and we\'ll sort it out with you.';

  @override
  String get vidLobbyEndedTitle => 'This session has ended';

  @override
  String get vidLobbyEndedBody =>
      'Your notary already finished this session. If your document is still being prepared, you\'ll find it in Documents once it\'s ready.';

  @override
  String get vidLobbyGoToDocuments => 'Go to Documents';

  @override
  String get vidControlCameraUnavailable => 'No camera';

  @override
  String get vidAudioOnlyNotice =>
      'Audio only — this device has no camera we can use. Your notary can still hear you, and the session still counts.';

  @override
  String get vidControlMicUnavailable => 'No microphone';

  @override
  String get vidNoMediaNotice =>
      'This device can\'t send audio or video. You\'re in the session and can see and hear your notary — get in touch if you need to speak to them.';

  @override
  String get vidNotaryNotJoinedTitle => 'Waiting for your notary to join';

  @override
  String get vidNotaryNotJoinedBody =>
      'You\'re connected and in the right place. They\'ll appear here as soon as they join — please stay on this screen.';

  @override
  String get vidShareServiceTitle => 'Sharing your screen';

  @override
  String get vidShareServiceBody =>
      'Your notarial session can see your screen. Tap Stop sharing in the session to end it.';

  @override
  String get vidControlShare => 'Share screen';

  @override
  String get vidControlStopShare => 'Stop sharing';

  @override
  String get vidOwnScreenShareNotice => 'You are sharing your screen';

  @override
  String get vidScreenShareNotice => 'Your notary is sharing their screen';

  @override
  String get vidSwapToCamera => 'Show your notary instead';

  @override
  String get vidSwapToScreen => 'Show the shared screen instead';

  @override
  String get vidChatOpen => 'Messages';

  @override
  String vidChatUnread(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count unread messages',
      one: '1 unread message',
    );
    return '$_temp0';
  }

  @override
  String get vidChatEmpty =>
      'No messages yet. Anything your notary types during the session appears here.';

  @override
  String get vidChatHint => 'Type a message';

  @override
  String get vidChatSend => 'Send';

  @override
  String get vidChatClose => 'Close messages';

  @override
  String get vidChatFailed =>
      'That message didn\'t send. Check your connection and try again — nothing you typed has been lost.';

  @override
  String get vidSignNow => 'Sign now';

  @override
  String get vidSignRefusedUnknown =>
      'We couldn\'t open your signing link just yet. Your notary is still here — ask them, and they can start it from their side.';

  @override
  String get vidSignSheetTitle => 'Sign this document';

  @override
  String get vidSignAcknowledgeTitle => 'Before you sign';

  @override
  String get vidSignAcknowledgeClose => 'Close this statement';

  @override
  String get vidSignAcknowledgeConfirm => 'I acknowledge this';

  @override
  String get vidSignAcknowledgeMissing =>
      'We couldn\'t load the statement you need to acknowledge. Get in touch — your notary can continue this with you.';

  @override
  String get vidSignAcknowledging => 'Recording your acknowledgement…';

  @override
  String get vidSignOpening => 'Opening the signing page…';

  @override
  String get vidSignFailed =>
      'We couldn\'t open the signing page. Your notary is still here — get in touch and they\'ll continue with you.';

  @override
  String get vidSignClose => 'Close signing';

  @override
  String get vidSignNotReady =>
      'Your notary hasn\'t started signing yet. They\'ll ask when the document is ready.';

  @override
  String vidSignWaitingTurn(String name) {
    return 'Waiting for $name to sign first. We\'ll tell you the moment it\'s your turn.';
  }

  @override
  String get vidSignWaitingTurnUnknown =>
      'Another signer is going first. We\'ll tell you the moment it\'s your turn.';

  @override
  String vidSignProgress(num signed, num total) {
    return '$signed of $total signatures done';
  }

  @override
  String get vidSignRecording => 'Recording your signature…';

  @override
  String get vidSignRecorded =>
      'Your signature is recorded. The next signer can go ahead.';

  @override
  String get vidSignNotRecorded =>
      'The signing page closed without recording a signature. Nothing is lost — you can open it and sign again.';

  @override
  String get vidSignDeclinedByParty =>
      'Someone declined this document, so it can\'t be notarised. Your notary is still here and will explain what happens next.';

  @override
  String get vidSignWaitingNotary =>
      'Your signature is recorded. Your notary is signing now, and the notarial book opens straight after.';

  @override
  String get vidDocumentPreparing => 'Getting your notarised document…';

  @override
  String get vidDocumentReady =>
      'Your notarised document is ready to save or share.';

  @override
  String get vidSignAllDone =>
      'Everyone has signed. Your notary is completing the notarisation now.';

  @override
  String get vidSignAwaitingPlot =>
      'The notary is still setting up where the signatures go. Your button appears here the moment it\'s ready.';

  @override
  String get vidSignNotAssigned =>
      'You\'re not one of the signers on this document, so there\'s nothing for you to sign. You can stay in the session.';

  @override
  String get vidSignMarkFailed =>
      'You\'ve signed, but we couldn\'t tell your notary. They\'re still here — let them know, and they can move the session on.';

  @override
  String get enbTitle => 'Notarial book entry';

  @override
  String get enbClose => 'Close notarial book entry';

  @override
  String enbEntryOf(String entryNumber, String documentTitle) {
    return 'Entry $entryNumber — $documentTitle';
  }

  @override
  String get enbRolePrincipal => 'Principal';

  @override
  String get enbRoleWitness => 'Witness';

  @override
  String enbCoversAll(int count) {
    return 'Signing here records all $count of your entries in this session at once.';
  }

  @override
  String get enbAcknowledge =>
      'I have read and acknowledge the foregoing statement.';

  @override
  String get enbUsesDocumentSignature =>
      'The signature you made on the document is used for this entry too. You don\'t need to draw it again.';

  @override
  String get enbSubmit => 'Sign the book entry';

  @override
  String get enbSubmitting => 'Recording your signature…';

  @override
  String get enbNeedsAcknowledgement =>
      'Tick the box above to confirm you\'ve read the statement.';

  @override
  String get enbNeedsSignature =>
      'Draw your signature above, then choose \"Use this signature\".';

  @override
  String get enbNothingPending =>
      'There\'s nothing waiting for your signature in the notarial book.';

  @override
  String get enbNextStep =>
      'Your document signature is recorded. One step left: the notarial book entry.';

  @override
  String get enbOpen => 'Sign the notarial book';

  @override
  String get enbSignatureLost =>
      'We couldn\'t save the signature you drew. Clear it and draw it once more.';

  @override
  String get enbSigned =>
      'Your notarial book entry is signed. That\'s everything you needed to do.';

  @override
  String get vidSessionTitle => 'Notary Session';

  @override
  String get vidSessionSecure => 'Secure';

  @override
  String vidSessionElapsed(String duration) {
    return 'In session for $duration';
  }

  @override
  String get vidControlMute => 'Mute';

  @override
  String get vidControlUnmute => 'Unmute';

  @override
  String get vidControlCamera => 'Camera';

  @override
  String get vidControlCameraOff => 'Camera off';

  @override
  String get vidControlSpeaker => 'Speaker';

  @override
  String get vidControlHelp => 'Help';

  @override
  String get vidControlEnd => 'End';

  @override
  String get vidLeaveTitle => 'Leave this session?';

  @override
  String get vidLeaveConsequence =>
      'The notarization isn\'t finished. If you leave now you\'ll need to rejoin or book again.';

  @override
  String get vidLeaveConfirm => 'Leave the session';

  @override
  String get vidLeaveStay => 'Stay in the session';

  @override
  String get vidReconnectingTitle => 'Reconnecting…';

  @override
  String get vidReconnectingBody =>
      'Your connection dropped. We\'re getting you back in — stay on this screen. Your appointment is safe.';

  @override
  String vidReconnectingAttempt(num attempt, num total) {
    return 'Attempt $attempt of $total';
  }

  @override
  String get vidNotaryDroppedTitle => 'Your notary\'s connection dropped';

  @override
  String get vidNotaryDroppedBody =>
      'This happens sometimes. They\'re rejoining — please wait here. Your appointment is safe.';

  @override
  String get vidReconnectFailedTitle => 'We couldn\'t get you back in';

  @override
  String get vidReconnectFailedBody =>
      'Your appointment hasn\'t been lost. Rejoin when you\'re ready, or we can help you rebook.';

  @override
  String get vidRejoin => 'Rejoin the session';

  @override
  String get vidRecordingTitle => 'This session will be recorded';

  @override
  String get vidRecordingBody =>
      'The Rules on Electronic Notarization require the notary to record the session and keep it. The recording belongs to the notary, not to you or to us.';

  @override
  String get vidRecordingAcknowledge =>
      'I understand this session will be recorded';

  @override
  String get vidBatteryLowTitle => 'Your battery is getting low';

  @override
  String get vidBatteryLowBody =>
      'Plug in if you can. If your phone dies you can rejoin — the appointment won\'t be lost.';

  @override
  String get vidSignTitle => 'Review & Sign';

  @override
  String get vidSignAdd => 'Add my signature';

  @override
  String get vidSignLater => 'I\'ll sign later';

  @override
  String get vidSignClear => 'Clear and start again';

  @override
  String get vidSignConfirm => 'Use this signature';

  @override
  String get vidSignEmptyReason =>
      'Draw your signature above, then we\'ll save it.';

  @override
  String get vidSignInstruction =>
      'Sign inside the box with your finger. Take your time — you can clear it and start again as often as you like.';

  @override
  String get vidSignSemantics => 'Signature area. Draw with your finger.';

  @override
  String get vidSignTapAlternative =>
      'If drawing is difficult, ask the notary and they\'ll help you another way.';

  @override
  String get vidDocCtcRequired =>
      'To view your notarized document, ask your notary to approve a certified true copy. Your signature is recorded either way.';

  @override
  String get vidDocCtcPaymentRequired =>
      'Your certified true copy is approved — it opens once its fee is paid.';

  @override
  String get vidDocSessionFeeRequired =>
      'Your notarized document opens once the session fee is settled.';

  @override
  String get vidEndedTitle => 'Your session is finished';

  @override
  String get vidEndedBody =>
      'The notary is completing your document now. We\'ll notify you the moment it\'s ready, and you\'ll find it in your documents.';

  @override
  String vidEndedWhen(String window) {
    return 'This usually takes $window.';
  }

  @override
  String get vidSessionUnavailableTitle => 'We couldn\'t start this session';

  @override
  String get vidSessionUnavailableBody =>
      'The video wouldn\'t open. Go back to your document and join again — if it keeps happening, get in touch and we\'ll sort it out with you.';

  @override
  String get notCentreSubtitle =>
      'Stay up to date with your notary activity, documents, and more.';

  @override
  String get msgTitle => 'Messages';

  @override
  String get msgEmptyTitle => 'No messages yet';

  @override
  String get msgEmptyBody =>
      'When your notary or the QLegal team writes to you, the conversation appears here.';

  @override
  String msgUnreadBadge(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString unread',
      one: '1 unread',
    );
    return '$_temp0';
  }

  @override
  String get msgNoPreview => 'No messages yet';

  @override
  String get notCaughtUp => 'You\'re all caught up!';

  @override
  String notUnreadCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString new notifications',
      one: '1 new notification',
    );
    return '$_temp0';
  }

  @override
  String get notCentreTitle => 'Notifications';

  @override
  String get notMarkAllRead => 'Mark all as read';

  @override
  String get notSectionToday => 'Today';

  @override
  String get notSectionEarlier => 'Earlier';

  @override
  String get notUnread => 'Unread';

  @override
  String get notRead => 'Read';

  @override
  String get notEmptyTitle => 'Nothing to catch up on';

  @override
  String get notEmptyBody =>
      'When your notary is ready or your document arrives, we\'ll tell you here.';

  @override
  String get notPrePromptTitle => 'Shall we let you know?';

  @override
  String get notPrePromptBody =>
      'We\'ll send you a message when your notary is ready and when your document arrives. Nothing else — no offers, no reminders you didn\'t ask for.';

  @override
  String get notPrePromptAllow => 'Yes, tell me';

  @override
  String get notPrePromptDecline => 'Not now';

  @override
  String get notCategorySession => 'Your notary session';

  @override
  String get notCategoryDocument => 'Your documents';

  @override
  String get notCategoryInvitation => 'Invitations to sign';

  @override
  String get notCategoryMessage => 'Messages';

  @override
  String get notCategoryAccount => 'Your account';

  @override
  String get notQuietHours => 'Quiet hours';

  @override
  String notQuietHoursRange(String from, String to) {
    return 'No messages between $from and $to.';
  }

  @override
  String get notQuietHoursOverride =>
      'We\'ll still tell you when your notary is ready — that one can\'t wait.';

  @override
  String notMessageFrom(String peer) {
    return 'New message from $peer';
  }

  @override
  String notMessagesFrom(num count, String peer) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    return '$countString unread messages from $peer';
  }

  @override
  String get notMessageFromUnknown => 'New message';

  @override
  String get notMessageArrivedTitle => 'New message';

  @override
  String get notMessageArrivedBody => 'The Q-Legal team sent you a message.';

  @override
  String get notLockScreenTitle => 'QLegal';

  @override
  String get notLockScreenBody =>
      'You have a new message. Open QLegal to read it.';

  @override
  String get notUnavailableTitle => 'We can\'t send you messages yet';

  @override
  String get notUnavailableBody =>
      'Sending notifications isn\'t switched on yet. Keep an eye on your documents list — everything shows up there too.';

  @override
  String get delCompletedTitle => 'You\'re all set! 🎉';

  @override
  String get delCompletedBody =>
      'Your document has been successfully notarized.';

  @override
  String get delViewDocument => 'View document';

  @override
  String get delDownload => 'Download';

  @override
  String get delShare => 'Share';

  @override
  String get delBackToHome => 'Back to Home';

  @override
  String get delDocumentTitle => 'Your notarized document';

  @override
  String get delDetailsHeading => 'Notarial details';

  @override
  String get delDetailNotary => 'Notarized by';

  @override
  String get delDetailDate => 'Date notarized';

  @override
  String get delDetailActNumber => 'Act number';

  @override
  String get delRegisterHeading => 'Notarial register entry';

  @override
  String get delRegisterDoc => 'Doc. No.';

  @override
  String get delRegisterPage => 'Page No.';

  @override
  String get delRegisterBook => 'Book No.';

  @override
  String get delRegisterSeries => 'Series of';

  @override
  String get delVerificationHeading => 'Proof this is real';

  @override
  String get delVerificationReference => 'Verification code';

  @override
  String get delVerificationExplainer =>
      'Anyone can enter this code on the QLegal website to confirm this document was notarized — without opening the document itself.';

  @override
  String get delCopyReference => 'Copy code';

  @override
  String get delCopiedConfirmation => 'Code copied.';

  @override
  String get delCheckNow => 'Check it now';

  @override
  String get delVerifiedTitle => 'Confirmed notarized';

  @override
  String delVerifiedBody(String notary, String date) {
    return 'The registry confirms this document was notarized by $notary on $date.';
  }

  @override
  String get delNotVerifiedTitle => 'This does not match the registry';

  @override
  String get delNotVerifiedBody =>
      'The registry has no record matching this code, or the document has changed since it was notarized. Contact us before relying on it.';

  @override
  String get delUncheckedTitle => 'We couldn\'t check just now';

  @override
  String get delUncheckedBody =>
      'This doesn\'t mean anything is wrong with your document — the verification service didn\'t answer. Try again in a moment.';

  @override
  String get delChecking => 'Checking this code against the registry…';

  @override
  String get delOfflineNotice =>
      'You\'re offline. You can still read this document; checking the code needs a connection.';

  @override
  String delDownloadedAt(String date) {
    return 'Saved to this phone on $date';
  }

  @override
  String get docPreviewDownloading => 'Saving…';

  @override
  String get docPreviewDownloaded => 'Saved to this phone';

  @override
  String get docPreviewPasswordHeading => 'Document password';

  @override
  String get docPreviewPasswordBody =>
      'Your document is locked. Use this password when your phone asks for one.';

  @override
  String get docPreviewPasswordCopied =>
      'Copied. Paste it when your phone asks for a password.';

  @override
  String get docPreviewPasswordCopy => 'Copy password';

  @override
  String get delDownloadUnavailableTitle =>
      'We can\'t save it to your phone yet';

  @override
  String get delDownloadUnavailableBody =>
      'Downloading isn\'t switched on yet. Your document stays here and we\'ll email you a copy.';

  @override
  String get delShareUnavailableTitle => 'We can\'t open the share sheet yet';

  @override
  String get delShareUnavailableBody =>
      'Sharing needs a saved copy of the document, and saving isn\'t switched on yet. You can copy the verification code and send that instead.';

  @override
  String get delSignedPending => 'Signed documents arrive here too';

  @override
  String get delSignedPendingBody =>
      'When signing is available, a signed document will appear on this screen in the same way. What it shows will depend on the service chosen.';

  @override
  String get setTitle => 'Settings';

  @override
  String get setSectionDisplay => 'How the app looks';

  @override
  String get setSectionFeedback => 'Sounds and vibration';

  @override
  String get setSectionPrivacy => 'Privacy and my data';

  @override
  String get setSectionAbout => 'About this app';

  @override
  String get setAppearance => 'Appearance';

  @override
  String get setAppearanceSubtitle => 'Light, dark, or follow your device';

  @override
  String get setAppearanceChoose => 'Choose an appearance';

  @override
  String get setAppearanceApplies =>
      'This changes how the app looks everywhere, straight away.';

  @override
  String get setAppearanceSystem => 'Match my device';

  @override
  String get setAppearanceLight => 'Light';

  @override
  String get setAppearanceDark => 'Dark';

  @override
  String get setLanguage => 'Language';

  @override
  String get setLanguageChoose => 'Choose your language';

  @override
  String get setLanguageApplies =>
      'The app changes language straight away. You can change it back any time.';

  @override
  String get setNotifications => 'Notifications';

  @override
  String get setNotificationsSubtitle => 'Manage what we send you';

  @override
  String get setHaptics => 'Vibration';

  @override
  String get setHapticsSubtitle => 'A short buzz when something finishes.';

  @override
  String get setSounds => 'Sounds';

  @override
  String get setSoundsSubtitle => 'A short tone when something finishes.';

  @override
  String get setPrivacySubtitle => 'Consents, my data, delete account';

  @override
  String get setSignOutPartial =>
      'You\'re signed out, but some information couldn\'t be removed from this device. Please get in touch if you\'re using a shared phone.';

  @override
  String setVersion(String version, String build) {
    return 'Version $version ($build)';
  }

  @override
  String get setContact => 'Contact us';

  @override
  String get setSignOut => 'Sign out';

  @override
  String get setSignOutConfirmTitle => 'Sign out of QLegal?';

  @override
  String get setSignOutConfirmBody =>
      'Your documents and messages will be removed from this phone. They stay safe in your account, and you\'ll see them again when you sign back in.';

  @override
  String get setProfileVerified => 'Identity verified';

  @override
  String get setProfileUnverified => 'Identity not verified yet';

  @override
  String get setProfileVerify => 'Verify my identity';

  @override
  String get setProfileNameUnavailable => 'Your account';

  @override
  String get setLegalNameEdit => 'Change my legal name';

  @override
  String get setLegalNameWarning =>
      'Changing your legal name may mean verifying your identity again, because the name on your documents has to match your ID.';

  @override
  String get setRightsHeading => 'Your rights over your data';

  @override
  String get setRightCopy => 'Get a copy of my data';

  @override
  String get setRightCopyConsequence =>
      'We\'ll prepare a file with the information we hold about you and tell you when it\'s ready. Nothing is deleted.';

  @override
  String get setRightDelete => 'Delete my account';

  @override
  String get setRightDeleteConsequence =>
      'Your account and everything in it are removed. Notarized documents already issued stay valid, and we may have to keep the notarial record — the law requires it. This can\'t be undone.';

  @override
  String get setRightsUnavailableTitle =>
      'These requests aren\'t switched on yet';

  @override
  String get setRightsUnavailableBody =>
      'Your rights still apply. Contact us and we\'ll take your request and send you a receipt.';

  @override
  String get setReceiptTitle => 'We\'ve got your request';

  @override
  String setReceiptBody(String reference) {
    return 'Reference $reference. Keep this — it\'s how you can ask us about your request.';
  }

  @override
  String setConsentRecordedOn(String date) {
    return 'Agreed on $date';
  }

  @override
  String get setConsentsUnavailable =>
      'We can\'t show your agreements here yet. Contact us and we\'ll send you what we hold.';

  @override
  String get setConsentWithdraw => 'Withdraw';

  @override
  String setConsentWithdrawConfirmTitle(String purpose) {
    return 'Withdraw $purpose?';
  }

  @override
  String get setConsentWithdrawConsequence =>
      'We\'ll stop relying on this agreement right away. If we need it again later, we\'ll ask you to agree once more.';

  @override
  String setConsentWithdrawnOn(String date) {
    return 'Withdrawn on $date';
  }

  @override
  String get commonSelected => 'Selected';

  @override
  String get helpTitle => 'How can we help?';

  @override
  String get helpChat => 'Chat with us';

  @override
  String get helpChatSubtitle => 'Reply in minutes';

  @override
  String get helpCall => 'Call us';

  @override
  String get helpCommonQuestions => 'Common questions';

  @override
  String get helpAboutThisScreen => 'About this screen';

  @override
  String get helpRefresher => 'How QLegal works';

  @override
  String get helpStillStuck => 'Still stuck?';

  @override
  String get helpOfflineNotice =>
      'You\'re offline. You can still read the help below.';

  @override
  String get helpTopicGettingStartedTitle => 'Getting started';

  @override
  String get helpTopicGettingStartedBody =>
      'QLegal lets you get a document notarized without going anywhere. You take photos of it, we check who you are, and a notary meets you by video. Each step tells you what to do next.';

  @override
  String get helpTopicSigningInTitle => 'Signing in';

  @override
  String get helpTopicSigningInBody =>
      'Use the email address you signed up with. We send a code to that address instead of asking for a password. If the code does not arrive, wait a minute and ask for a new one.';

  @override
  String get helpTopicYourDetailsTitle => 'Your name and email';

  @override
  String get helpTopicYourDetailsBody =>
      'Use your full legal name, spelled the way it is on your ID. The notary has to match them. You can fix a spelling later, but a new name may mean checking your ID again.';

  @override
  String get helpTopicEmailVerificationTitle => 'Checking your email';

  @override
  String get helpTopicEmailVerificationBody =>
      'We send you a six-digit code. Type it in to show the address is yours. The code lasts a few minutes. Look in your spam folder if you cannot find it.';

  @override
  String get helpTopicIdentityVerificationTitle => 'Proving who you are';

  @override
  String get helpTopicIdentityVerificationBody =>
      'The law says a notary must know who signed. You take a photo of your ID and a short video of your face. We compare the two. Your photos are stored safely and are not shared.';

  @override
  String get helpTopicAccountRecoveryTitle => 'Getting back in';

  @override
  String get helpTopicAccountRecoveryBody =>
      'If you cannot get in, we email you a link to set a new password. The link only works for a short time. Ask for a new one if it has run out.';

  @override
  String get helpTopicHomeTitle => 'Your home screen';

  @override
  String get helpTopicHomeBody =>
      'Home shows what you have going on. Start a new notarization from the button at the top. Anything you have sent us appears below it.';

  @override
  String get helpTopicDocumentsTitle => 'Your documents';

  @override
  String get helpTopicDocumentsBody =>
      'Every document you send us is here, with what is happening to it. Tap one to read it, rename it or remove it. A document being checked cannot be opened yet.';

  @override
  String get helpTopicNotarizationRequestTitle => 'Asking for a notary';

  @override
  String get helpTopicNotarizationRequestBody =>
      'Tell us what kind of notarial act you need and when you are free. We show the fee before you pay. A notary is then matched to you.';

  @override
  String get helpTopicPaymentTitle => 'Paying';

  @override
  String get helpTopicPaymentBody =>
      'You pay before the session. The screen shows the fee and any charges. If a payment fails, nothing is taken and you can try again.';

  @override
  String get helpTopicVideoSessionTitle => 'Your video session';

  @override
  String get helpTopicVideoSessionBody =>
      'You meet the notary by video. Make sure your face is lit and your phone is charged. The session is recorded because the law requires it. You sign on screen at the end.';

  @override
  String get helpTopicSigningTitle => 'Signing a document';

  @override
  String get helpTopicSigningBody =>
      'Signing without a notary is not ready yet. If your document needs a notary, you can ask for one now. Contact us if you are not sure which you need.';

  @override
  String get helpTopicInvitationsTitle => 'Being asked to sign';

  @override
  String get helpTopicInvitationsBody =>
      'Someone can invite you to sign their document. Open the link they sent you. If it has run out or was cancelled, ask them to send a new one.';

  @override
  String get helpTopicDeliveryTitle => 'Your finished document';

  @override
  String get helpTopicDeliveryBody =>
      'When it is done you can read it, save it and send it on. It carries a code anyone can check to see the notarization is real. The code does not show them the document.';

  @override
  String get helpTopicNotificationsTitle => 'Messages from us';

  @override
  String get helpTopicNotificationsBody =>
      'We tell you when your notary is ready and when your document is done. You choose what we send you in Settings. We never send offers.';

  @override
  String get helpTopicSettingsTitle => 'Settings';

  @override
  String get helpTopicSettingsBody =>
      'Make the text bigger, choose your language, and pick what we tell you about. Every change happens straight away and is remembered.';

  @override
  String get helpTopicPrivacyTitle => 'Your data';

  @override
  String get helpTopicPrivacyBody =>
      'You can see what you agreed to, ask for a copy of what we hold, and ask us to delete your account. We explain what each one does before you choose.';

  @override
  String get helpTopicHelpTitle => 'Help';

  @override
  String get helpTopicHelpBody =>
      'Chat or call us any time during opening hours. The questions below cover what people ask most. Each screen also has help for that step.';

  @override
  String get helpFaqJuratQuestion => 'What is a jurat?';

  @override
  String get helpFaqJuratAnswer =>
      'A jurat is a notarial act where you swear that what your document says is true. You sign it in front of the notary. It is used for affidavits and sworn statements.';

  @override
  String get helpFaqCostQuestion => 'How much does notarization cost?';

  @override
  String get helpFaqCostAnswer =>
      'The fee depends on the act. We show you the exact amount before you pay, and nothing is charged until you agree to it.';

  @override
  String get helpFaqLegalQuestion => 'Is online notarization legal?';

  @override
  String get helpFaqLegalAnswer =>
      'Yes. The Supreme Court allows notarization by video in the Philippines. The notary must see you, check your ID and keep a record of the session.';

  @override
  String get helpFaqIdsQuestion => 'What IDs can I use?';

  @override
  String get helpFaqIdsAnswer =>
      'Any current government ID with your photo and signature works. A passport, driver\'s licence, PhilID or UMID are all fine. It must not be expired.';

  @override
  String get helpFaqPhoneQuestion => 'Can someone help me on the phone?';

  @override
  String get helpFaqPhoneAnswer =>
      'Yes. Call us and a person will walk you through it. You can also ask a family member to sit with you while you use the app.';

  @override
  String get opsMaintenanceTitle => 'We\'ll be right back';

  @override
  String get opsMaintenanceBody =>
      'We\'re making some quick improvements. Your documents and appointments are safe. Please try again in a little while.';

  @override
  String get opsMaintenanceUrgent => 'Need something urgently?';

  @override
  String get opsCallUs => 'Call us';

  @override
  String get opsCallNotSetUp =>
      'Our phone line isn\'t set up yet. Use Get help and we\'ll come back to you.';

  @override
  String opsMaintenanceCall(String hotline, String hours) {
    return 'Call us: $hotline · $hours';
  }

  @override
  String get opsTryAgain => 'Try again';

  @override
  String get opsMaintenanceChecking => 'Checking…';

  @override
  String get opsUpdateTitle => 'Time for an update';

  @override
  String get opsUpdateBody =>
      'This version of QLegal can\'t be used any more. The new one is ready in the app store and takes a minute to install.';

  @override
  String get opsUpdateAction => 'Get the update';

  @override
  String get opsUpdateStoreUnavailable =>
      'We couldn\'t open the app store. Search for QLegal there, or call us and we\'ll walk you through it.';

  @override
  String get opsUpdateHelpStillHere => 'You can still reach us';

  @override
  String get opsUpdateCallUnavailable =>
      'Our phone line isn\'t set up in this version yet. Use Get help and we\'ll come back to you.';

  @override
  String get opsFeatureOffTitle => 'This isn\'t available right now';

  @override
  String get opsFeatureOffNotarize =>
      'Starting a new notarization is paused for a short time. Anything already in progress is safe, and you can still open your documents.';

  @override
  String get opsFeatureOffPayments =>
      'Payments are paused for a short time. You can finish setting up your request and pay when they\'re back on.';

  @override
  String get opsFeatureOffSessions =>
      'Video sessions are paused for a short time. Your appointment is still booked and we\'ll let you know when it\'s back.';

  @override
  String opsBannerScheduled(String from, String to) {
    return 'QLegal will be down for maintenance from $from to $to.';
  }

  @override
  String get shellServiceOutageTitle => 'It\'s us, not you';

  @override
  String get shellServiceOutageBody =>
      'Your connection is fine — QLegal isn\'t answering right now. We saved your work. Try again in a moment.';

  @override
  String get shellServiceOutageIndicatorSemantics =>
      'QLegal is not answering. Your connection is fine and your work is saved.';

  @override
  String get supTicketTitle => 'Leave us a message';

  @override
  String get supTicketBody =>
      'Tell us what happened and we\'ll come back to you. You\'ll get a reference so you can ask us about it later.';

  @override
  String get supTicketName => 'Your name';

  @override
  String get supTicketEmail => 'Your email address';

  @override
  String get supTicketSubject => 'What is this about?';

  @override
  String get supTicketConcern => 'What happened?';

  @override
  String get supTicketSend => 'Send message';

  @override
  String get supTicketSending => 'Sending…';

  @override
  String get supTicketSentTitle => 'We\'ve got your message';

  @override
  String supTicketReference(String id) {
    return 'Reference $id. Keep this — it\'s how you can ask us about your message.';
  }

  @override
  String get supTicketFailedTitle => 'We couldn\'t send it just now';

  @override
  String get supTicketFailedBody =>
      'Your message is still here. Try again, or call us on the number above.';

  @override
  String get supTicketRetry => 'Try again';

  @override
  String get supTicketNameRequired =>
      'Please tell us your name so we know who to reply to.';

  @override
  String get supTicketEmailRequired => 'We need an email address to reply to.';

  @override
  String get supTicketConcernRequired =>
      'Tell us what happened, even briefly — it helps us help you.';

  @override
  String get bookInviteTitle => 'Book with this notary';

  @override
  String bookInviteBody(String notary, String place) {
    return '$notary in $place shared this link so you can book with them.';
  }

  @override
  String get bookInviteContinue => 'Start with this notary';

  @override
  String get bookInviteExpiredTitle => 'This link no longer works';

  @override
  String get bookInviteExpiredBody =>
      'It may have run out, or it may never have been right. Ask the notary for a new link, or find them yourself below.';

  @override
  String get bookInviteFindNotary => 'Find a notary';

  @override
  String get bookInviteCheckingTitle => 'We couldn\'t check that link';

  @override
  String get bookInviteCheckingBody =>
      'This doesn\'t mean the link is wrong — we couldn\'t reach QLegal. Try again in a moment, or find a notary yourself.';

  @override
  String get onbHowItWorksQeeTitle => 'Easy, secure, and worry-free!';

  @override
  String get onbHowItWorksQeeBody =>
      'I\'m Qee, and I\'m here to make notarization simple for everyone.';

  @override
  String get onbIdReviewIntro =>
      'Please confirm that the image is clear, complete, and readable.';

  @override
  String get onbIdReviewChecklistTitle => 'Looks good?';

  @override
  String get onbIdTipInFocus => 'Clear and in focus';

  @override
  String get onbWelcomeSubtitle => 'Simple. Secure. For Every Juan.';

  @override
  String get onbWelcomePillarSecure => 'Secure and Reliable';

  @override
  String get onbWelcomePillarGuided => 'Guides You Step by Step';

  @override
  String get onbWelcomePillarTrusted => 'Trusted for Your Important Moments';

  @override
  String get onbAssuranceSecureDetail =>
      'Your information is protected and kept confidential.';

  @override
  String get onbAssuranceQuickDetail => 'Just a few simple steps.';

  @override
  String get onbAssuranceCompliantDetail =>
      'We accept valid government IDs as required by law.';

  @override
  String get onbLivenessGuideCentre => 'Center your face';

  @override
  String get onbLivenessGuideLighting => 'Stay in good lighting';

  @override
  String get onbLivenessGuideTurn => 'Turn your head when prompted';

  @override
  String docListUpdatedOn(String date) {
    return 'Updated $date';
  }

  @override
  String docListNotarizedOn(String date) {
    return 'Notarized $date';
  }

  @override
  String get docListSubtitle =>
      'Keep track of your notarization documents in one secure place.';

  @override
  String get docListFilterAction => 'Filter';

  @override
  String get docListSectionInProgressDetail =>
      'Documents you\'re currently working on.';

  @override
  String get docListSectionCompletedDetail =>
      'Documents that have been notarized.';

  @override
  String docListSectionCount(int count) {
    return '($count)';
  }

  @override
  String get docListOpenProfile => 'Your profile';

  @override
  String get onbTrustSecurity => 'Your information is secure with QLegal.';

  @override
  String get onbTrustPersonality => 'Friendly. Knowledgeable. Trustworthy.';

  @override
  String onbHowItWorksStepNumber(int number) {
    return 'Step $number';
  }

  @override
  String get vidWeakConnectionTitle => 'Your connection is weak';

  @override
  String get vidWeakConnectionBody =>
      'Video may freeze or drop. You can switch to audio only to keep this session steady - your notary will still hear you.';

  @override
  String get vidWeakConnectionAction => 'Switch to audio only';

  @override
  String get enbSignLaterNotice =>
      'Your entry stays open. Your notary can bring it back at any time during this session.';
}

/// The translations for English (`en_XA`).
class AppL10nEnXa extends AppL10nEn {
  AppL10nEnXa() : super('en_XA');

  @override
  String get appTitle => '«QĻéğáļ ng»';

  @override
  String get appTagline => '«Ÿôûř Éļéçţřôñîç Ñôţářîžáţîôñ Ğûîðé ng ang mga sa»';

  @override
  String get commonContinue => '«Çôñţîñûé ng ang»';

  @override
  String get commonRefresh => '«Řéfřéšĥ ng»';

  @override
  String get commonCancel => '«Çáñçéļ ng»';

  @override
  String get commonBack => '«Báçķ ng»';

  @override
  String commonStepOf(int current, int total) {
    return '«Šţép $current ôf $total ng ang»';
  }

  @override
  String routeNotFound(String location) {
    return '«Páğé ñôţ fôûñð: $location ng ang»';
  }

  @override
  String get onbWelcomeGreeting => '«Ĥî! Î\'m Qéé. 👋 ng ang»';

  @override
  String get onbWelcomeIntro =>
      '«Î\'ļļ ğûîðé ÿôû ţĥřôûğĥ QĻéğáļ. ng ang mga sa»';

  @override
  String get onbWelcomeReassurance =>
      '«Ÿôû ðôñ\'ţ ñééð ţô bé ţéçĥ-šávvÿ. Î\'ļļ ŵáļķ ÿôû ţĥřôûğĥ éáçĥ šţép. ng ang mga sa ay at ito para»';

  @override
  String get onbWelcomeAction => '«Ļéţ\'š ğéţ šţářţéð ng ang»';

  @override
  String get onbHowItWorksTitle => '«Ĥéřé\'š ĥôŵ QĻéğáļ ŵôřķš ng ang mga»';

  @override
  String get onbHowItWorksSubtitle =>
      '«Ñôţářîžé ÿôûř ðôçûméñţš ôñļîñé îñ ĵûšţ á féŵ šîmpļé šţépš. ng ang mga sa ay at ito»';

  @override
  String get onbHowItWorksStepUpload => '«Ûpļôáð ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get onbHowItWorksStepVerify => '«Véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbHowItWorksStepMeet => '«Mééţ ŵîţĥ á ñôţářÿ ng ang mga»';

  @override
  String get onbHowItWorksStepReceive =>
      '«Řéçéîvé ÿôûř ñôţářîžéð ðôçûméñţ ng ang mga sa»';

  @override
  String get onbIntentTitle =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô ţôðáÿ? ng ang mga sa»';

  @override
  String get onbIntentSubtitle =>
      '«Ţĥîš ĥéļpš ûš péřšôñáļîžé ÿôûř éxpéřîéñçé. ng ang mga sa ay»';

  @override
  String get onbIntentNotarize => '«Ñôţářîžé á ðôçûméñţ ng ang mga»';

  @override
  String get onbIntentSign => '«Šîğñ á ðôçûméñţ ng ang»';

  @override
  String get onbIntentInvited => '«Î ŵáš îñvîţéð ţô šîğñ ng ang mga»';

  @override
  String get onbIntentExploring => '«Î\'m ĵûšţ éxpļôřîñğ ng ang mga»';

  @override
  String get onbNameTitle => '«Ŵĥáţ\'š ÿôûř ñámé? ng ang»';

  @override
  String get onbNameSubtitle => '«Ļéţ\'š šţářţ ŵîţĥ ţĥé bášîçš. ng ang mga sa»';

  @override
  String get onbNameFirstLabel => '«Fîřšţ ñámé ng ang»';

  @override
  String get onbNameFirstHint => '«Éñţéř ÿôûř fîřšţ ñámé ng ang mga»';

  @override
  String get onbNameLastLabel => '«Ļášţ ñámé ng ang»';

  @override
  String get onbNameLastHint => '«Éñţéř ÿôûř ļášţ ñámé ng ang mga»';

  @override
  String get onbEmailTitle => '«Ŵĥáţ\'š ÿôûř émáîļ? ng ang mga»';

  @override
  String get onbEmailSubtitle =>
      '«Ŵé\'ļļ ûšé ÿôûř émáîļ ţô šéçûřé ÿôûř áççôûñţ áñð šéñð împôřţáñţ ûpðáţéš. ng ang mga sa ay at ito para»';

  @override
  String get onbPasswordLabel => '«Çřéáţé á páššŵôřð ng ang»';

  @override
  String get onbPasswordHint => '«Áţ ļéášţ 8 çĥářáçţéřš ng ang mga»';

  @override
  String get onbPasswordRequired => '«Pļéášé çĥôôšé á páššŵôřð. ng ang mga»';

  @override
  String onbPasswordTooShort(int count) {
    return '«Ţĥáţ páššŵôřð îš á ļîţţļé šĥôřţ. Îţ ñééðš áţ ļéášţ $count çĥářáçţéřš. ng ang mga sa ay at ito para»';
  }

  @override
  String get onbPasswordShow => '«Šĥôŵ páššŵôřð ng ang»';

  @override
  String get onbPasswordHide => '«Ĥîðé páššŵôřð ng ang»';

  @override
  String get onbEmailLabel => '«Émáîļ áððřéšš ng ang»';

  @override
  String get onbEmailHint => '«Éñţéř ÿôûř émáîļ áððřéšš ng ang mga»';

  @override
  String get onbVerifyEmailTitle => '«Ļéţ\'š véřîfÿ ÿôûř émáîļ ng ang mga»';

  @override
  String onbVerifyEmailSentTo(String email) {
    return '«Ŵé šéñţ á véřîfîçáţîôñ ļîñķ ţô $email ng ang mga sa»';
  }

  @override
  String get onbVerifyEmailInstruction =>
      '«Ôpéñ ÿôûř émáîļ áñð ţáp Véřîfÿ mÿ émáîļ ţô çôñţîñûé. ng ang mga sa ay at ito»';

  @override
  String get onbVerifyEmailOpenAction => '«Ôpéñ Émáîļ ng ang»';

  @override
  String get onbVerifyEmailNotReceived =>
      '«Ðîðñ\'ţ řéçéîvé ţĥé émáîļ? ng ang mga»';

  @override
  String get onbVerifyEmailResend => '«Řéšéñð émáîļ ng ang»';

  @override
  String get onbVerifyEmailChange => '«Çĥáñğé émáîļ ng ang»';

  @override
  String get onbConsentTitle => '«Ļéţ\'š véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbConsentExplanation =>
      '«Béçáûšé ñôţářîžáţîôñ îš á ļéğáļ přôçéšš, ŵé ñééð ţô çôñfîřm ţĥáţ ÿôû ářé řéáļļÿ ÿôû. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbConsentAssuranceSecure => '«Šéçûřé & přîváţé ng ang»';

  @override
  String get onbConsentAssuranceQuick => '«Qûîçķ & éášÿ ng ang»';

  @override
  String get onbConsentAssuranceCompliant => '«Ļéğáļļÿ çômpļîáñţ ng ang»';

  @override
  String get onbIdCaptureTitle => '«Ţáķé á pĥôţô ôf ÿôûř ÎÐ ng ang mga»';

  @override
  String get onbIdCaptureInstruction =>
      '«Pļáçé ÿôûř ÎÐ îñšîðé ţĥé fřámé. ng ang mga sa»';

  @override
  String get onbIdCaptureTipCorners =>
      '«Máķé šûřé áļļ çôřñéřš ářé vîšîbļé ng ang mga sa»';

  @override
  String get onbIdCaptureTipGlare => '«Ávôîð ğļářé áñð šĥáðôŵš ng ang mga»';

  @override
  String get onbIdCaptureTipReadable =>
      '«Máķé šûřé ţéxţ îš řéáðábļé ng ang mga»';

  @override
  String get onbLivenessTitle => '«Ôñé ļášţ qûîçķ çĥéçķ ng ang mga»';

  @override
  String get onbLivenessSubtitle =>
      '«Ļôôķ áţ ţĥé çáméřá áñð fôļļôŵ ţĥé îñšţřûçţîôñš. ng ang mga sa ay at»';

  @override
  String get onbLivenessPromptTurnRight =>
      '«Ğřéáţ! Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé řîğĥţ. ng ang mga sa ay at»';

  @override
  String get onbSuccessTitle => '«Ÿôû\'řé áļļ šéţ! 🎉 ng ang mga»';

  @override
  String get onbSuccessSubtitle =>
      '«Ÿôûř îðéñţîţÿ ĥáš bééñ šûççéššfûļļÿ véřîfîéð. ng ang mga sa ay at»';

  @override
  String get onbSuccessNextSteps =>
      '«Ÿôû çáñ ñôŵ šţářţ ñôţářîžîñğ ôř šîğñîñğ ðôçûméñţš ŵîţĥ QĻéğáļ. ng ang mga sa ay at ito para»';

  @override
  String get onbSuccessAction => '«Ğô ţô QĻéğáļ ng ang»';

  @override
  String get textSizeTitle => '«Ţéxţ šîžé ng ang»';

  @override
  String get textSizeDescription =>
      '«Çĥôôšé ţĥé šîžé ţĥáţ îš éášîéšţ fôř ÿôû ţô řéáð. Îţ áppļîéš évéřÿŵĥéřé îñ ţĥé ápp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get textSizePreview =>
      '«Ÿôûř ñôţářîžéð ðôçûméñţ îš řéáðÿ ţô ðôŵñļôáð. ng ang mga sa ay at»';

  @override
  String get textSizeStepNormal => '«Ñôřmáļ ng»';

  @override
  String get textSizeStepLarge => '«Ļářğé ng»';

  @override
  String get textSizeStepLarger => '«Ļářğéř ng»';

  @override
  String get textSizeStepLargest => '«Ļářğéšţ ng»';

  @override
  String get textSizeStepMaximum => '«Bîğğéšţ ng»';

  @override
  String textSizeStepSemantics(
    String label,
    int percent,
    int index,
    int total,
  ) {
    return '«$label, $percent péřçéñţ, $index ôf $total ng ang»';
  }

  @override
  String get navHome => '«Ĥômé ng»';

  @override
  String get navDocuments => '«Ðôçûméñţš ng ang»';

  @override
  String get navNotifications => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get navHelp => '«Ĥéļp ng»';

  @override
  String get supportTitle => '«Ñééð ĥéļp? ng ang»';

  @override
  String get supportSubtitle => '«Ŵé\'řé ĥéřé fôř ÿôû! ng ang mga»';

  @override
  String get supportBody =>
      '«Ôûř šûppôřţ ţéám îš řéáðÿ ţô áššîšţ ÿôû áţ áñÿ šţép ôf ţĥé ŵáÿ. ng ang mga sa ay at ito para»';

  @override
  String get supportChatTitle => '«Çĥáţ ŵîţĥ ûš ng ang»';

  @override
  String get supportChatSubtitle =>
      '«Ŵé ûšûáļļÿ řépļÿ ŵîţĥîñ mîñûţéš. ng ang mga sa»';

  @override
  String get supportCallTitle => '«Çáļļ ûš ng»';

  @override
  String supportCallNumber(String number) {
    return '$number';
  }

  @override
  String supportCallHours(String hours) {
    return '$hours';
  }

  @override
  String get supportOpenLabel => '«Ğéţ ĥéļp ng ang»';

  @override
  String get supportCloseLabel => '«Çļôšé ĥéļp ng ang»';

  @override
  String get supportCallUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥîš véřšîôñ ÿéţ. Çĥáţ ŵîţĥ ûš îñšţéáð — ŵé\'řé ĥéřé fôř ÿôû. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get supportCallbackTitle => '«Řéqûéšţ á çáļļ báçķ ng ang mga»';

  @override
  String get supportCallbackBody =>
      '«Ŵé\'řé çļôšéð řîğĥţ ñôŵ. Ļéávé ÿôûř ñûmbéř áñð ŵé\'ļļ çáļļ ÿôû ŵĥéñ ŵé ôpéñ. ng ang mga sa ay at ito para ng»';

  @override
  String get supportProactiveTitle =>
      '«Ĥávîñğ ţřôûbļé? Ļéţ ûš ĥéļp. ng ang mga sa»';

  @override
  String get supportProactiveDismiss =>
      '«Ñô ţĥáñķš, Î\'ļļ ķéép ţřÿîñğ ng ang mga»';

  @override
  String get supportOfflineNote =>
      '«Ÿôû\'řé ôffļîñé, bûţ ÿôû çáñ šţîļļ çáļļ ûš. ng ang mga sa ay»';

  @override
  String get securityNoticeTitle => '«Ÿôûř ðáţá îš šáfé ŵîţĥ ûš. ng ang mga»';

  @override
  String get securityNoticeBody =>
      '«Ŵé ûšé îñðûšţřÿ-šţáñðářð šéçûřîţÿ ţô přôţéçţ ÿôûř îñfôřmáţîôñ áñð ðôçûméñţš. ng ang mga sa ay at ito para ng»';

  @override
  String get securityNoticeAction => '«Ļéářñ môřé ábôûţ šéçûřîţÿ ng ang mga»';

  @override
  String get securityExplainerTitle => '«Ĥôŵ ŵé přôţéçţ ÿôûř ðáţá ng ang mga»';

  @override
  String get securityExplainerUnavailable =>
      '«Ţĥé fûļļ ðéţáîļš ářéñ\'ţ îñ ţĥîš véřšîôñ ôf ţĥé ápp ÿéţ. Îf ÿôû ĥávé á qûéšţîôñ ábôûţ ÿôûř ðáţá řîğĥţ ñôŵ, ŵé çáñ áñšŵéř îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String securityExplainerVersion(String version) {
    return '«Véřšîôñ $version ng ang»';
  }

  @override
  String get localeNameEnglish => '«Éñğļîšĥ ng»';

  @override
  String get shellOfflineTitle => '«Ñô çôññéçţîôñ řîğĥţ ñôŵ ng ang mga»';

  @override
  String get shellOfflineBody =>
      '«Ðôñ\'ţ ŵôřřÿ — ŵé šávéð ÿôûř ŵôřķ. ng ang mga sa»';

  @override
  String get shellRetryAction => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get shellDraftSafeTitle =>
      '«Évéřÿţĥîñğ ÿôû ţÿpéð îš šáfé. ng ang mga sa»';

  @override
  String get shellDraftSafeBody =>
      '«Ŵé\'ļļ pîçķ ûp řîğĥţ ŵĥéřé ÿôû ļéfţ ôff. ng ang mga sa ay»';

  @override
  String get shellConnectionRequiredTitle =>
      '«Ÿôû\'ļļ ñééð á çôññéçţîôñ fôř ţĥîš ng ang mga sa»';

  @override
  String get shellConnectionRequiredBody =>
      '«Ţĥîš šţép ñééðš ţô řéáçĥ ôûř šéřvîçé. Ŵé\'ļļ šţářţ îţ áš šôôñ áš ÿôû\'řé báçķ ôñļîñé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get shellLoadingLabel => '«Ĵûšţ á môméñţ ng ang»';

  @override
  String get shellLoadingBody =>
      '«Ŵé\'řé ğéţţîñğ ţĥîš řéáðÿ fôř ÿôû. ng ang mga sa»';

  @override
  String shellSupportCode(String code) {
    return '«Řéféřéñçé: $code ng ang»';
  }

  @override
  String get shellErrorOfflineTitle =>
      '«Ŵé çáñ\'ţ řéáçĥ ôûř šéřvîçé ng ang mga»';

  @override
  String get shellErrorOfflineBody =>
      '«Ÿôûř ðévîçé îšñ\'ţ çôññéçţéð řîğĥţ ñôŵ. Ñôţĥîñğ ÿôû éñţéřéð ĥáš bééñ ļôšţ. ng ang mga sa ay at ito para ng»';

  @override
  String get shellErrorTimeoutTitle =>
      '«Ţĥáţ ţôôķ ļôñğéř ţĥáñ éxpéçţéð ng ang mga sa»';

  @override
  String get shellErrorTimeoutBody =>
      '«Ţĥé çôññéçţîôñ îš šļôŵ áţ ţĥé môméñţ. Ţřÿîñğ áğáîñ ûšûáļļÿ ŵôřķš. ng ang mga sa ay at ito para»';

  @override
  String get shellErrorServerTitle =>
      '«Šôméţĥîñğ ŵéñţ ŵřôñğ ôñ ôûř šîðé ng ang mga sa»';

  @override
  String get shellErrorServerBody =>
      '«Ţĥîš îšñ\'ţ áñÿţĥîñğ ÿôû ðîð. Pļéášé ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get shellErrorSessionTitle => '«Pļéášé šîğñ îñ áğáîñ ng ang mga»';

  @override
  String get shellErrorSessionBody =>
      '«Fôř ÿôûř šéçûřîţÿ, ŵé šîğñéð ÿôû ôûţ áfţéř á ŵĥîļé áŵáÿ. Ÿôûř přôğřéšš îš šávéð. ng ang mga sa ay at ito para ng»';

  @override
  String get shellErrorForbiddenTitle =>
      '«Ţĥîš îšñ\'ţ áváîļábļé ţô ÿôû ng ang mga»';

  @override
  String get shellErrorForbiddenBody =>
      '«Ÿôûř áççôûñţ ðôéšñ\'ţ ĥávé áççéšš ţô ţĥîš. Ôûř ţéám çáñ ţéļļ ÿôû ŵĥÿ. ng ang mga sa ay at ito para»';

  @override
  String get shellErrorNotFoundTitle => '«Ŵé çôûļðñ\'ţ fîñð ţĥáţ ng ang mga»';

  @override
  String get shellErrorNotFoundBody =>
      '«Îţ máÿ ĥávé bééñ môvéð ôř řémôvéð. Ğôîñğ báçķ šĥôûļð ĥéļp. ng ang mga sa ay at ito»';

  @override
  String get shellErrorConflictTitle =>
      '«Ţĥîš ļôôķš ļîķé îţ áļřéáðÿ ŵéñţ ţĥřôûğĥ ng ang mga sa ay»';

  @override
  String get shellErrorConflictBody =>
      '«Ŵé ðîðñ\'ţ šéñð îţ ţŵîçé. Pļéášé çĥéçķ béfôřé ţřÿîñğ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get shellErrorValidationTitle =>
      '«Šômé ðéţáîļš ñééð áñôţĥéř ļôôķ ng ang mga sa»';

  @override
  String get shellErrorValidationBody =>
      '«Ŵé\'vé mářķéð ţĥé ôñéš ţô çĥéçķ. ng ang mga sa»';

  @override
  String get shellErrorValidationBodyUnmarked =>
      '«Pļéášé çĥéçķ ţĥé ðéţáîļš ÿôû éñţéřéð. ng ang mga sa ay»';

  @override
  String get shellErrorUnknownTitle =>
      '«Šôméţĥîñğ ûñéxpéçţéð ĥáppéñéð ng ang mga sa»';

  @override
  String get shellErrorUnknownBody =>
      '«Ŵé\'řé ñôţ šûřé ŵĥáţ ŵéñţ ŵřôñğ. Ôûř ţéám çáñ ĥéļp ÿôû fřôm ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get shellTimeoutWarningTitle => '«Ðô ÿôû ñééð môřé ţîmé? ng ang mga»';

  @override
  String get shellTimeoutWarningBody =>
      '«Ŵé\'ļļ çļôšé ţĥîš šĥôřţļÿ ţô ķéép ÿôûř ðéţáîļš šéçûřé. Évéřÿţĥîñğ ÿôû\'vé éñţéřéð îš šávéð éîţĥéř ŵáÿ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get shellTimeoutExtendAction => '«Î ñééð môřé ţîmé ng ang»';

  @override
  String get shellTimeoutContinueAction => '«Î\'m šţîļļ ĥéřé ng ang»';

  @override
  String get shellTimeoutExpiredTitle =>
      '«Ŵé çļôšéð ţĥîš ţô ķéép îţ šéçûřé ng ang mga sa»';

  @override
  String get shellTimeoutExpiredBody =>
      '«Évéřÿţĥîñğ ÿôû éñţéřéð îš šţîļļ ĥéřé. Pîçķ ûp ŵĥéřé ÿôû ļéfţ ôff. ng ang mga sa ay at ito para»';

  @override
  String get shellOfflineIndicatorSemantics =>
      '«Ÿôû ářé ôffļîñé. Ÿôûř ŵôřķ îš šávéð. ng ang mga sa ay»';

  @override
  String get onbWelcomeSignInPrompt => '«Áļřéáðÿ ĥávé áñ áççôûñţ? ng ang mga»';

  @override
  String get onbWelcomeSignInAction => '«Šîğñ îñ ng»';

  @override
  String get onbStepWelcome => '«Ŵéļçômé ng»';

  @override
  String get onbHowItWorksIntro =>
      '«Ñôţářîžé ÿôûř ðôçûméñţš ôñļîñé îñ ĵûšţ á féŵ šîmpļé šţépš. ng ang mga sa ay at ito»';

  @override
  String get onbHowStepUploadTitle => '«Ûpļôáð ng»';

  @override
  String get onbHowStepUploadDetail => '«ÿôûř ðôçûméñţ ng ang»';

  @override
  String get onbHowStepVerifyTitle => '«Véřîfÿ ng»';

  @override
  String get onbHowStepVerifyDetail => '«ÿôûř îðéñţîţÿ ng ang»';

  @override
  String get onbHowStepNotaryTitle => '«Mééţ ŵîţĥ ng ang»';

  @override
  String get onbHowStepNotaryDetail => '«á ñôţářÿ ng ang»';

  @override
  String get onbHowStepReceiveTitle => '«Řéçéîvé ÿôûř ng ang»';

  @override
  String get onbHowStepReceiveDetail => '«ñôţářîžéð ðôçûméñţ ng ang mga»';

  @override
  String get onbHowItWorksStepsLabel =>
      '«Ĥôŵ ñôţářîžîñğ ŵôřķš, îñ fôûř šţépš ng ang mga sa»';

  @override
  String get onbContinueAction => '«Çôñţîñûé ng ang»';

  @override
  String get onbStepHowItWorks => '«Ĥôŵ îţ ŵôřķš ng ang»';

  @override
  String get onbChooseOptionTitle =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô ţôðáÿ? ng ang mga sa»';

  @override
  String get onbChooseOptionIntro =>
      '«Ţĥîš ĥéļpš ûš péřšôñáļîžé ÿôûř éxpéřîéñçé. ng ang mga sa ay»';

  @override
  String get onbIntentExplore => '«Î\'m ĵûšţ éxpļôřîñğ ng ang mga»';

  @override
  String get onbChooseOptionListLabel =>
      '«Ŵĥáţ ŵôûļð ÿôû ļîķé ţô ðô? Fôûř ôpţîôñš ng ang mga sa ay»';

  @override
  String onbIntentSelected(String option) {
    return '«$option šéļéçţéð ng ang»';
  }

  @override
  String get onbStepChooseOption => '«Çĥôôšé áñ ôpţîôñ ng ang»';

  @override
  String get onbUseGoogleAction => '«Çôñţîñûé ŵîţĥ Ğôôğļé ng ang mga»';

  @override
  String get onbUseGoogleHint =>
      '«Ŵé\'ļļ ûšé ÿôûř Ğôôğļé ñámé áñð émáîļ, šô ÿôû çáñ šķîp ţĥéšé šţépš. ng ang mga sa ay at ito para»';

  @override
  String get onbYourNameTitle => '«Ŵĥáţ\'š ÿôûř ñámé? ng ang»';

  @override
  String get onbYourNameIntro =>
      '«Ļéţ\'š šţářţ ŵîţĥ ţĥé bášîçš. ng ang mga sa»';

  @override
  String get onbFirstNameLabel => '«Fîřšţ ñámé ng ang»';

  @override
  String get onbFirstNameHint => '«Éñţéř ÿôûř fîřšţ ñámé ng ang mga»';

  @override
  String get onbMiddleNameLabel => '«Mîððļé ñámé (ôpţîôñáļ) ng ang mga»';

  @override
  String get onbMiddleNameHint => '«é.ğ. Šáñţôš ng ang»';

  @override
  String get onbSuffixLabel => '«Šûffîx (ôpţîôñáļ) ng ang»';

  @override
  String get onbSuffixHint => '«é.ğ. Ĵř. ng ang»';

  @override
  String get onbLastNameLabel => '«Ļášţ ñámé ng ang»';

  @override
  String get onbLastNameHint => '«Éñţéř ÿôûř ļášţ ñámé ng ang mga»';

  @override
  String get onbNameLegalNote =>
      '«Ûšé ţĥé ñámé éxáçţļÿ áš îţ áppéářš ôñ ÿôûř ğôvéřñméñţ-îššûéð ÎÐ. Îţ ŵîļļ áppéář ôñ ÿôûř ñôţářîáļ řéçôřð. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbNameErrorEmptyFirst =>
      '«Pļéášé éñţéř ÿôûř fîřšţ ñámé. Ŵé ñééð îţ ţô máţçĥ ÿôûř ÎÐ ļáţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbNameErrorEmptyLast =>
      '«Pļéášé éñţéř ÿôûř ļášţ ñámé. Ŵé ñééð îţ ţô máţçĥ ÿôûř ÎÐ ļáţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbNameErrorCharacters =>
      '«Ñáméš çáñ ûšé ļéţţéřš, špáçéš, ĥÿpĥéñš áñð ápôšţřôpĥéš. Pļéášé řémôvé áñÿţĥîñğ éļšé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbNameErrorTooLong =>
      '«Ţĥáţ ñámé îš ļôñğéř ţĥáñ ŵé çáñ šţôřé. Pļéášé šĥôřţéñ îţ. ng ang mga sa ay at ito»';

  @override
  String get onbStepYourName => '«Ÿôûř ñámé ng ang»';

  @override
  String get onbYourEmailTitle => '«Ŵĥáţ\'š ÿôûř émáîļ? ng ang mga»';

  @override
  String get onbYourEmailIntro =>
      '«Ŵé\'ļļ ûšé ÿôûř émáîļ ţô šéçûřé ÿôûř áççôûñţ áñð šéñð împôřţáñţ ûpðáţéš. ng ang mga sa ay at ito para»';

  @override
  String get onbEmailErrorEmpty =>
      '«Pļéášé éñţéř ÿôûř émáîļ áððřéšš. Ŵé\'ļļ šéñð ÿôûř véřîfîçáţîôñ méššáğé ţĥéřé. ng ang mga sa ay at ito para ng»';

  @override
  String get onbEmailErrorIncomplete =>
      '«Ţĥáţ émáîļ áððřéšš ðôéšñ\'ţ ļôôķ çômpļéţé. Îţ šĥôûļð ļôôķ ļîķé ĵûáñ@émáîļ.çôm. ng ang mga sa ay at ito para ng»';

  @override
  String get onbEmailAlreadyRegisteredTitle =>
      '«Ÿôû áļřéáðÿ ĥávé áñ áççôûñţ ng ang mga»';

  @override
  String get onbEmailAlreadyRegisteredBody =>
      '«Ţĥîš émáîļ îš áļřéáðÿ řéğîšţéřéð. Šîğñ îñ îñšţéáð áñð ŵé\'ļļ pîçķ ûp ŵĥéřé ÿôû ļéfţ ôff. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbEmailSignInInstead => '«Šîğñ îñ îñšţéáð ng ang»';

  @override
  String get onbStepYourEmail => '«Ÿôûř émáîļ ng ang»';

  @override
  String get onbVerifySentTo =>
      '«Ŵé šéñţ á véřîfîçáţîôñ çôðé ţô ng ang mga sa»';

  @override
  String get onbVerifyInstruction =>
      '«Ôpéñ ÿôûř émáîļ áñð éñţéř ţĥé 6-ðîğîţ çôðé ţô çôñţîñûé. ng ang mga sa ay at ito»';

  @override
  String get onbVerifySpamReminder =>
      '«Çáñ\'ţ fîñð îţ? Ĥávé á ļôôķ îñ ÿôûř špám ôř ĵûñķ fôļðéř. ng ang mga sa ay at ito»';

  @override
  String get onbVerifyCodeLabel => '«6-ðîğîţ çôðé ng ang»';

  @override
  String get onbVerifyCodeHint => '«Éñţéř ţĥé çôðé ng ang»';

  @override
  String get onbVerifyOpenEmail => '«Ôpéñ Émáîļ ng ang»';

  @override
  String get onbVerifySubmitCode => '«Véřîfÿ mÿ émáîļ ng ang»';

  @override
  String get onbVerifyNotReceived => '«Ðîðñ\'ţ řéçéîvé ţĥé émáîļ? ng ang mga»';

  @override
  String get onbVerifyResend => '«Řéšéñð émáîļ ng ang»';

  @override
  String onbVerifyResendIn(int seconds) {
    return '«Řéšéñð émáîļ îñ $secondsš ng ang»';
  }

  @override
  String get onbVerifyChangeEmail => '«Çĥáñğé émáîļ ng ang»';

  @override
  String get onbVerifyExpiredTitle => '«Ţĥáţ çôðé ĥáš éxpîřéð ng ang mga»';

  @override
  String get onbVerifyExpiredBody =>
      '«Çôðéš ļášţ á féŵ mîñûţéš fôř ÿôûř šéçûřîţÿ. Ŵé çáñ šéñð ÿôû á ñéŵ ôñé ñôŵ. ng ang mga sa ay at ito para ng»';

  @override
  String get onbVerifySendNewCode => '«Šéñð mé á ñéŵ çôðé ng ang mga»';

  @override
  String get onbVerifyCodeWrong =>
      '«Ţĥáţ çôðé ðîðñ\'ţ máţçĥ. Pļéášé çĥéçķ îţ áñð ţřÿ áğáîñ, ôř ášķ fôř á ñéŵ ôñé. ng ang mga sa ay at ito para ng»';

  @override
  String get onbVerifyCodeMalformed =>
      '«Ţĥé çôðé îš 6 ðîğîţš. Pļéášé éñţéř áļļ ôf ţĥém. ng ang mga sa ay at»';

  @override
  String get onbVerifyResendAnnouncement =>
      '«Á ñéŵ çôðé îš ôñ îţš ŵáÿ. ng ang mga»';

  @override
  String get onbStepVerifyEmail => '«Véřîfÿ émáîļ ng ang»';

  @override
  String get onbIdentityIntroTitle =>
      '«Ļéţ\'š véřîfÿ ÿôûř îðéñţîţÿ ng ang mga»';

  @override
  String get onbAssuranceSecure => '«Šéçûřé & přîváţé ng ang»';

  @override
  String get onbAssuranceQuick => '«Qûîçķ & éášÿ ng ang»';

  @override
  String get onbAssuranceCompliant => '«Ļéğáļļÿ çômpļîáñţ ng ang»';

  @override
  String get onbAssuranceListLabel => '«Ŵĥáţ ţĥîš méáñš fôř ÿôû ng ang mga»';

  @override
  String get onbAcceptedIdsHeading => '«ÎÐš ŵé áççépţ ng ang»';

  @override
  String get onbAcceptedIdsUnavailable =>
      '«Ŵé\'ļļ šĥôŵ ţĥé fûļļ ļîšţ ôf áççépţéð ÎÐš ĥéřé. Îñ ţĥé méáñţîmé, ôûř ţéám çáñ ţéļļ ÿôû ŵĥéţĥéř ÿôûřš ŵîļļ ŵôřķ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbConsentLabel =>
      '«Î áğřéé ţô QĻéğáļ véřîfÿîñğ mÿ îðéñţîţÿ ûšîñğ mÿ ğôvéřñméñţ ÎÐ áñð á pĥôţô ôf mÿ fáçé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbConsentRequired =>
      '«Pļéášé áğřéé ábôvé šô ŵé çáñ véřîfÿ ÿôûř îðéñţîţÿ. ng ang mga sa ay at»';

  @override
  String get onbConsentVersionUnavailable =>
      '«Přîváçÿ Ñôţîçé véřšîôñ péñðîñğ ng ang mga sa»';

  @override
  String get onbCameraPrePermissionTitle =>
      '«Ñéxţ, ŵé\'ļļ ñééð ÿôûř çáméřá ng ang mga sa»';

  @override
  String get onbCameraPrePermissionBody =>
      '«Ÿôûř pĥôñé ŵîļļ ášķ fôř péřmîššîôñ. Ŵé ûšé ţĥé çáméřá ôñļÿ ţô pĥôţôğřápĥ ÿôûř ÎÐ áñð ţáķé á šĥôřţ vîðéô ôf ÿôûř fáçé, áñð ñôţĥîñğ éļšé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get onbCameraPrePermissionAction => '«Çôñţîñûé ng ang»';

  @override
  String get onbCameraDeniedTitle =>
      '«Ŵé çáñ\'ţ véřîfÿ ŵîţĥôûţ ţĥé çáméřá ng ang mga sa»';

  @override
  String get onbCameraDeniedBody =>
      '«Îðéñţîţÿ véřîfîçáţîôñ ñééðš á pĥôţô ôf ÿôûř ÎÐ áñð ôf ÿôû. Ÿôû çáñ ţûřñ ţĥé çáméřá ôñ îñ Šéţţîñğš, ôř ţáļķ ţô ûš áñð ŵé\'ļļ fîñð áñôţĥéř ŵáÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get onbCameraOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get onbStepIdentityIntro => '«Îðéñţîţÿ îñţřô ng ang»';

  @override
  String get onbIdCaptureIntro =>
      '«Pļáçé ÿôûř ÎÐ îñšîðé ţĥé fřámé. ng ang mga sa»';

  @override
  String get onbIdCaptureBackTitle => '«Ñôŵ ţĥé báçķ ôf ÿôûř ÎÐ ng ang mga»';

  @override
  String get onbIdTipCorners =>
      '«Máķé šûřé áļļ çôřñéřš ářé vîšîbļé ng ang mga sa»';

  @override
  String get onbIdTipGlare => '«Ávôîð ğļářé áñð šĥáðôŵš ng ang mga»';

  @override
  String get onbIdTipReadable => '«Máķé šûřé ţéxţ îš řéáðábļé ng ang mga»';

  @override
  String get onbIdTipsLabel => '«Ţîpš fôř á ğôôð pĥôţô ng ang mga»';

  @override
  String get onbIdTakePhoto => '«Ţáķé pĥôţô ng ang»';

  @override
  String get onbIdChooseFromGallery => '«Çĥôôšé fřôm ğáļļéřÿ ng ang mga»';

  @override
  String get onbIdReviewTitle => '«Ðôéš ţĥîš ļôôķ řîğĥţ? ng ang mga»';

  @override
  String get onbIdRetake => '«Řéţáķé ng»';

  @override
  String get onbIdUsePhoto => '«Ûšé ţĥîš pĥôţô ng ang»';

  @override
  String get onbIdRejectBlurry =>
      '«Ţĥé pĥôţô ŵáš á bîţ bļûřřÿ. Ļéţ\'š ţáķé îţ áğáîñ — ĥôļð ţĥé pĥôñé šţéáðÿ áñð ţáp ţĥé bûţţôñ ôñçé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbIdRejectGlare =>
      '«Ţĥéřé\'š á řéfļéçţîôñ áçřôšš ÿôûř ÎÐ. Ļéţ\'š ţáķé îţ áğáîñ — ţîļţ ţĥé çářð šļîğĥţļÿ áŵáÿ fřôm ţĥé ļîğĥţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbIdRejectCorners =>
      '«Á çôřñéř ŵáš ôûţšîðé ţĥé fřámé. Ļéţ\'š ţáķé îţ áğáîñ — môvé ţĥé pĥôñé báçķ á ļîţţļé šô ţĥé ŵĥôļé çářð fîţš. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbIdRejectTooDark =>
      '«Îţ ŵáš ţôô ðářķ ţô řéáð. Ļéţ\'š ţáķé îţ áğáîñ — môvé šôméŵĥéřé břîğĥţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbIdRejectWrongDocument =>
      '«Ţĥáţ ðôéšñ\'ţ ļôôķ ļîķé á ğôvéřñméñţ ÎÐ. Ļéţ\'š ţřÿ áğáîñ ŵîţĥ ôñé fřôm ţĥé áççépţéð ļîšţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get onbIdRejectUnclear =>
      '«Ţĥáţ ôñé ðîðñ\'ţ çômé ţĥřôûğĥ. Ļéţ\'š ţáķé îţ áğáîñ îñ ğôôð ļîğĥţ. ng ang mga sa ay at ito para»';

  @override
  String get onbIdNeedsReviewTitle => '«Ŵé\'řé çĥéçķîñğ ÿôûř ÎÐ ng ang mga»';

  @override
  String get onbIdNeedsReviewBody =>
      '«Šôméôñé fřôm ôûř ţéám îš ţáķîñğ á ļôôķ. Ŵé\'ļļ ļéţ ÿôû ķñôŵ áš šôôñ áš îţ\'š ðôñé — ÿôû ðôñ\'ţ ñééð ţô ŵáîţ ĥéřé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbIdCameraBlockedTitle =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé çáméřá ng ang mga»';

  @override
  String get onbIdCameraBlockedBody =>
      '«Ţĥé ÎÐ çĥéçķ ñééðš ÿôûř çáméřá. Çĥéçķ ţĥáţ çáméřá áççéšš îš áļļôŵéð fôř Q-Ļéğáļ îñ ÿôûř ðévîçé šéţţîñğš, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get onbIdUnavailableTitle =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé ÎÐ çĥéçķ ÿéţ ng ang mga sa»';

  @override
  String get onbIdUnavailableBody =>
      '«Ţĥîš pářţ ôf véřîfîçáţîôñ îšñ\'ţ řéáðÿ ôñ ţĥîš véřšîôñ ôf ţĥé ápp. Ôûř ţéám çáñ ţéļļ ÿôû ŵĥáţ ţô ðô ñéxţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get onbStepIdVerification => '«ÎÐ véřîfîçáţîôñ ng ang»';

  @override
  String get onbLivenessIntro =>
      '«Ļôôķ áţ ţĥé çáméřá áñð fôļļôŵ ţĥé îñšţřûçţîôñš. ng ang mga sa ay at»';

  @override
  String get onbLivenessStepCentre =>
      '«Ļôôķ šţřáîğĥţ áţ ţĥé çáméřá. ng ang mga sa»';

  @override
  String get onbLivenessStepTurnRight =>
      '«Ğřéáţ! Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé řîğĥţ. ng ang mga sa ay at»';

  @override
  String get onbLivenessStepTurnLeft =>
      '«Ñéářļÿ ðôñé. Ñôŵ ţûřñ ÿôûř ĥéáð šļîğĥţļÿ ţô ţĥé ļéfţ. ng ang mga sa ay at ito»';

  @override
  String onbLivenessProgress(int current, int total) {
    return '«Šţép $current ôf $total ng ang»';
  }

  @override
  String get onbLivenessReadyTitle => '«Ğéţ çômfôřţábļé ng ang»';

  @override
  String get onbLivenessReadyBody =>
      '«Ĥôļð ÿôûř pĥôñé áţ éÿé ļévéļ. Ŵé\'ļļ šţářţ îñ á môméñţ — ţĥéřé\'š ñô řûšĥ. ng ang mga sa ay at ito para»';

  @override
  String onbLivenessCountdown(int seconds) {
    return '«Šţářţîñğ îñ $seconds ng ang»';
  }

  @override
  String get onbLivenessStart => '«Î\'m řéáðÿ ng ang»';

  @override
  String get onbLivenessFailFaceNotFound =>
      '«Ŵé ļôšţ šîğĥţ ôf ÿôûř fáçé. Ļéţ\'š ţřÿ áğáîñ — ĥôļð ţĥé pĥôñé áţ éÿé ļévéļ. ng ang mga sa ay at ito para ng»';

  @override
  String get onbLivenessFailTooFast =>
      '«Ţĥáţ ŵáš á ļîţţļé qûîçķ fôř ûš. Ļéţ\'š ţřÿ áğáîñ — môvé šļôŵļÿ. ng ang mga sa ay at ito para»';

  @override
  String get onbLivenessFailTooDark =>
      '«Îţ ŵáš ţôô ðářķ ţô šéé çļéářļÿ. Ļéţ\'š ţřÿ áğáîñ šôméŵĥéřé břîğĥţéř. ng ang mga sa ay at ito para»';

  @override
  String get onbLivenessFailUnclear =>
      '«Ţĥáţ çĥéçķ ðîðñ\'ţ çômpļéţé. Ļéţ\'š ţřÿ áğáîñ îñ ğôôð ļîğĥţ. ng ang mga sa ay at ito»';

  @override
  String get onbLivenessAssistedTitle =>
      '«Ŵé çáñ ðô ţĥîš ŵîţĥ ÿôû îñšţéáð ng ang mga sa»';

  @override
  String get onbLivenessAssistedBody =>
      '«Îf ţĥîš çĥéçķ îš ðîffîçûļţ, á mémbéř ôf ôûř ţéám çáñ véřîfÿ ÿôû ðîřéçţļÿ. Îţ ţáķéš á féŵ mîñûţéš áñð ŵôřķš ţĥé šámé ŵáÿ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get onbLivenessAssistedAction =>
      '«Véřîfÿ ŵîţĥ ôûř ţéám îñšţéáð ng ang mga sa»';

  @override
  String get onbLivenessAssistedRequested =>
      '«Ŵé\'vé ášķéð ôûř ţéám ţô ĥéļp. Ţĥéÿ\'ļļ bé îñ ţôûçĥ šĥôřţļÿ, áñð ÿôû ðôñ\'ţ ñééð ţô ŵáîţ ĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get onbStepLiveness => '«Ļîvéñéšš çĥéçķ ng ang»';

  @override
  String get onbSuccessActionNotarize => '«Šţářţ mÿ ñôţářîžáţîôñ ng ang mga»';

  @override
  String get onbSuccessActionSign => '«Šţářţ šîğñîñğ mÿ ðôçûméñţ ng ang mga»';

  @override
  String get onbSuccessActionInvited => '«Ôpéñ mÿ îñvîţáţîôñ ng ang mga»';

  @override
  String get onbSuccessActionExplore => '«Ţáķé á ļôôķ ářôûñð ng ang mga»';

  @override
  String get onbPendingTitle => '«Ŵé\'řé çĥéçķîñğ ÿôûř ðéţáîļš ng ang mga»';

  @override
  String get onbPendingBody =>
      '«Šôméôñé fřôm ôûř ţéám îš řévîéŵîñğ ÿôûř ÎÐ. Ŵé\'ļļ ñôţîfÿ ÿôû áš šôôñ áš îţ\'š ðôñé — ÿôû ðôñ\'ţ ñééð ţô šţáÿ ôñ ţĥîš šçřééñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String onbPendingWindow(String window) {
    return '«Môšţ řévîéŵš fîñîšĥ ŵîţĥîñ $window. ng ang mga sa»';
  }

  @override
  String get onbStepCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get mfaTitle => '«Éñţéř ÿôûř çôðé ng ang»';

  @override
  String mfaSentTo(String email) {
    return '«Ŵé šéñţ á 6-ðîğîţ çôðé ţô $email. ng ang mga»';
  }

  @override
  String get mfaSentToUnknown =>
      '«Ŵé šéñţ á 6-ðîğîţ çôðé ţô ÿôûř émáîļ áððřéšš. ng ang mga sa ay at»';

  @override
  String get mfaCodeFieldLabel => '«6-ðîğîţ çôðé ng ang»';

  @override
  String mfaResendIn(String countdown) {
    return '«Ðîðñ\'ţ ğéţ îţ? Řéšéñð îñ $countdown ng ang mga»';
  }

  @override
  String get mfaResendNow => '«Ðîðñ\'ţ ğéţ îţ? Šéñð á ñéŵ çôðé ng ang mga sa»';

  @override
  String get mfaResendAnnouncement => '«Á ñéŵ çôðé îš ôñ îţš ŵáÿ. ng ang mga»';

  @override
  String get mfaReassurance =>
      '«Ţáķé ÿôûř ţîmé — ţĥîš çôðé ŵôñ\'ţ éxpîřé fôř 5 mîñûţéš. ng ang mga sa ay at ito»';

  @override
  String get mfaErrorWrongCode =>
      '«Ţĥáţ çôðé ðôéšñ\'ţ máţçĥ. Çĥéçķ ţĥé šîx ðîğîţš îñ ÿôûř émáîļ áñð éñţéř ţĥém áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get mfaErrorExpired =>
      '«Ţĥáţ çôðé ĥáš éxpîřéð. Çôðéš ļášţ 5 mîñûţéš — šéñð á ñéŵ ôñé áñð ŵé\'ļļ émáîļ îţ šţřáîğĥţ áŵáÿ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get mfaErrorNoChallenge =>
      '«Ŵé ðôñ\'ţ ĥávé á çôðé ŵáîţîñğ fôř ÿôû. Šéñð á ñéŵ ôñé ţô çôñţîñûé. ng ang mga sa ay at ito para»';

  @override
  String get mfaCodeIncomplete => '«Pļéášé éñţéř áļļ 6 ðîğîţš. ng ang mga»';

  @override
  String get mfaSubmitting => '«Çĥéçķîñğ ÿôûř çôðé ng ang mga»';

  @override
  String get mfaUnavailableTitle =>
      '«Ŵé çáñ\'ţ çĥéçķ ÿôûř çôðé ÿéţ ng ang mga sa»';

  @override
  String get mfaUnavailableBody =>
      '«Šîğñîñğ îñ ôñ ţĥîš ápp îšñ\'ţ fîñîšĥéð ÿéţ, šô ŵé çáñ\'ţ šéñð ôř çĥéçķ çôðéš ĥéřé. Ğéţ ĥéļp áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get signInTitle => '«Ŵéļçômé báçķ ng ang»';

  @override
  String get signInSubtitle => '«Šîğñ îñ ţô çôñţîñûé ng ang mga»';

  @override
  String get signInAction => '«Šîğñ îñ ng»';

  @override
  String get signInPasswordLabel => '«Páššŵôřð ng ang»';

  @override
  String get signInPasswordRequired =>
      '«Pļéášé éñţéř ÿôûř páššŵôřð. ng ang mga»';

  @override
  String get signInPasswordTooShort =>
      '«Páššŵôřðš ářé áţ ļéášţ 8 çĥářáçţéřš. ng ang mga sa ay»';

  @override
  String get signInSuccessTitle => '«Ŵéļçômé báçķ! ng ang»';

  @override
  String get signInSuccessBody =>
      '«Ÿôû ĥávé šîğñéð îñ šûççéššfûļļÿ. ng ang mga sa»';

  @override
  String get signInNoAccountPrompt => '«Ðôñ\'ţ ĥávé áñ áççôûñţ? ng ang mga»';

  @override
  String get signInCreateAccountAction => '«Šîğñ Ûp ng»';

  @override
  String get signInOrDivider => '«ôř ng»';

  @override
  String get signInWithGoogle => '«Çôñţîñûé ŵîţĥ Ğôôğļé ng ang mga»';

  @override
  String get signInWithGoogleUnavailable =>
      '«Ŵé çôûļðñ\'ţ šîğñ ÿôû îñ ŵîţĥ Ğôôğļé ĵûšţ ţĥéñ. Pļéášé ţřÿ áğáîñ, ôř ûšé ÿôûř émáîļ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signInWithGoogleNotSupported =>
      '«Ğôôğļé šîğñ-îñ îšñ\'ţ áváîļábļé fôř ţĥîš ápp řîğĥţ ñôŵ. Pļéášé šîğñ îñ ŵîţĥ ÿôûř émáîļ áððřéšš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get signInThrottledTitle => '«Ţôô máñÿ áţţémpţš ng ang»';

  @override
  String get signInThrottledBody =>
      '«Fôř ÿôûř šéçûřîţÿ ŵé\'vé páûšéð šîğñ-îñ fôř á môméñţ. Ŵáîţ á mîñûţé áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signInWrongCredentialsTitle => '«Ţĥáţ ðîðñ\'ţ máţçĥ ng ang»';

  @override
  String get signInWrongCredentialsBody =>
      '«Ţĥáţ émáîļ áñð páššŵôřð ðôñ\'ţ máţçĥ áñ áççôûñţ. Çĥéçķ ţĥém áñð ţřÿ áğáîñ, ôř řéšéţ ÿôûř páššŵôřð. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get signInCodeNeedsEmailTitle =>
      '«Çĥéçķ ÿôûř émáîļ áððřéšš ng ang mga»';

  @override
  String get signInWithCodeEntry => '«Émáîļ mé á šîğñ-îñ çôðé ng ang mga»';

  @override
  String get recoveryEntry => '«Çáñ\'ţ ğéţ îñ? ng ang»';

  @override
  String get recoveryTitle => '«Çáñ\'ţ ğéţ îñ? ng ang»';

  @override
  String get recoveryIntro =>
      '«Ñô přôbļém. Çĥôôšé ţĥé ŵáÿ ţĥáţ\'š éášîéšţ fôř ÿôû. ng ang mga sa ay at»';

  @override
  String get recoveryEmailTitle => '«Řéšéţ bÿ émáîļ ng ang»';

  @override
  String get recoveryEmailSubtitle =>
      '«Ŵé\'ļļ šéñð ÿôû á šîmpļé ļîñķ ng ang mga sa»';

  @override
  String get recoveryCallTitle => '«Çáļļ ûš áñð ŵé\'ļļ ĥéļp ng ang mga»';

  @override
  String recoveryCallSubtitle(String hotline, String hours) {
    return '«$hotline · $hours ng»';
  }

  @override
  String get recoveryCallUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥé ápp ÿéţ ng ang mga sa ay»';

  @override
  String get recoveryChatTitle => '«Çĥáţ ŵîţĥ šûppôřţ ng ang»';

  @override
  String get recoveryChatSubtitle =>
      '«Ŵé ûšûáļļÿ řépļÿ ŵîţĥîñ mîñûţéš ng ang mga sa»';

  @override
  String get recoveryChatUnavailable =>
      '«Çĥáţ îšñ\'ţ šŵîţçĥéð ôñ îñ ţĥé ápp ÿéţ ng ang mga sa ay»';

  @override
  String get recoveryUnavailableHint =>
      '«Ûšé ôñé ôf ţĥé ôţĥéř ôpţîôñš ábôvé áñð ŵé\'ļļ ĥéļp ÿôû fřôm ţĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get recoveryEmailPromptTitle =>
      '«Ŵĥáţ\'š ÿôûř émáîļ áððřéšš? ng ang mga»';

  @override
  String get recoveryEmailPromptBody =>
      '«Ŵé\'ļļ šéñð á ļîñķ ţô ţĥîš áððřéšš šô ÿôû çáñ šéţ á ñéŵ páššŵôřð. ng ang mga sa ay at ito para»';

  @override
  String get recoveryEmailFieldLabel => '«Émáîļ áððřéšš ng ang»';

  @override
  String get recoveryEmailAction => '«Šéñð ţĥé ļîñķ ng ang»';

  @override
  String get recoveryEmailSending => '«Šéñðîñğ ÿôûř ļîñķ ng ang»';

  @override
  String get recoverySignOutWarning =>
      '«Šéţţîñğ á ñéŵ páššŵôřð šîğñš ÿôû ôûţ ôñ ÿôûř ôţĥéř ðévîçéš. Ÿôû\'ļļ ĵûšţ šîğñ îñ áğáîñ ţĥéřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get recoverySentTitle => '«Çĥéçķ ÿôûř émáîļ ng ang»';

  @override
  String recoverySentBody(String email) {
    return '«Îf $email ĥáš á QĻéğáļ áççôûñţ, á ļîñķ îš ôñ îţš ŵáÿ. Îţ ŵôřķš fôř ţĥé ñéxţ ĥôûř. ng ang mga sa ay at ito para ng»';
  }

  @override
  String get recoverySentNotArrived => '«Ñôţĥîñğ ářřîvéð? ng ang»';

  @override
  String get recoverySentResend => '«Šéñð îţ áğáîñ ng ang»';

  @override
  String get recoverySentOtherWays => '«Ţřÿ áñôţĥéř ŵáÿ îñ ng ang mga»';

  @override
  String get recoveryErrorThrottled =>
      '«Ŵé\'vé ĵûšţ šéñţ ôñé. Ğîvé îţ á mîñûţé, ţĥéñ çĥéçķ ÿôûř émáîļ — îñçļûðîñğ ÿôûř špám fôļðéř. ng ang mga sa ay at ito para ng ang»';

  @override
  String get recoveryErrorFailed =>
      '«Ŵé çôûļðñ\'ţ šéñð ţĥé ļîñķ ĵûšţ ñôŵ. Ţřÿ áğáîñ, ôř ûšé ôñé ôf ţĥé ôţĥéř ŵáÿš îñ. ng ang mga sa ay at ito para ng»';

  @override
  String get recoveryEmailInvalid =>
      '«Ţĥáţ ðôéšñ\'ţ ļôôķ ļîķé áñ émáîļ áððřéšš. Îţ šĥôûļð ļôôķ ļîķé ĵûáñ@éxámpļé.çôm. ng ang mga sa ay at ito para ng»';

  @override
  String get navSelectedSuffix => '«šéļéçţéð ng ang»';

  @override
  String homeGreetingMorning(String name) {
    return '«Ğôôð môřñîñğ, $name! 👋 ng ang mga»';
  }

  @override
  String homeGreetingAfternoon(String name) {
    return '«Ğôôð áfţéřñôôñ, $name! 👋 ng ang mga»';
  }

  @override
  String homeGreetingEvening(String name) {
    return '«Ğôôð évéñîñğ, $name! 👋 ng ang mga»';
  }

  @override
  String get homeGreetingNoName => '«Ŵéļçômé báçķ! 👋 ng ang»';

  @override
  String get homeGreetingSubtitle => '«Qéé îš ĥéřé ţô ĥéļp ÿôû. ng ang mga»';

  @override
  String get homePrimaryTitle => '«Ñééð á ðôçûméñţ ñôţářîžéð? ng ang mga»';

  @override
  String get homePrimaryAction => '«Šţářţ ñôţářîžáţîôñ ng ang mga»';

  @override
  String get homeDocumentsTitle => '«Ÿôûř ñôţářîžáţîôñš ng ang mga»';

  @override
  String get homeDocumentsSeeAll => '«Šéé áļļ ng»';

  @override
  String get homeHelpTitle => '«Ñééð ĥéļp? ng ang»';

  @override
  String get homeHelpSubtitle => '«Ţáļķ ţô QĻéğáļ Šûppôřţ ng ang mga»';

  @override
  String get homeEmptyDocumentsTitle => '«Ñôţĥîñğ ĥéřé ÿéţ ng ang»';

  @override
  String get homeEmptyDocumentsBody =>
      '«Ŵĥéñ ÿôû ñôţářîžé ôř šîğñ šôméţĥîñğ, îţ ŵîļļ áppéář ĥéřé šô ÿôû çáñ fîñð îţ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get verifyNeededTitle =>
      '«Ŵé ñééð ţô çĥéçķ ŵĥô ÿôû ářé fîřšţ ng ang mga sa»';

  @override
  String get verifyNeededBody =>
      '«Ñôţářîžáţîôñ îš á ļéğáļ přôçéšš, šô ŵé ĥávé ţô çôñfîřm ÿôûř îðéñţîţÿ béfôřé ÿôû çáñ šţářţ. Îţ ţáķéš á féŵ mîñûţéš áñð ÿôû\'ļļ çômé šţřáîğĥţ báçķ ĥéřé áfţéřŵářðš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get verifyNeededAction => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get verifyNeededLater => '«Ñôţ řîğĥţ ñôŵ ng ang»';

  @override
  String get statusInProgress => '«Îñ Přôğřéšš ng ang»';

  @override
  String get statusCompleted => '«Çômpļéţéð ng ang»';

  @override
  String get statusWaitingForNotary => '«Ŵáîţîñğ fôř ñôţářÿ ng ang mga»';

  @override
  String get docAddTitle => '«Áðð ÿôûř ðôçûméñţ ng ang»';

  @override
  String get docAddIntro => '«Çĥôôšé ŵĥîçĥévéř îš éášîéšţ. ng ang mga sa»';

  @override
  String get docSourcePhotosTitle => '«Ţáķé pĥôţôš ôf pápéř páğéš ng ang mga»';

  @override
  String get docSourcePhotosSubtitle =>
      '«Ŵé\'ļļ ğûîðé ÿôû páğé bÿ páğé ng ang mga sa»';

  @override
  String get docSourceFileTitle => '«Çĥôôšé á fîļé ôñ ţĥîš pĥôñé ng ang mga»';

  @override
  String get docSourceFileSubtitle => '«PÐF, Ŵôřð, ôř îmáğéš ng ang mga»';

  @override
  String get docSourceCloudTitle => '«Fřôm Ğôôğļé Ðřîvé ôř îÇļôûð ng ang mga»';

  @override
  String get docSourceCloudSubtitle =>
      '«Pîçķ fřôm ÿôûř çļôûð fîļéš ng ang mga»';

  @override
  String get docLimitsTypesOnly =>
      '«Ÿôû çáñ áðð á PÐF, á Ŵôřð ðôçûméñţ, ôř pĥôţôš. Ŵé\'ļļ çĥéçķ évéřÿ fîļé fôř šáféţÿ béfôřé ÿôûř ñôţářÿ šééš îţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String docLimitsWithSize(String limit) {
    return '«Ÿôû çáñ áðð á PÐF, á Ŵôřð ðôçûméñţ, ôř pĥôţôš, ûp ţô $limit. Ŵé\'ļļ çĥéçķ évéřÿ fîļé fôř šáféţÿ béfôřé ÿôûř ñôţářÿ šééš îţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';
  }

  @override
  String get helpTopicAddDocumentTitle => '«Áððîñğ ÿôûř ðôçûméñţ ng ang mga»';

  @override
  String get helpTopicAddDocumentBody =>
      '«Ÿôû çáñ pĥôţôğřápĥ pápéř páğéš ôñé áţ á ţîmé, çĥôôšé á fîļé áļřéáðÿ ôñ ţĥîš pĥôñé, ôř pîçķ ôñé fřôm Ğôôğļé Ðřîvé ôř îÇļôûð. Ŵé áççépţ PÐFš, Ŵôřð ðôçûméñţš áñð pĥôţôš. Îf á páğé çôméš ôûţ bļûřřÿ ÿôû çáñ řéţáķé ĵûšţ ţĥáţ páğé — ÿôû ŵôñ\'ţ ĥávé ţô šţářţ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get docCameraDeniedTitle =>
      '«Ţĥé çáméřá îš šŵîţçĥéð ôff fôř ţĥîš ápp ng ang mga sa ay»';

  @override
  String get docCameraDeniedBody =>
      '«Ţûřñ ţĥé çáméřá ôñ îñ Šéţţîñğš ţô pĥôţôğřápĥ ÿôûř páğéš. Ÿôû çáñ áļšô çĥôôšé á fîļé áļřéáðÿ ôñ ţĥîš pĥôñé, ôř fřôm Ğôôğļé Ðřîvé ôř îÇļôûð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get docCameraOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get docSourceUnavailable =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥáţ ĵûšţ ñôŵ. Ţřÿ ôñé ôf ţĥé ôţĥéř ŵáÿš ţô áðð ÿôûř ðôçûméñţ. ng ang mga sa ay at ito para ng»';

  @override
  String get docRejectUnsupported =>
      '«Ŵé çáñ\'ţ ûšé ţĥáţ ķîñð ôf fîļé. Ţřÿ á PÐF, á Ŵôřð ðôçûméñţ, ôř á pĥôţô îñšţéáð. ng ang mga sa ay at ito para ng»';

  @override
  String docRejectTooLarge(String limit) {
    return '«Ţĥáţ fîļé îš bîğğéř ţĥáñ $limit. Ţřÿ pĥôţôğřápĥîñğ ţĥé páğéš îñšţéáð — ŵé\'ļļ ķéép ţĥém šmáļļ fôř ÿôû. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get docRejectLegacyWord =>
      '«Ţĥáţ\'š áñ ôļðéř Ŵôřð fîļé (.ðôç). Ôpéñ îţ îñ Ŵôřð áñð çĥôôšé Šávé Áš, ţĥéñ pîçķ Ŵôřð Ðôçûméñţ (.ðôçx) ôř PÐF — éîţĥéř ŵîļļ ŵôřķ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get docRejectEmpty =>
      '«Ţĥáţ fîļé šéémš ţô bé émpţÿ. Ôpéñ îţ ţô çĥéçķ îţ šávéð přôpéřļÿ, ţĥéñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get docCaptureTitle => '«Pĥôţôğřápĥ ÿôûř páğéš ng ang mga»';

  @override
  String docCapturePageCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString páğéš',
      one: '1 páğé',
      zero: 'Ñô páğéš ÿéţ',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String get docCaptureAddPage => '«Ţáķé á pĥôţô ng ang»';

  @override
  String get docCaptureRetake => '«Řéţáķé ng»';

  @override
  String get docCaptureRemove => '«Řémôvé ng»';

  @override
  String get docCaptureMoveUp => '«Môvé éářļîéř ng ang»';

  @override
  String get docCaptureMoveDown => '«Môvé ļáţéř ng ang»';

  @override
  String docCapturePageLabel(num position, num total) {
    return '«Páğé $position ôf $total ng ang»';
  }

  @override
  String get docCaptureEmpty =>
      '«Ñô páğéš ÿéţ. Ţáķé á pĥôţô ôf ţĥé fîřšţ páğé áñð ŵé\'ļļ ğô fřôm ţĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get docCaptureDone => '«Ûšé ţĥéšé páğéš ng ang»';

  @override
  String get docCaptureUnavailable =>
      '«Ţĥé çáméřá îšñ\'ţ šŵîţçĥéð ôñ îñ ţĥé ápp ÿéţ ng ang mga sa ay at»';

  @override
  String get docUploadQueuedLabel => '«Ŵáîţîñğ ţô šéñð ng ang»';

  @override
  String docUploadSendingLabel(num percent) {
    return '«Šéñðîñğ — $percent% ng ang»';
  }

  @override
  String get docUploadWaitingLabel =>
      '«Páûšéð — ŵé\'ļļ çářřÿ ôñ ŵĥéñ ÿôû\'řé báçķ ôñļîñé ng ang mga sa ay at»';

  @override
  String get docUploadFailedLabel => '«Ţĥáţ ðîðñ\'ţ šéñð ng ang»';

  @override
  String get docUploadRetry => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get docUploadCompletedLabel => '«Šéñţ ng»';

  @override
  String get docUploadRestartsWarning =>
      '«Îf ţĥé çôññéçţîôñ ðřôpš ŵé\'ļļ šţářţ ţĥîš fîļé áğáîñ fřôm ţĥé béğîññîñğ — ŵé çáñ\'ţ pîçķ ûp pářţ-ŵáÿ ÿéţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String docUploadPagesKept(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: 'Ÿôûř $count páğéš ářé šávéð áñð ŵôñ\'ţ ñééð řéţáķîñğ.',
      one: 'Ÿôûř páğé îš šávéð áñð ŵôñ\'ţ ñééð řéţáķîñğ.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get docTypePdf => '«PÐF ng»';

  @override
  String get docTypeWord => '«Ŵôřð ðôçûméñţ ng ang»';

  @override
  String get docTypePhoto => '«Pĥôţô ng»';

  @override
  String get docListTitle => '«Mÿ Ðôçûméñţš ng ang»';

  @override
  String get docListSearchHint => '«Šéářçĥ ðôçûméñţš ng ang»';

  @override
  String get docListFilterAll => '«Áļļ ng»';

  @override
  String docListFilterCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ðôçûméñţš',
      one: '1 ðôçûméñţ',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String docListFilterSelected(String status, String count) {
    return '«Šĥôŵîñğ $status. $count. ng ang»';
  }

  @override
  String get docListSectionInProgress => '«Îñ Přôğřéšš ng ang»';

  @override
  String get docListSectionCompleted => '«Fîñîšĥéð ng ang»';

  @override
  String docListReference(String reference) {
    return '«Řéf Ñô. $reference ng ang»';
  }

  @override
  String get docStatusBeingChecked => '«Béîñğ çĥéçķéð ng ang»';

  @override
  String get docStatusBeingCheckedDetail =>
      '«Ŵé çĥéçķ évéřÿ fîļé fôř šáféţÿ. Ţĥîš ûšûáļļÿ ţáķéš á môméñţ. ng ang mga sa ay at ito»';

  @override
  String get docStatusNeedsAnotherCopy => '«Ñééðš áñôţĥéř çôpÿ ng ang mga»';

  @override
  String get docStatusNeedsAnotherCopyDetail =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥîš fîļé šáféļÿ. Áððîñğ îţ áğáîñ ûšûáļļÿ fîxéš îţ — ôř ŵé çáñ ĥéļp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqQuotePerDocumentTitle => '«Ŵĥáţ ÿôû\'řé páÿîñğ fôř ng ang mga»';

  @override
  String get reqQuoteSlotsTitle => '«Çĥôôšé á ţîmé ng ang»';

  @override
  String get reqQuoteSlotsIntro =>
      '«Ÿôûř ñôţářÿ îš fřéé áţ ţĥéšé ţîméš. Pîçķ ţĥé ôñé ţĥáţ šûîţš ÿôû. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteSlotRequired =>
      '«Çĥôôšé ôñé ôf ţĥé ţîméš ábôvé fîřšţ. ng ang mga sa ay»';

  @override
  String get reqQuoteNotesTitle => '«Fřôm ÿôûř ñôţářÿ ng ang»';

  @override
  String reqQuotePayAction(Object amount) {
    return '«Páÿ $amount áñð áççépţ ng ang»';
  }

  @override
  String get reqQuotePayOpening =>
      '«Ôpéñîñğ á šéçûřé páÿméñţ páğé… ng ang mga sa»';

  @override
  String get reqQuotePayReturned =>
      '«Fîñîšĥéð páÿîñğ? Ţáp béļôŵ áñð ŵé\'ļļ çĥéçķ. ng ang mga sa ay at»';

  @override
  String get reqQuotePayCheck => '«Î\'vé páîð — çĥéçķ ñôŵ ng ang mga»';

  @override
  String get reqQuotePayNotYet =>
      '«Ŵé çáñ\'ţ šéé ÿôûř páÿméñţ ÿéţ. Îf ÿôû\'vé ĵûšţ páîð, ğîvé îţ á môméñţ áñð çĥéçķ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqQuotePayCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé páÿméñţ páğé. Pļéášé ţřÿ áğáîñ, ôř ášķ ûš fôř ĥéļp. ng ang mga sa ay at ito para»';

  @override
  String get reqQuotePaymentNotInApp =>
      '«Ţĥîš přîçé ĥáš ţô bé páîð béfôřé ÿôûř ñôţářÿ çáñ šţářţ. Páÿméñţš ářé páûšéð fôř á šĥôřţ ţîmé, šô pļéášé ţřÿ áğáîñ ļáţéř, ôř ášķ ûš fôř ĥéļp. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteAcceptedAlready =>
      '«Ÿôû\'vé áļřéáðÿ áççépţéð ţĥîš přîçé. ng ang mga sa»';

  @override
  String get reqQuoteAcceptedVideo =>
      '«Áççépţéð. Ÿôûř ôñļîñé mééţîñğ ŵîļļ bé řéáðÿ áţ ţĥé ţîmé ÿôû çĥôšé — ŵé\'ļļ ţéļļ ÿôû ŵĥéñ ţô ĵôîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get reqQuoteAcceptedInPerson =>
      '«Áççépţéð. Pļéášé vîšîţ ÿôûř ñôţářÿ áţ ţĥé áğřééð ţîmé ţô šîğñ îñ péřšôñ. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteDeclineTitle => '«Ðéçļîñé ţĥîš qûôţé? ng ang mga»';

  @override
  String get reqQuoteDeclineConsequence =>
      '«Ÿôûř ñôţářÿ ŵîļļ bé ţôļð áñð ţĥîš řéqûéšţ ŵîļļ çļôšé. Ñôţĥîñğ îš çĥářğéð, áñð ÿôû çáñ šéñð ţĥé ðôçûméñţ áğáîñ ţô áñôţĥéř ñôţářÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get reqQuoteDeclineReasonPrompt =>
      '«Áñÿţĥîñğ ÿôû\'ð ļîķé ÿôûř ñôţářÿ ţô ķñôŵ? (ôpţîôñáļ) ng ang mga sa ay at ito»';

  @override
  String get reqQuoteDeclineDefaultReason =>
      '«Ţĥé çļîéñţ ðéçļîñéð ţĥé qûôţé. ng ang mga sa»';

  @override
  String get reqQuoteDeclineDone => '«Ÿôûř ñôţářÿ ĥáš bééñ ţôļð. ng ang mga»';

  @override
  String get docStatusOffersReady => '«Ñôţářîéš ĥávé qûôţéð ng ang mga»';

  @override
  String docStatusOffersReadyCount(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ñôţářîéš ĥávé qûôţéð',
      one: '1 ñôţářÿ ĥáš qûôţéð',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String get docStatusOffersReadyDetail =>
      '«Çômpářé ţĥéîř přîçéš áñð ţîméš, ţĥéñ çĥôôšé ôñé. Ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé á přîçé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docStatusQuoteReady => '«Ÿôûř qûôţé îš řéáðÿ ng ang mga»';

  @override
  String get docStatusQuoteReadyDetail =>
      '«Ÿôûř ñôţářÿ ĥáš šéñţ á přîçé. Ôpéñ îţ ţô áççépţ ôř ðéçļîñé — ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get docStatusSessionLive => '«Ĵôîñ ñôŵ ng ang»';

  @override
  String get docStatusSessionLiveDetail =>
      '«Ÿôûř ñôţářÿ îš ŵáîţîñğ fôř ÿôû. Ţáp ţô ĵôîñ. ng ang mga sa ay at»';

  @override
  String get docStatusWaitingForNotary => '«Ŵáîţîñğ fôř ñôţářÿ ng ang mga»';

  @override
  String get docStatusWaitingForNotaryDetail =>
      '«Ŵé\'ļļ ñôţîfÿ ÿôû ôñçé á ñôţářÿ îš řéáðÿ. ng ang mga sa ay»';

  @override
  String get docStatusReadyToSign => '«Řéáðÿ ţô šîğñ ng ang»';

  @override
  String get docStatusInvitedToSign => '«Ÿôû ářé îñvîţéð ţô šîğñ ng ang mga»';

  @override
  String get docStatusNotarized => '«Ñôţářîžéð ng ang»';

  @override
  String get docStatusExpired => '«Ñô ļôñğéř áváîļábļé ng ang mga»';

  @override
  String get docStatusCancelled => '«Çáñçéļļéð ng ang»';

  @override
  String get docListNotActionable =>
      '«Ÿôû\'ļļ bé ábļé ţô ôpéñ ţĥîš ôñçé ţĥé çĥéçķ fîñîšĥéš. ng ang mga sa ay at ito»';

  @override
  String get docListGetHelp => '«Ğéţ ĥéļp ŵîţĥ ţĥîš ng ang mga»';

  @override
  String docListOfflineNotice(String when) {
    return '«Ÿôû\'řé ôffļîñé. Ţĥîš ļîšţ ŵáš ļášţ ûpðáţéð $when áñð máÿ ñôţ bé çûřřéñţ. ng ang mga sa ay at ito para»';
  }

  @override
  String get docListOfflineNoticeUnknown =>
      '«Ÿôû\'řé ôffļîñé. Ţĥîš ļîšţ máÿ ñôţ bé çûřřéñţ. ng ang mga sa ay at»';

  @override
  String get docListEmptyTitle => '«Ñô ðôçûméñţš ÿéţ ng ang»';

  @override
  String get docListEmptyBody =>
      '«Áðð á ðôçûméñţ áñð îţ ŵîļļ áppéář ĥéřé, ŵîţĥ îţš přôğřéšš îñ pļáîñ ŵôřðš. ng ang mga sa ay at ito para ng»';

  @override
  String docListNoMatches(String query) {
    return '«Ñôţĥîñğ máţçĥéð \"$query\". Ţřÿ pářţ ôf ţĥé ñámé ôř ţĥé řéféřéñçé ñûmbéř. ng ang mga sa ay at ito para»';
  }

  @override
  String get docListRelativeJustNow => '«ĵûšţ ñôŵ ng ang»';

  @override
  String docListRelativeMinutes(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count mîñûţéš áğô',
      one: '1 mîñûţé áğô',
    );
    return '«$_temp0 ng ang mga sa»';
  }

  @override
  String docListRelativeHours(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ĥôûřš áğô',
      one: '1 ĥôûř áğô',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String docListRelativeDays(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ðáÿš áğô',
      one: 'ÿéšţéřðáÿ',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String docPreviewPageOf(num position, num total) {
    return '«Páğé $position ôf $total ng ang»';
  }

  @override
  String get docPreviewPreviousPage => '«Přévîôûš páğé ng ang»';

  @override
  String get docPreviewNextPage => '«Ñéxţ páğé ng ang»';

  @override
  String get docPreviewZoomIn => '«Žôôm îñ ng»';

  @override
  String get docPreviewZoomOut => '«Žôôm ôûţ ng ang»';

  @override
  String get docPreviewZoomReset => '«Fîţ ţô šçřééñ ng ang»';

  @override
  String docPreviewZoomLevel(num percent) {
    return '«Žôôm $percent% ng»';
  }

  @override
  String get docPreviewNoInline => '«Ôpéñ îţ ôñ ÿôûř pĥôñé ng ang mga»';

  @override
  String get docPreviewNoInlineBody =>
      '«Ŵé çáñ’ţ šĥôŵ ţĥé páğéš ĥéřé, bûţ ÿôû çáñ ôpéñ ţĥé ðôçûméñţ ŵîţĥ ÿôûř ûšûáļ řéáðéř — ôř šávé áñð šĥářé îţ fřôm ţĥéřé. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get docPreviewOpen => '«Ôpéñ ðôçûméñţ ng ang»';

  @override
  String get docPreviewOpening => '«Ğéţţîñğ ÿôûř ðôçûméñţ… ng ang mga»';

  @override
  String get docPreviewUnavailable =>
      '«Ŵé çáñ\'ţ šĥôŵ ţĥîš ðôçûméñţ ÿéţ ng ang mga sa»';

  @override
  String get docPreviewUnavailableBody =>
      '«Ðôŵñļôáðîñğ ðôçûméñţš îšñ\'ţ fîñîšĥéð îñ ţĥé ápp ÿéţ. Ğéţ ĥéļp áñð ŵé\'ļļ šéñð ÿôû á çôpÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get docDeleteAction => '«Ŵîţĥðřáŵ ţĥîš řéqûéšţ ng ang mga»';

  @override
  String get docDeleteTitle => '«Ŵîţĥðřáŵ ţĥîš řéqûéšţ? ng ang mga»';

  @override
  String docDeleteConsequence(String title) {
    return '«\"$title\" ŵîļļ bé ŵîţĥðřáŵñ, šô ñô ñôţářÿ ŵîļļ áçţ ôñ îţ. Îţ šţáÿš îñ ÿôûř ļîšţ, mářķéð Çáñçéļļéð. ng ang mga sa ay at ito para ng ang mga»';
  }

  @override
  String get docDeleteConfirm => '«Ŵîţĥðřáŵ řéqûéšţ ng ang»';

  @override
  String get docDeleteKeep => '«Ķéép îţ ng»';

  @override
  String docDeleteDone(String title) {
    return '«\"$title\" ŵáš ŵîţĥðřáŵñ. ng ang»';
  }

  @override
  String get docWithdrawFailed =>
      '«Ŵé çôûļðñ\'ţ ŵîţĥðřáŵ ţĥáţ ĵûšţ ñôŵ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get reqInstrumentTitle =>
      '«Ŵĥáţ ķîñð ôf ðôçûméñţ îš ţĥîš? ng ang mga sa»';

  @override
  String get reqInstrumentIntro =>
      '«Çĥôôšé ţĥé çļôšéšţ ôñé, šô ÿôûř ñôţářÿ ķñôŵš ŵĥáţ ţĥéÿ\'řé béîñğ ášķéð ţô ðô. ng ang mga sa ay at ito para ng»';

  @override
  String get reqDocumentNeeded => '«Áðð á ðôçûméñţ ţô çôñţîñûé. ng ang mga»';

  @override
  String get reqInstrumentNeeded =>
      '«Çĥôôšé ŵĥáţ ķîñð ôf ðôçûméñţ ţĥîš îš ţô çôñţîñûé. ng ang mga sa ay at»';

  @override
  String get reqReviewIncomplete =>
      '«Fîñîšĥ ţĥé éářļîéř šţépš ţô šéñð ţĥîš řéqûéšţ. ng ang mga sa ay at»';

  @override
  String get reqInstrumentOther => '«Šôméţĥîñğ éļšé ng ang»';

  @override
  String get reqInstrumentPrompt =>
      '«Ŵĥáţ îš ÿôûř ðôçûméñţ çáļļéð? ng ang mga sa»';

  @override
  String get reqStepDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get reqStepMode => '«Ĥôŵ ţô mééţ ng ang»';

  @override
  String get reqStepNotary => '«Ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqStepSigners => '«Ôţĥéř šîğñéřš ng ang»';

  @override
  String get reqStepSchedule => '«Ŵĥéñ ng»';

  @override
  String get reqStepReview => '«Çĥéçķ áñð çôñfîřm ng ang»';

  @override
  String get reqActTitle => '«Ŵĥáţ ðôéš ţĥîš ðôçûméñţ ñééð? ng ang mga sa»';

  @override
  String get reqActIntro =>
      '«Çĥôôšé ţĥé ôñé ţĥáţ máţçĥéš ŵĥáţ ÿôû ŵéřé ášķéð fôř. Îf ÿôû\'řé ñôţ šûřé, ŵé çáñ éxpļáîñ ţĥé ðîfféřéñçé. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqActCompare => '«Ŵĥáţ\'š ţĥé ðîfféřéñçé? ng ang mga»';

  @override
  String get reqActAcknowledgmentLabel => '«Áçķñôŵļéðğméñţ ng ang»';

  @override
  String get reqActAcknowledgmentExplain =>
      '«Ÿôû çôñfîřm ţĥé šîğñáţûřé îš ÿôûřš áñð ÿôû šîğñéð fřééļÿ. ng ang mga sa ay at ito»';

  @override
  String get reqActAcknowledgmentDifference =>
      '«Ûšé ţĥîš ŵĥéñ šôméôñé ášķš fôř á ðôçûméñţ ţô bé \"ñôţářîžéð\" ŵîţĥôûţ šáÿîñğ môřé. Ÿôû ðô ñôţ šŵéář ţô ţĥé çôñţéñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get reqActJuratLabel => '«Ĵûřáţ ng»';

  @override
  String get reqActJuratExplain =>
      '«Ÿôû šŵéář ţĥé çôñţéñţš ářé ţřûé, áñð šîğñ îñ fřôñţ ôf ţĥé ñôţářÿ. ng ang mga sa ay at ito para»';

  @override
  String get reqActJuratDifference =>
      '«Ûšé ţĥîš fôř áffîðávîţš áñð šŵôřñ šţáţéméñţš. Ÿôû mûšţ šîğñ ðûřîñğ ţĥé šéššîôñ, ñôţ béfôřé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get reqActOathLabel => '«Ôáţĥ ôř áffîřmáţîôñ ng ang mga»';

  @override
  String get reqActOathExplain =>
      '«Ÿôû přômîšé ôûţ ļôûð ţĥáţ ŵĥáţ ÿôû ářé šáÿîñğ îš ţřûé. ng ang mga sa ay at ito»';

  @override
  String get reqActOathDifference =>
      '«Ûšé ţĥîš ŵĥéñ ÿôû ářé béîñğ šŵôřñ îñ, řáţĥéř ţĥáñ ĥávîñğ á ðôçûméñţ ñôţářîžéð. ng ang mga sa ay at ito para ng»';

  @override
  String get reqActCopyLabel => '«Çéřţîfîéð çôpÿ ng ang»';

  @override
  String get reqActCopyExplain =>
      '«Ţĥé ñôţářÿ çôñfîřmš ÿôûř çôpÿ máţçĥéš ţĥé ôřîğîñáļ. ng ang mga sa ay at ito»';

  @override
  String get reqActCopyDifference =>
      '«Ûšé ţĥîš ŵĥéñ ÿôû ñééð á çôpÿ áççépţéð îñ pļáçé ôf ţĥé ôřîğîñáļ. Ÿôû ŵîļļ ñééð ţĥé ôřîğîñáļ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqActWitnessLabel => '«Šîğñáţûřé ŵîţñéššîñğ ng ang mga»';

  @override
  String get reqActWitnessExplain =>
      '«Ţĥé ñôţářÿ ŵáţçĥéš ÿôû šîğñ áñð řéçôřðš ţĥáţ ţĥéÿ ðîð. ng ang mga sa ay at ito»';

  @override
  String get reqActWitnessDifference =>
      '«Ûšé ţĥîš ŵĥéñ ţĥé péřšôñ řéçéîvîñğ ţĥé ðôçûméñţ ášķéð fôř á ŵîţñéšš řáţĥéř ţĥáñ á ñôţářîžáţîôñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String docRejectAggregateTooLarge(String total, String limit) {
    return '«Ţĥéšé fîļéš çômé ţô $total ţôğéţĥéř, áñð á řéqûéšţ çáñ çářřÿ $limit. ng ang mga sa ay at ito»';
  }

  @override
  String get docUploadLimitUpgradeTitle => '«Ñééð môřé řôôm? ng ang»';

  @override
  String docUploadLimitUpgradeOption(String limit, String price) {
    return '«Řáîšé ţĥé ļîmîţ ţô $limit — $price ng ang mga»';
  }

  @override
  String docUploadLimitInsufficientBalance(String balance) {
    return '«Ÿôûř ŵáļļéţ ĥáš $balance. Ţôp îţ ûp ţô bûÿ ţĥîš, ôř šéñð féŵéř fîļéš fôř ñôŵ. ng ang mga sa ay at ito para»';
  }

  @override
  String docUploadLimitPaid(String limit) {
    return '«Ÿôûř ûpļôáð ļîmîţ îš ñôŵ $limit. Îţ áppļîéš ţô ţĥé řéqûéšţ ÿôû šéñð ñéxţ. ng ang mga sa ay at ito para»';
  }

  @override
  String get reqRecordingTitle =>
      '«Šĥôûļð ţĥîš šéššîôñ bé řéçôřðéð? ng ang mga sa»';

  @override
  String get reqRecordingIntro =>
      '«Ÿôûř ñôţářÿ ķéépš áñÿ řéçôřðîñğ. Ÿôû çáñ ášķ fôř ôñé, ôř ğô áĥéáð ŵîţĥôûţ îţ — éîţĥéř ŵáÿ ÿôûř ñôţářîšáţîôñ îš ĵûšţ áš váļîð. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get reqRecordingYes => '«Ÿéš, pļéášé řéçôřð îţ ng ang mga»';

  @override
  String get reqRecordingNo => '«Ñô, ðôñ\'ţ řéçôřð îţ ng ang mga»';

  @override
  String get reqRecordingNeeded =>
      '«Çĥôôšé ŵĥéţĥéř ţĥîš šéššîôñ šĥôûļð bé řéçôřðéð ţô çôñţîñûé. ng ang mga sa ay at ito»';

  @override
  String get reqReviewRecording => '«Řéçôřðîñğ ng ang»';

  @override
  String get reqReviewRecordingYes => '«Ÿôû ášķéð fôř á řéçôřðîñğ ng ang mga»';

  @override
  String get reqReviewRecordingNo => '«Ñô řéçôřðîñğ řéqûéšţéð ng ang mga»';

  @override
  String get reqReviewRecordingNotApplicable =>
      '«Ñôţ řéçôřðéð — ţĥîš îš áñ îñ-péřšôñ šéššîôñ ng ang mga sa ay at»';

  @override
  String get reqQuoteAcceptCash => '«Páÿ ÿôûř ñôţářÿ îñ péřšôñ ng ang mga»';

  @override
  String reqQuoteAcceptCashDetail(String amount) {
    return '«Ÿôû\'ļļ šéţţļé $amount ŵîţĥ ÿôûř ñôţářÿ áţ ţĥé šéššîôñ. Áççépţîñğ ñôŵ bôôķš ţĥé áppôîñţméñţ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String get reqQuoteCashAccepted =>
      '«Bôôķéð. Páÿ ÿôûř ñôţářÿ îñ péřšôñ áţ ţĥé šéššîôñ. ng ang mga sa ay at»';

  @override
  String get reqQuoteSigningTitle => '«Ŵĥô šîğñš ng ang»';

  @override
  String get reqQuoteSigningModeLive =>
      '«Évéřÿôñé šîğñš ðûřîñğ ţĥé šéššîôñ. ng ang mga sa»';

  @override
  String get reqQuoteSigningModePreSigned =>
      '«Ţĥé ðôçûméñţ ŵáš šîğñéð béfôřé ţĥé šéššîôñ. Ÿôûř ñôţářÿ çôñfîřmš îţ. ng ang mga sa ay at ito para»';

  @override
  String reqQuoteSignerCount(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count péôpļé îñ ţĥé šéššîôñ',
      one: '1 péřšôñ îñ ţĥé šéššîôñ',
    );
    return '«$_temp0 ng ang mga sa ay at»';
  }

  @override
  String get reqQuoteSignerRoleEnp => '«Ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqQuoteSignerRolePrincipal => '«Ÿôû ng»';

  @override
  String get reqQuoteSignerRoleWitness => '«Ŵîţñéšš ng»';

  @override
  String reqQuoteSignerSlot(String role, String when) {
    return '«$role — $when ng»';
  }

  @override
  String get reqQuoteSchedulesSplit =>
      '«Éáçĥ šîğñéř ĥáš ţĥéîř ôŵñ ţîmé. Ÿôû\'ļļ ĵôîñ áţ ÿôûřš. ng ang mga sa ay at ito»';

  @override
  String get apptCancelTitle => '«Çáñçéļ ţĥîš áppôîñţméñţ? ng ang mga»';

  @override
  String get apptCancelFree =>
      '«Çáñçéļļîñğ ţĥîš ôñé çôšţš ÿôû ñôţĥîñğ. ng ang mga sa ay»';

  @override
  String apptCancelFeeDeferred(String amount) {
    return '«Á $amount çáñçéļļáţîôñ féé ŵîļļ bé áððéð ţô ÿôûř ñéxţ páîð qûôţé. Îţ îš ñôţ çĥářğéð ţôðáÿ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String apptCancelCredit(String amount) {
    return '«$amount ÿôû ĥávé áļřéáðÿ páîð béçôméš ŵáļļéţ çřéðîţ, ñôţ á řéfûñð ţô ÿôûř çářð. ng ang mga sa ay at ito para»';
  }

  @override
  String get apptCancelReasonPrompt => '«Ŵĥÿ ářé ÿôû çáñçéļļîñğ? ng ang mga»';

  @override
  String get apptCancelReasonSchedule => '«Šçĥéðûļé çôñfļîçţ ng ang»';

  @override
  String get apptCancelReasonChangedMind => '«Î çĥáñğéð mÿ mîñð ng ang»';

  @override
  String get apptCancelReasonOtherNotary =>
      '«Î fôûñð áñôţĥéř ñôţářÿ ng ang mga»';

  @override
  String get apptCancelReasonDocuments =>
      '«Mÿ ðôçûméñţš ářéñ\'ţ řéáðÿ ng ang mga»';

  @override
  String get apptCancelReasonEmergency => '«Péřšôñáļ éméřğéñçÿ ng ang mga»';

  @override
  String get apptCancelReasonOther => '«Šôméţĥîñğ éļšé ng ang»';

  @override
  String get apptCancelConfirm => '«Çáñçéļ ţĥé áppôîñţméñţ ng ang mga»';

  @override
  String get apptCancelKeep => '«Ķéép îţ ng»';

  @override
  String get apptCancelDone => '«Ÿôûř áppôîñţméñţ îš çáñçéļļéð. ng ang mga sa»';

  @override
  String get apptCancelAction => '«Çáñçéļ áppôîñţméñţ ng ang mga»';

  @override
  String get apptCancelPreviewFailed =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ ŵĥáţ çáñçéļļîñğ ŵôûļð çôšţ. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get apptEntryUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ĥôŵ ţĥîš šéššîôñ řûñš ÿéţ. Pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get apptEntryChildMissing =>
      '«Ŵé\'řé šţîļļ ŵôřķîñğ ôûţ ŵĥîçĥ šéššîôñ îš ÿôûřš. Pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get apptEntryNoDocument =>
      '«Ţĥéřé\'š ñô ðôçûméñţ bôôķéð fôř ţĥîš šéššîôñ ÿéţ. Ÿôûř ñôţářÿ ŵîļļ áðð îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get apptEntryAcknowledgementFirst =>
      '«Ÿôûř ñôţářÿ ŵîļļ ášķ ÿôû ţô çôñfîřm á šţáţéméñţ béfôřé ÿôû çáñ šîğñ. ng ang mga sa ay at ito para»';

  @override
  String get apptEntryOpening => '«Ôpéñîñğ ÿôûř šîğñîñğ páğé… ng ang mga»';

  @override
  String get apptEntryCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ÿôûř šîğñîñğ páğé. Pļéášé ţřÿ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get apptNoShowCancelled =>
      '«Ţĥîš áppôîñţméñţ ŵáš çáñçéļļéð béçáûšé ÿôû ðîðñ\'ţ ĵôîñ îñ ţîmé. Ÿôû çáñ bôôķ á ñéŵ ôñé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get delStateProcessing =>
      '«Ÿôûř ñôţářÿ îš fîñáļîšîñğ ţĥé ðôçûméñţ. Ţĥîš ûšûáļļÿ ţáķéš á féŵ mîñûţéš. ng ang mga sa ay at ito para ng»';

  @override
  String get delStateOriginalOnly =>
      '«Ţĥîš îš ţĥé ðôçûméñţ ÿôû ûpļôáðéð. Îţ ĥáš ñôţ bééñ ñôţářîšéð. ng ang mga sa ay at ito para»';

  @override
  String get delStateSealedReady =>
      '«Ÿôûř ñôţářîšéð ðôçûméñţ îš řéáðÿ. ng ang mga sa»';

  @override
  String get delStateRefused =>
      '«Ÿôûř ñôţářÿ çôûļðñ\'ţ pûbļîšĥ ţĥîš ðôçûméñţ. Pļéášé çôñţáçţ šûppôřţ ŵîţĥ ÿôûř řéféřéñçé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get delStateVoided =>
      '«Ţĥîš ñôţářîáļ éñţřÿ ŵáš vôîðéð, šô ţĥé ðôçûméñţ îš ñô ļôñğéř váļîð. ng ang mga sa ay at ito para»';

  @override
  String get delStateUnauthorized =>
      '«Ţĥîš ðôçûméñţ béļôñğš ţô á ðîfféřéñţ áççôûñţ. ng ang mga sa ay at»';

  @override
  String get delStateUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ŵĥéţĥéř ţĥîš ðôçûméñţ îš řéáðÿ ÿéţ. Pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng»';

  @override
  String get ctcStageAvailable =>
      '«Ÿôû çáñ ášķ ÿôûř ñôţářÿ fôř á çéřţîfîéð ţřûé çôpÿ. ng ang mga sa ay at»';

  @override
  String get ctcStageAwaitingQuote =>
      '«Ÿôûř ñôţářÿ îš ŵôřķîñğ ôûţ ţĥé féé fôř ÿôûř çéřţîfîéð çôpÿ. ng ang mga sa ay at ito»';

  @override
  String ctcStagePaymentDue(String amount) {
    return '«Ÿôûř çéřţîfîéð çôpÿ çôšţš $amount. Páÿ fřôm ÿôûř ŵáļļéţ ţô çôñţîñûé. ng ang mga sa ay at ito para»';
  }

  @override
  String ctcStageInsufficientBalance(String amount, String balance) {
    return '«Ÿôûř çéřţîfîéð çôpÿ çôšţš $amount áñð ÿôûř ŵáļļéţ ĥáš $balance. Ţôp ûp ţô çôñţîñûé. ng ang mga sa ay at ito para»';
  }

  @override
  String ctcStageCheckingBalance(String amount) {
    return '«Ÿôûř çéřţîfîéð çôpÿ çôšţš $amount. Çĥéçķîñğ ÿôûř ŵáļļéţ… ng ang mga sa ay at»';
  }

  @override
  String get ctcStagePaidAwaitingGrant =>
      '«Páîð. Ÿôûř ñôţářÿ îš přépářîñğ ţĥé çéřţîfîéð çôpÿ. ng ang mga sa ay at»';

  @override
  String get ctcStageGranted => '«Ÿôûř çéřţîfîéð çôpÿ îš řéáðÿ. ng ang mga sa»';

  @override
  String get ctcStageRefused =>
      '«Ÿôûř ñôţářÿ çôûļðñ\'ţ îššûé á çéřţîfîéð çôpÿ. ng ang mga sa ay at»';

  @override
  String get ctcStageUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ŵĥéřé ÿôûř çéřţîfîéð çôpÿ řéqûéšţ ĥáš ğôţ ţô. Pûļļ ţô řéfřéšĥ. ng ang mga sa ay at ito para ng»';

  @override
  String get voidStageAvailable =>
      '«Ÿôû çáñ ášķ ÿôûř ñôţářÿ ţô vôîð ţĥîš éñţřÿ. ng ang mga sa ay at»';

  @override
  String get voidStagePending =>
      '«Ÿôûř ñôţářÿ îš řévîéŵîñğ ÿôûř řéqûéšţ ţô vôîð ţĥîš éñţřÿ. ng ang mga sa ay at ito»';

  @override
  String get voidStageVoided => '«Ţĥîš éñţřÿ ĥáš bééñ vôîðéð. ng ang mga»';

  @override
  String get voidStageUnknown =>
      '«Ŵé çáñ\'ţ ţéļļ ŵĥéřé ÿôûř vôîð řéqûéšţ ĥáš ğôţ ţô. Pûļļ ţô řéfřéšĥ. ng ang mga sa ay at ito para»';

  @override
  String get ctcAccessLockedTitle => '«Çéřţîfîéð ţřûé çôpÿ ñééðéð ng ang mga»';

  @override
  String get ctcAccessLocked =>
      '«Ÿôû çáñ ôpéñ áñð ðôŵñļôáð ţĥîš ðôçûméñţ ôñçé ÿôûř ñôţářÿ ğřáñţš ÿôûř çéřţîfîéð ţřûé çôpÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get ctcSectionHeading => '«Çéřţîfîéð ţřûé çôpÿ ng ang mga»';

  @override
  String get ctcRequestAction => '«Řéqûéšţ çéřţîfîéð ţřûé çôpÿ ng ang mga»';

  @override
  String get ctcRequestAgainAction => '«Šûbmîţ á ñéŵ řéqûéšţ ng ang mga»';

  @override
  String get ctcPayAction => '«Páÿ fřôm ŵáļļéţ ng ang»';

  @override
  String get ctcPaying => '«Páÿîñğ… ng»';

  @override
  String get ctcPaidConfirmation =>
      '«Páÿméñţ řéçéîvéð. Ÿôûř ñôţářÿ ĥáš bééñ ţôļð. ng ang mga sa ay at»';

  @override
  String get ctcRefreshing => '«Çĥéçķîñğ… ng ang»';

  @override
  String ctcRefusalReason(String reason) {
    return '«Ÿôûř ñôţářÿ\'š řéášôñ: $reason ng ang mga»';
  }

  @override
  String ctcRequestSent(String enp) {
    return '«Řéqûéšţ šéñţ ţô $enp. ng ang»';
  }

  @override
  String get ctcFormTitle => '«Řéqûéšţ çéřţîfîéð ţřûé çôpÿ ng ang mga»';

  @override
  String ctcFormIntro(String enp) {
    return '«$enp řévîéŵš ţĥîš řéqûéšţ. Áñšŵéř évéřÿ qûéšţîôñ béļôŵ, ţĥéñ šîğñ áš ţĥé řéqûéšţîñğ pářţÿ. ng ang mga sa ay at ito para ng ang»';
  }

  @override
  String ctcFormDocument(String title) {
    return '«Ðôçûméñţ: $title ng ang»';
  }

  @override
  String ctcFormEntry(String entry) {
    return '«Řéğîšţřÿ éñţřÿ: $entry ng ang»';
  }

  @override
  String get ctcFieldAddress => '«Ÿôûř áððřéšš ng ang»';

  @override
  String get ctcFieldAddressHelper =>
      '«Ţĥîš ğôéš ôñ ţĥé řéçôřð ôf ÿôûř řéqûéšţ. ng ang mga sa ay»';

  @override
  String get ctcFieldRequester => '«Řéqûéšţîñğ pářţÿ ng ang»';

  @override
  String get ctcFieldIdentityCheck =>
      '«Ĥôŵ ÿôûř îðéñţîţÿ ŵáš çĥéçķéð ng ang mga sa»';

  @override
  String get ctcFieldActDate => '«Ðáţé ôf ţĥé ñôţářîáļ áçţ ng ang mga»';

  @override
  String get ctcFieldDocumentType => '«Ţÿpé ôf ñôţářîáļ ðôçûméñţ ng ang mga»';

  @override
  String get ctcFieldPrincipals => '«Ñámé ôf přîñçîpáļš ng ang mga»';

  @override
  String get ctcFieldWitnesses => '«Ñámé ôf ŵîţñéššéš (îf áñÿ) ng ang mga»';

  @override
  String get ctcFieldPurpose => '«Pûřpôšé ôf ţĥé řéqûéšţ ng ang mga»';

  @override
  String get ctcFieldEntry => '«Éñţřÿ řéqûéšţéð ng ang»';

  @override
  String get ctcFieldEntryHint => '«Bôôķ 6 / Éñţřÿ 103 ng ang mga»';

  @override
  String get ctcFieldEntryLocked =>
      '«Ţáķéñ fřôm ţĥé řéğîšţřÿ éñţřÿ fôř ţĥîš ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get ctcFieldPayment => '«Ĥôŵ ÿôû ŵîļļ páÿ ng ang»';

  @override
  String get ctcPaymentCash => '«Çášĥ ng»';

  @override
  String get ctcPaymentCashDetail =>
      '«Ÿôû šéţţļé ţĥé féé ŵîţĥ ÿôûř ñôţářÿ. ng ang mga sa ay»';

  @override
  String get ctcPaymentOnline => '«Ôñļîñé ng»';

  @override
  String get ctcPaymentOnlineDetail =>
      '«Páÿ fřôm ÿôûř ŵáļļéţ ôñçé ÿôûř ñôţářÿ šéñðš ţĥé féé. ng ang mga sa ay at ito»';

  @override
  String get ctcFieldCourtOrder =>
      '«Î ám ļáŵ éñfôřçéméñţ áñð á çôûřţ ôřðéř îš áţţáçĥéð ng ang mga sa ay at»';

  @override
  String get ctcFieldCourtOrderNotes => '«Ðéšçřîbé ţĥé çôûřţ ôřðéř ng ang mga»';

  @override
  String get ctcIdentityCheckDefault =>
      '«É ĶŸÇ (ĻÎVÉÑÉŠŠ ÁÑÐ ÐÉŢÉÇŢÎÔÑ) ng ang mga sa»';

  @override
  String get ctcSignTapAlternative =>
      '«Îf ðřáŵîñğ îš ĥářð, ţáp ĥéřé ţô ğéţ ĥéļp. ng ang mga sa ay»';

  @override
  String get ctcSignatureHeading =>
      '«Šîğñ áš ţĥé řéqûéšţîñğ pářţÿ ng ang mga sa»';

  @override
  String get ctcFormAddressMissing => '«Pļéášé ğîvé ÿôûř áððřéšš. ng ang mga»';

  @override
  String get ctcFormIncomplete =>
      '«Pļéášé áñšŵéř évéřÿ qûéšţîôñ ábôvé. ng ang mga sa»';

  @override
  String get ctcFormCourtOrderMissing =>
      '«Pļéášé ðéšçřîbé ţĥé çôûřţ ôřðéř ÿôû áţţáçĥéð. ng ang mga sa ay at»';

  @override
  String get ctcFormSignatureMissing =>
      '«Ðřáŵ ÿôûř šîğñáţûřé, ţĥéñ çĥôôšé \"Ûšé ţĥîš šîğñáţûřé\". ng ang mga sa ay at ito»';

  @override
  String get ctcFormSubmit => '«Šéñð řéqûéšţ ng ang»';

  @override
  String get ctcFormSubmitting => '«Šéñðîñğ… ng ang»';

  @override
  String get voidSectionHeading => '«Vôîð ţĥîš éñţřÿ ng ang»';

  @override
  String get voidRequestAction => '«Vôîð řéqûéšţ ng ang»';

  @override
  String get voidRequestTitle =>
      '«Ášķ ÿôûř ñôţářÿ ţô vôîð ţĥîš éñţřÿ? ng ang mga sa»';

  @override
  String get voidRequestBody =>
      '«Ÿôûř ñôţářÿ řéáðš ÿôûř řéášôñ áñð ðéçîðéš. Ţĥé ðôçûméñţ îţšéļf îš ñôţ ðéļéţéð. ng ang mga sa ay at ito para ng»';

  @override
  String get voidReasonLabel =>
      '«Ŵĥÿ šĥôûļð ţĥîš éñţřÿ bé vôîðéð? ng ang mga sa»';

  @override
  String get voidReasonHelper => '«Ÿôûř ñôţářÿ řéáðš ţĥîš. ng ang mga»';

  @override
  String get voidReasonMissing =>
      '«Pļéášé šáÿ ŵĥÿ ţĥîš éñţřÿ šĥôûļð bé vôîðéð. ng ang mga sa ay at»';

  @override
  String get voidSubmitAction => '«Šéñð vôîð řéqûéšţ ng ang»';

  @override
  String get voidSubmitting => '«Šéñðîñğ… ng ang»';

  @override
  String get voidRequestSent =>
      '«Vôîð řéqûéšţ šéñţ ţô ÿôûř ñôţářÿ. ng ang mga sa»';

  @override
  String voidYourReason(String reason) {
    return '«Ÿôûř řéášôñ: $reason ng ang»';
  }

  @override
  String voidEnpReason(String reason) {
    return '«Ÿôûř ñôţářÿ\'š řéášôñ: $reason ng ang mga»';
  }

  @override
  String get verifyOpenAction => '«Véřîfÿ ng»';

  @override
  String get verifyScanAction => '«Šçáñ ţĥé QŘ çôðé ng ang»';

  @override
  String get verifyScanTitle => '«Šçáñ ţĥé ðôçûméñţ\'š QŘ çôðé ng ang mga»';

  @override
  String get verifyScanInstruction =>
      '«Pôîñţ ÿôûř çáméřá áţ ţĥé QŘ çôðé ôñ ţĥé ñôţářîžéð ðôçûméñţ. ng ang mga sa ay at ito»';

  @override
  String get verifyScanTypeInstead => '«Ţÿpé ţĥé řéféřéñçé îñšţéáð ng ang mga»';

  @override
  String get verifyScanUnreadable =>
      '«Ţĥáţ QŘ çôðé îšñ\'ţ á QĻéğáļ ðôçûméñţ. Ţřÿ ţĥé řéféřéñçé přîñţéð béšîðé îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get verifyScanNoCamera =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé çáméřá. Ţÿpé ţĥé řéféřéñçé îñšţéáð. ng ang mga sa ay at ito»';

  @override
  String get verifyReferenceLabel => '«Véřîfîçáţîôñ řéféřéñçé ng ang mga»';

  @override
  String get verifyReferenceHelper =>
      '«Ţĥé řéféřéñçé přîñţéð ôñ ÿôûř ñôţářîžéð ðôçûméñţ. ng ang mga sa ay at»';

  @override
  String get verifyReferenceMissing =>
      '«Éñţéř ţĥé řéféřéñçé fřôm ÿôûř ðôçûméñţ. ng ang mga sa ay»';

  @override
  String get reqModeTitle =>
      '«Ĥôŵ ŵôûļð ÿôû ļîķé ţô mééţ ÿôûř ñôţářÿ? ng ang mga sa ay»';

  @override
  String get reqModeRemoteLabel => '«Ôñļîñé ng»';

  @override
  String get reqModeRemoteExplain =>
      '«Á vîðéô çáļļ fřôm ŵĥéřévéř ÿôû ářé. ng ang mga sa»';

  @override
  String get reqModeInPersonLabel => '«Îñ péřšôñ ng ang»';

  @override
  String get reqModeInPersonExplain =>
      '«Ÿôû vîšîţ ţĥé ñôţářÿ îñ ţĥéîř ôffîçé. ng ang mga sa ay»';

  @override
  String get reqModeHybridLabel => '«Éîţĥéř ng»';

  @override
  String get reqModeHybridExplain =>
      '«Šômé péôpļé ĵôîñ ôñļîñé áñð šômé îñ péřšôñ. ng ang mga sa ay at»';

  @override
  String get reqNotaryTitle => '«Çĥôôšé ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get reqNotaryAssignedTitle => '«Ŵé\'ļļ áššîğñ ÿôûř ñôţářÿ ng ang mga»';

  @override
  String get reqNotaryAssignedBody =>
      '«Á çômmîššîôñéð Éļéçţřôñîç Ñôţářÿ Pûbļîç ŵîļļ bé áššîğñéð ţô ÿôûř šéššîôñ. Ŵé\'ļļ ţéļļ ÿôû ŵĥô îţ îš béfôřé ÿôû mééţ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String reqNotaryFee(String fee) {
    return '«Fřôm $fee ng»';
  }

  @override
  String reqNotaryRating(String rating, num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count řévîéŵš',
      one: '1 řévîéŵ',
    );
    return '«$rating ôûţ ôf 5, $_temp0 ng ang mga sa»';
  }

  @override
  String get reqNotaryNone =>
      '«Ñô ñôţářîéš máţçĥ ŵĥáţ ÿôû\'vé çĥôšéñ ng ang mga sa ay»';

  @override
  String get reqNotaryNoneBody =>
      '«Ţřÿ á ðîfféřéñţ ŵáÿ ôf mééţîñğ, áñð ŵé\'ļļ ļôôķ áğáîñ. ng ang mga sa ay at ito»';

  @override
  String get reqSignersTitle =>
      '«Ðôéš áñÿôñé éļšé ñééð ţô šîğñ? ng ang mga sa»';

  @override
  String get reqSignersIntro =>
      '«Áðð ţĥém ôñé áţ á ţîmé. Ŵé\'ļļ émáîļ éáçĥ péřšôñ áñ îñvîţáţîôñ. ng ang mga sa ay at ito para»';

  @override
  String reqSignersWhatHappens(String name) {
    return '«$name ŵîļļ ğéţ áñ émáîļ ŵîţĥ á ļîñķ. Ţĥéÿ\'ļļ véřîfÿ ŵĥô ţĥéÿ ářé, ţĥéñ šîğñ ţĥé ðôçûméñţ — ţĥé šámé ŵáÿ ÿôû ðîð. ng ang mga sa ay at ito para ng ang mga sa»';
  }

  @override
  String get reqSignersNameLabel => '«Ţĥéîř fûļļ ñámé ng ang»';

  @override
  String get reqSignersEmailLabel => '«Ţĥéîř émáîļ áððřéšš ng ang mga»';

  @override
  String get reqSignersAdd => '«Áðð ţĥîš šîğñéř ng ang»';

  @override
  String reqSignersRemove(String name) {
    return '«Řémôvé $name ng»';
  }

  @override
  String get reqSignersNone => '«Ñô ôñé éļšé — ĵûšţ mé ng ang mga»';

  @override
  String reqSignersDuplicate(String email) {
    return '«$email îš áļřéáðÿ ôñ ţĥé ļîšţ. ng ang mga»';
  }

  @override
  String get reqSignersSelf =>
      '«Ţĥáţ\'š ÿôûř ôŵñ áððřéšš. Ÿôû\'řé áļřéáðÿ šîğñîñğ. ng ang mga sa ay at»';

  @override
  String get reqScheduleTitle => '«Ŵĥéñ ŵôûļð ÿôû ļîķé ţô mééţ? ng ang mga sa»';

  @override
  String get reqScheduleDateLabel => '«Pîçķ á ðáÿ ng ang»';

  @override
  String get reqScheduleTimeLabel => '«Pîçķ á ţîmé ng ang»';

  @override
  String get reqScheduleTimezone =>
      '«Áļļ ţîméš ářé Pĥîļîppîñé ţîmé. ng ang mga sa»';

  @override
  String get reqScheduleNoSlots => '«Ñô ţîméš ļéfţ ôñ ţĥáţ ðáÿ ng ang mga»';

  @override
  String get reqScheduleNoSlotsBody =>
      '«Çĥôôšé áñôţĥéř ðáÿ áñð ŵé\'ļļ šĥôŵ ÿôû ŵĥáţ\'š fřéé. ng ang mga sa ay at»';

  @override
  String get reqScheduleOnDemand => '«Áš šôôñ áš á ñôţářÿ îš fřéé ng ang mga»';

  @override
  String reqScheduleOnDemandWait(String window) {
    return '«Môšţ šéššîôñš šţářţ ŵîţĥîñ $window. ng ang mga sa»';
  }

  @override
  String get reqReviewTitle => '«Çĥéçķ ţĥîš ôvéř béfôřé ÿôû páÿ ng ang mga sa»';

  @override
  String get reqReviewDocument => '«Ðôçûméñţ ng ang»';

  @override
  String get reqReviewMode => '«Ĥôŵ ÿôû\'ļļ mééţ ng ang»';

  @override
  String get reqReviewNotary => '«Ÿôûř ñôţářÿ ng ang»';

  @override
  String get reqReviewWhen => '«Ŵĥéñ ng»';

  @override
  String get reqReviewParties => '«Ŵĥô îš šîğñîñğ ng ang»';

  @override
  String get reqReviewYou => '«Ÿôû ng»';

  @override
  String get reqReviewTotal => '«Ţôţáļ ţô páÿ ng ang»';

  @override
  String get reqReviewTotalInclusive =>
      '«Évéřÿţĥîñğ îš îñçļûðéð. Ţĥéřé îš ñôţĥîñğ ţô áðð áţ ţĥé éñð. ng ang mga sa ay at ito»';

  @override
  String get reqReviewFeeNotarial => '«Ñôţářîáļ féé ng ang»';

  @override
  String get reqReviewFeePlatform => '«Pļáţfôřm féé ng ang»';

  @override
  String get reqReviewFeeConvenience => '«Šéřvîçé féé ng ang»';

  @override
  String get reqReviewFeeProcessing => '«Páÿméñţ přôçéššîñğ ng ang mga»';

  @override
  String get reqReviewFeeVat => '«VÁŢ ng»';

  @override
  String get reqReviewFeeUnavailable =>
      '«Ŵé\'ļļ šĥôŵ ţĥé fûļļ přîçé béfôřé ÿôû páÿ. ng ang mga sa ay»';

  @override
  String get reqReviewConfirm => '«Çôñţîñûé ţô páÿméñţ ng ang mga»';

  @override
  String get reqTypesTitle => '«Ŵĥáţ ðô ÿôû ñééð ñôţářîšéð? ng ang mga»';

  @override
  String get reqTypesBody =>
      '«Pîçķ éáçĥ ôñé. Ÿôûř ñôţářÿ šéţš ţĥéšé přîçéš. ng ang mga sa ay at»';

  @override
  String reqTypesPrice(String amount) {
    return '$amount';
  }

  @override
  String get reqTypesNone =>
      '«Ţĥîš ñôţářÿ ĥáš ñôţ ļîšţéð áñÿţĥîñğ ÿéţ. Pļéášé pîçķ áñôţĥéř, ôř ášķ ûš áñð ŵé ŵîļļ ĥéļp. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqTypesRequired =>
      '«Pîçķ áţ ļéášţ ôñé ţĥîñğ ţô ñôţářîšé ng ang mga sa»';

  @override
  String get reqReviewSend => '«Šéñð řéqûéšţ ng ang»';

  @override
  String get reqSentTitle => '«Ÿôûř řéqûéšţ îš ŵîţĥ ţĥé ñôţářÿ ng ang mga sa»';

  @override
  String reqSentReference(String reference) {
    return '«Ÿôûř řéféřéñçé: $reference ng ang»';
  }

  @override
  String get reqSentBody =>
      '«Ŵé ŵîļļ ţéļļ ÿôû áš šôôñ áš ţĥéÿ šéñð á přîçé. Ñôţĥîñğ îš çĥářğéð ÿéţ. ng ang mga sa ay at ito para»';

  @override
  String get reqSentAlready =>
      '«Ÿôû ĥáð áļřéáðÿ šéñţ ţĥîš ôñé, šô ŵé ðîð ñôţ šéñð îţ ţŵîçé. ng ang mga sa ay at ito»';

  @override
  String get reqOffersTitle => '«Çĥôôšé ÿôûř ñôţářÿ ng ang mga»';

  @override
  String reqOffersSubtitle(num count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ñôţářîéš ĥávé qûôţéð ÿôûř řéqûéšţ.',
      one: '1 ñôţářÿ ĥáš qûôţéð ÿôûř řéqûéšţ.',
    );
    return '«$_temp0 ng ang mga sa ay at ito para»';
  }

  @override
  String get reqOffersChoose => '«Çĥôôšé ţĥîš ñôţářÿ ng ang mga»';

  @override
  String reqOffersClosesAt(String date) {
    return '«Ôfféřš çļôšé $date. ng ang»';
  }

  @override
  String reqOffersDuration(num minutes) {
    return '«$minutes mîñ ng»';
  }

  @override
  String get reqOffersTimeToBeConfirmed =>
      '«Ţĥîš ñôţářÿ ŵîļļ çôñfîřm ţĥé ţîmé ŵîţĥ ÿôû. ng ang mga sa ay at»';

  @override
  String get reqOffersEmptyTitle => '«Ñô ôfféřš řîğĥţ ñôŵ ng ang mga»';

  @override
  String get reqOffersEmptyBody =>
      '«Ñôbôðÿ ĥáš á šţáñðîñğ ôfféř ôñ ţĥîš řéqûéšţ. Ŵé ŵîļļ ţéļļ ÿôû áš šôôñ áš ôñé ářřîvéš. ng ang mga sa ay at ito para ng ang»';

  @override
  String get reqOffersChooseFailed =>
      '«Ŵé çôûļð ñôţ çĥôôšé ţĥáţ ñôţářÿ. Ţĥéîř ôfféř máÿ ĥávé ĵûšţ bééñ ŵîţĥðřáŵñ — pûļļ ţô řéfřéšĥ áñð ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqOffersChoosing => '«Áššîğñîñğ ÿôûř ñôţářÿ… ng ang mga»';

  @override
  String get reqQuoteTitle => '«Ÿôûř přîçé ng ang»';

  @override
  String get reqQuoteWaiting =>
      '«Ÿôûř ñôţářÿ ĥáš ñôţ šéñţ á přîçé ÿéţ. Ŵé ŵîļļ ļéţ ÿôû ķñôŵ ŵĥéñ ţĥéÿ ðô. ng ang mga sa ay at ito para»';

  @override
  String get reqQuoteAccept => '«Áççépţ ţĥîš přîçé ng ang»';

  @override
  String get reqQuoteAccepted =>
      '«Přîçé áççépţéð. Ŵé ŵîļļ ţáķé ÿôû ţô páÿméñţ ñéxţ. ng ang mga sa ay at»';

  @override
  String get reqQuoteCancel => '«Ðéçļîñé ţĥîš přîçé ng ang mga»';

  @override
  String get reqQuoteNotItemisable =>
      '«Ţĥéšé ļîñéš ðôñ\'ţ áðð ûp ţô ţĥé ţôţáļ, šô ţĥîš přîçé çáñ\'ţ bé áççépţéð. Ášķ ţĥé ñôţářÿ ţô šéñð îţ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get reqQuoteCheckingTotal =>
      '«Ŵé\'řé çĥéçķîñğ ţĥé éxáçţ ţôţáļ béfôřé ÿôû páÿ. ng ang mga sa ay at»';

  @override
  String get reqCancelTitle => '«Çáñçéļ ţĥîš řéqûéšţ? ng ang mga»';

  @override
  String get reqCancelFree =>
      '«Ţĥîš ôñé îš fřéé ţô çáñçéļ. Áñÿţĥîñğ ÿôû ĥávé páîð çôméš báçķ áš çřéðîţ ÿôû çáñ ûšé ôñ ÿôûř ñéxţ bôôķîñğ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String reqCancelFee(String amount) {
    return '«Çáñçéļļîñğ çôšţš $amount. Ÿôû ářé ñôţ çĥářğéð ñôŵ — îţ îš áððéð ţô ÿôûř ñéxţ přîçé. ng ang mga sa ay at ito para ng»';
  }

  @override
  String reqCancelCredit(String amount) {
    return '«$amount ôf ŵĥáţ ÿôû ĥávé páîð çôméš báçķ áš çřéðîţ fôř ÿôûř ñéxţ bôôķîñğ. ng ang mga sa ay at ito para»';
  }

  @override
  String get reqCancelConfirm => '«Ÿéš, çáñçéļ îţ ng ang»';

  @override
  String get reqCancelDone => '«Ÿôûř řéqûéšţ îš çáñçéļļéð. ng ang mga»';

  @override
  String get reqCancelReason =>
      '«Çáñçéļļéð bÿ ţĥé çļîéñţ fřôm ţĥé ápp ng ang mga sa ay»';

  @override
  String get vidCheckLocation => '«Ŵĥéřé ÿôû ářé ng ang»';

  @override
  String get vidFixOutsideJurisdiction =>
      '«Á ñôţářÿ ĥéřé çáñ ôñļÿ áçţ ŵĥîļé ÿôû ářé îñ ţĥé Pĥîļîppîñéš. Ášķ ûš áñð ŵé ŵîļļ ţéļļ ÿôû ŵĥáţ ÿôûř ôpţîôñš ářé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidFixBehindVpn =>
      '«Ţûřñ ôff ÿôûř VPÑ áñð çĥéçķ áğáîñ — îţ ĥîðéš ŵĥéřé ÿôû řéáļļÿ ářé, áñð á ñôţářÿ ĥáš ţô ķñôŵ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get signingPresenceRequiredTitle => '«Ôñé šţép fîřšţ ng ang»';

  @override
  String get signingPresenceRequired =>
      '«Šţáñð ñéář ÿôûř ñôţářÿ áñð çômpļéţé ţĥé přéšéñçé çĥéçķ. Ţĥé ðôçûméñţ ôpéñš ôñçé ţĥáţ îš ðôñé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get signingScheduleNotOpenTitle => '«Ñôţ ôpéñ ÿéţ ng ang»';

  @override
  String get signingScheduleNotOpen =>
      '«Ÿôûř šîğñîñğ ŵîñðôŵ ĥášñ\'ţ ôpéñéð ÿéţ. Ţřÿ áğáîñ çļôšéř ţô ÿôûř áppôîñţméñţ ţîmé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get signingSessionNotActiveTitle => '«Ñôţ ÿéţ ng»';

  @override
  String get signingSessionNotActive =>
      '«Ÿôû çáñ šîğñ ôñçé ÿôûř ñôţářÿ šţářţš ţĥé šéššîôñ. Ţĥé ļîñķ šţáÿš váļîð ûñţîļ ţĥéñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get supChatOpenSigning => '«Ğô ţô šîğñîñğ ng ang»';

  @override
  String get supChatOpenLink => '«Ôpéñ ļîñķ ng ang»';

  @override
  String get supChatLinkFailed =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥáţ ļîñķ. Çôpÿ îţ îñţô ÿôûř břôŵšéř. ng ang mga sa ay at ito»';

  @override
  String get supChatTitle => '«Méššáğé ûš ng ang»';

  @override
  String get supChatEmpty =>
      '«Šáÿ ŵĥáţ îš ğôîñğ ŵřôñğ áñð šôméôñé ŵîļļ řépļÿ ĥéřé. ng ang mga sa ay at ito»';

  @override
  String get supChatField => '«Ÿôûř méššáğé ng ang»';

  @override
  String get supChatSend => '«Šéñð ng»';

  @override
  String get supChatSending => '«Šéñðîñğ… ng ang»';

  @override
  String get supChatFailed =>
      '«Ţĥáţ ðîð ñôţ šéñð. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ — ÿôûř ŵôřðš ářé šţîļļ ĥéřé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get supChatUnavailable =>
      '«Ñôbôðÿ îš ôñ çĥáţ řîğĥţ ñôŵ. Ļéávé ûš á méššáğé áñð ŵé\'ļļ ğéţ báçķ ţô ÿôû. ng ang mga sa ay at ito para ng»';

  @override
  String get supChatNoteFrom => '«Ñôţé ng»';

  @override
  String get notSupportReplyTitle => '«Šûppôřţ řépļîéð ng ang»';

  @override
  String get opsPlannedTitle => '«Pļáññéð máîñţéñáñçé ng ang mga»';

  @override
  String opsPlannedWindow(String start, String end) {
    return '«Ţĥé ápp ŵîļļ bé ûñáváîļábļé fřôm $start ţô $end. ng ang mga sa ay»';
  }

  @override
  String get payHandoffTitle =>
      '«Ÿôû\'řé ğôîñğ ţô ôûř páÿméñţ páğé ng ang mga sa»';

  @override
  String get payHandoffBody =>
      '«Ŵé\'ļļ ôpéñ á šéçûřé páğé ţô ţáķé ÿôûř páÿméñţ. Ŵĥéñ ÿôû\'řé ðôñé, çômé báçķ ĥéřé áñð ŵé\'ļļ ţéļļ ÿôû šţřáîğĥţ áŵáÿ ŵĥéţĥéř îţ ŵéñţ ţĥřôûğĥ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get payHandoffAction => '«Ğô ţô ţĥé páÿméñţ páğé ng ang mga»';

  @override
  String payAmount(String amount) {
    return '«Ÿôû\'řé páÿîñğ $amount ng ang»';
  }

  @override
  String get paySuccessTitle => '«Páîð — ţĥáñķ ÿôû ng ang»';

  @override
  String get paySuccessBody =>
      '«Ÿôûř páÿméñţ ŵéñţ ţĥřôûğĥ. Ŵé\'vé ţôļð ÿôûř ñôţářÿ áñð ÿôûř šéššîôñ îš çôñfîřméð. ng ang mga sa ay at ito para ng»';

  @override
  String payReference(String reference) {
    return '«Řéféřéñçé ñûmbéř $reference ng ang»';
  }

  @override
  String get payReferencePending =>
      '«Ÿôûř řéféřéñçé ñûmbéř îš ôñ îţš ŵáÿ — îţ ŵîļļ áppéář ôñ ÿôûř řéçéîpţ. ng ang mga sa ay at ito para»';

  @override
  String get payReceiptAction => '«Vîéŵ řéçéîpţ ng ang»';

  @override
  String get payRefunded => '«Ţĥîš páÿméñţ ŵáš řéfûñðéð. ng ang mga»';

  @override
  String get payFailedTitle =>
      '«Ţĥáţ páÿméñţ ðîðñ\'ţ ğô ţĥřôûğĥ ng ang mga sa»';

  @override
  String get payFailedBody =>
      '«Ñôţĥîñğ ĥáš bééñ çĥářğéð. Ÿôû çáñ ţřÿ áğáîñ, ôř ûšé á ðîfféřéñţ páÿméñţ méţĥôð. ng ang mga sa ay at ito para ng»';

  @override
  String get payRetryAction => '«Ţřÿ páÿîñğ áğáîñ ng ang»';

  @override
  String get payCancelledTitle =>
      '«Ÿôû ðîðñ\'ţ çômpļéţé ţĥé páÿméñţ ng ang mga sa»';

  @override
  String get payCancelledBody =>
      '«Ñôţĥîñğ ĥáš bééñ çĥářğéð. Ÿôûř řéqûéšţ îš šávéð — ÿôû çáñ páÿ ŵĥéñévéř ÿôû\'řé řéáðÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get payPendingTitle =>
      '«Ŵé\'řé çôñfîřmîñğ ÿôûř páÿméñţ ng ang mga sa»';

  @override
  String get payPendingBody =>
      '«Ÿôûř báñķ îš šţîļļ přôçéššîñğ ţĥîš. Îţ ûšûáļļÿ ţáķéš á féŵ môméñţš — ÿôû çáñ šţáÿ ĥéřé áñð ŵé\'ļļ ûpðáţé ţĥîš šçřééñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get payTimeoutTitle => '«Ŵé ðôñ\'ţ ĥávé áñ áñšŵéř ÿéţ ng ang mga»';

  @override
  String get payTimeoutBody =>
      '«Ÿôûř báñķ ĥášñ\'ţ ţôļð ûš éîţĥéř ŵáÿ. Ðôñ\'ţ páÿ áğáîñ — çĥéçķ ÿôûř méššáğéš fřôm ÿôûř báñķ, áñð ŵé\'ļļ émáîļ ÿôû áš šôôñ áš ŵé ķñôŵ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get payTimeoutCheck => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get payBackToRequest => '«Báçķ ţô mÿ řéqûéšţ ng ang mga»';

  @override
  String get payPolicyTitle =>
      '«Îf ÿôû ñééð ţô çáñçéļ ôř môvé ţĥîš ng ang mga sa»';

  @override
  String get payPolicyUnavailable =>
      '«Ŵé\'ļļ šĥôŵ ţĥé çáñçéļļáţîôñ áñð řéšçĥéðûļé ţéřmš ĥéřé béfôřé ÿôû páÿ. ng ang mga sa ay at ito para»';

  @override
  String get payPolicyAcknowledge =>
      '«Î ûñðéřšţáñð ţĥé çáñçéļļáţîôñ ţéřmš ng ang mga sa»';

  @override
  String get payUnavailableTitle =>
      '«Ŵé çáñ\'ţ ţáķé páÿméñţš îñ ţĥé ápp ÿéţ ng ang mga sa ay»';

  @override
  String get payUnavailableBody =>
      '«Páÿméñţ îšñ\'ţ šŵîţçĥéð ôñ ĥéřé ÿéţ. Ğéţ ĥéļp áñð ŵé\'ļļ ţáķé ÿôû ţĥřôûğĥ îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get payAlreadyPaid =>
      '«Ÿôû\'vé áļřéáðÿ páîð fôř ţĥîš. Ţĥéřé\'š ñôţĥîñğ môřé ţô ðô. ng ang mga sa ay at ito»';

  @override
  String get paySubmitting => '«Šéţţîñğ ûp ÿôûř páÿméñţ ng ang mga»';

  @override
  String get signHoldingTitle => '«Šîğñîñğ îš çômîñğ šôôñ ng ang mga»';

  @override
  String get signHoldingBody =>
      '«Ÿôû çĥôšé ţô šîğñ á ðôçûméñţ řáţĥéř ţĥáñ ĥávé ôñé ñôţářîžéð. Ŵé\'řé šţîļļ šéţţîñğ ţĥáţ pářţ ûp — îţ îšñ\'ţ řéáðÿ ÿéţ, áñð ŵé ðîðñ\'ţ ŵáñţ ţô šéñð ÿôû šôméŵĥéřé ţĥáţ ðôéšñ\'ţ ŵôřķ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get signHoldingNotarize =>
      '«Ĥávé á ðôçûméñţ ñôţářîžéð îñšţéáð ng ang mga sa»';

  @override
  String get signHoldingHelp => '«Ţáļķ ţô ûš ábôûţ šîğñîñğ ng ang mga»';

  @override
  String get invOpeningTitle => '«Ôpéñîñğ ÿôûř îñvîţáţîôñ ng ang mga»';

  @override
  String get invInvalidTitle =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥáţ îñvîţáţîôñ ng ang mga sa»';

  @override
  String get invInvalidBody =>
      '«Ţĥé ļîñķ máÿ ĥávé bééñ çôpîéð îñçômpļéţéļÿ. Ţřÿ ôpéñîñğ îţ áğáîñ fřôm ţĥé émáîļ, ôř ŵé çáñ ļôôķ îţ ûp fôř ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get invExpiredTitle => '«Ţĥáţ îñvîţáţîôñ ĥáš éxpîřéð ng ang mga»';

  @override
  String get invExpiredBody =>
      '«Îñvîţáţîôñš ðôñ\'ţ ļášţ fôřévéř. Ášķ ţĥé péřšôñ ŵĥô šéñţ îţ ţô šéñð á ñéŵ ôñé — îţ ôñļÿ ţáķéš ţĥém á môméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get invCompletedTitle => '«Ÿôû\'vé áļřéáðÿ šîğñéð ţĥîš ng ang mga»';

  @override
  String get invCompletedBody =>
      '«Ñôţĥîñğ môřé îš ñééðéð fřôm ÿôû. Ÿôû\'ļļ fîñð ţĥé ðôçûméñţ îñ ÿôûř ļîšţ. ng ang mga sa ay at ito para»';

  @override
  String get invRevokedTitle => '«Ţĥáţ îñvîţáţîôñ ŵáš ŵîţĥðřáŵñ ng ang mga sa»';

  @override
  String get invRevokedBody =>
      '«Ţĥé péřšôñ ŵĥô šéñţ îţ ĥáš çáñçéļļéð îţ. Îf ÿôû ŵéřé éxpéçţîñğ ţô šîğñ šôméţĥîñğ, ţĥéÿ\'ļļ ķñôŵ ŵĥÿ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get invMismatchTitle =>
      '«Ţĥîš îñvîţáţîôñ îš fôř á ðîfféřéñţ émáîļ ng ang mga sa ay»';

  @override
  String invMismatchBody(String invited, String current) {
    return '«Îţ ŵáš šéñţ ţô $invited, áñð ÿôû\'řé šîğñéð îñ áš $current. Šîğñ ôûţ áñð šîğñ îñ ŵîţĥ $invited ţô çôñţîñûé, ôř ášķ fôř á ñéŵ îñvîţáţîôñ ţô ţĥîš áððřéšš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';
  }

  @override
  String invMismatchBodyUnknownAccount(String invited) {
    return '«Îţ ŵáš šéñţ ţô $invited, áñð ÿôû\'řé šîğñéð îñ ŵîţĥ á ðîfféřéñţ áççôûñţ. Šîğñ ôûţ áñð šîğñ îñ ŵîţĥ $invited ţô çôñţîñûé, ôř ášķ fôř á ñéŵ îñvîţáţîôñ ţô ţĥîš áððřéšš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';
  }

  @override
  String invMismatchSwitch(String invited) {
    return '«Šîğñ îñ áš $invited ng ang»';
  }

  @override
  String get invUnavailableTitle =>
      '«Ŵé çáñ\'ţ ôpéñ îñvîţáţîôñš ÿéţ ng ang mga sa»';

  @override
  String get invUnavailableBody =>
      '«Ôpéñîñğ îñvîţáţîôñš fřôm á ļîñķ îšñ\'ţ fîñîšĥéð îñ ţĥé ápp ÿéţ. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ fîñð ţĥé ðôçûméñţ fôř ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get invPendingTitle => '«Šôméôñé ášķéð ÿôû ţô šîğñ ng ang mga»';

  @override
  String invPendingBody(String sender, String document) {
    return '«$sender šéñţ ÿôû $document ţô šîğñ. ng ang mga»';
  }

  @override
  String get invOpenAction => '«Ôpéñ ţĥé ðôçûméñţ ng ang»';

  @override
  String get invGetHelp => '«Ğéţ ĥéļp ŵîţĥ ţĥîš îñvîţáţîôñ ng ang mga sa»';

  @override
  String get vidLobbyTitle => '«Ÿôûř ñôţářÿ šéššîôñ îš řéáðÿ! ng ang mga sa»';

  @override
  String get vidLobbySubtitle =>
      '«Ÿôûř ñôţářÿ îš ñôŵ áváîļábļé. ng ang mga sa»';

  @override
  String get vidLobbyDuration =>
      '«Ţĥé šéššîôñ ûšûáļļÿ ţáķéš 10-15 mîñûţéš. ng ang mga sa ay»';

  @override
  String get vidLobbyJoin => '«Ĵôîñ šéššîôñ ng ang»';

  @override
  String get vidLobbyReschedule => '«Řéšçĥéðûļé ng ang»';

  @override
  String get vidLobbyChecksTitle =>
      '«Ļéţ\'š çĥéçķ évéřÿţĥîñğ ŵôřķš ng ang mga sa»';

  @override
  String get vidCheckCamera => '«Çáméřá ng»';

  @override
  String get vidCheckMicrophone => '«Mîçřôpĥôñé ng ang»';

  @override
  String get vidCheckConnection => '«Çôññéçţîôñ ng ang»';

  @override
  String get vidCheckBattery => '«Báţţéřÿ ng»';

  @override
  String get vidCheckPassed => '«Řéáðÿ ng»';

  @override
  String get vidCheckFailed => '«Ñééðš áţţéñţîôñ ng ang»';

  @override
  String get vidCheckUnknown => '«Ŵé çôûļðñ\'ţ çĥéçķ ţĥîš ng ang mga»';

  @override
  String get vidCheckChecking => '«Çĥéçķîñğ ng ang»';

  @override
  String get vidFixCameraDenied =>
      '«Ţûřñ ôñ çáméřá áççéšš fôř QĻéğáļ îñ Šéţţîñğš, ţĥéñ çômé báçķ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixMicrophoneDenied =>
      '«Ţûřñ ôñ mîçřôpĥôñé áççéšš fôř QĻéğáļ îñ Šéţţîñğš, ţĥéñ çômé báçķ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixCameraUnavailable =>
      '«Çļôšé áñÿ ôţĥéř ápp ţĥáţ mîğĥţ bé ûšîñğ ÿôûř çáméřá, ţĥéñ çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixMicrophoneUnavailable =>
      '«Ûñpļûğ áñÿ ĥéáðšéţ áñð çĥéçķ áğáîñ, ôř ûšé ţĥé áûðîô-ôñļÿ ôpţîôñ béļôŵ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixConnectionWeak =>
      '«Môvé çļôšéř ţô ÿôûř ŵîfî řôûţéř, ôř šŵîţçĥ ţô môbîļé ðáţá. ng ang mga sa ay at ito»';

  @override
  String get vidFixConnectionOffline =>
      '«Ÿôû\'řé ñôţ çôññéçţéð řîğĥţ ñôŵ. Řéçôññéçţ áñð ŵé\'ļļ çĥéçķ áğáîñ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixBatteryLow =>
      '«Pļûğ ÿôûř pĥôñé îñ béfôřé ÿôû šţářţ — vîðéô çáļļš ûšé á ļôţ ôf báţţéřÿ. ng ang mga sa ay at ito para»';

  @override
  String get vidFixUnknown =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ ţĥîš ôñé. Ÿôû çáñ šţîļļ ĵôîñ, áñð ŵé\'ļļ ĥéļp îf áñÿţĥîñğ ğôéš ŵřôñğ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidOpenSettings => '«Ôpéñ Šéţţîñğš ng ang»';

  @override
  String get vidCheckAgain => '«Çĥéçķ áğáîñ ng ang»';

  @override
  String get vidSelfViewTitle => '«Çáñ ÿôû šéé ÿôûřšéļf? ng ang mga»';

  @override
  String get vidSelfViewConfirm => '«Ÿéš, Î çáñ šéé mÿšéļf ng ang mga»';

  @override
  String get vidAudioTestTitle =>
      '«Šáÿ šôméţĥîñğ — çáñ ÿôû ĥéář îţ báçķ? ng ang mga sa ay»';

  @override
  String get vidAudioTestConfirm => '«Ÿéš, Î çôûļð ĥéář îţ ng ang mga»';

  @override
  String get vidReadinessPending =>
      '«Çôñfîřm ÿôû çáñ bé šééñ áñð ĥéářð béfôřé ĵôîñîñğ. ng ang mga sa ay at»';

  @override
  String vidReadinessBlockedBy(Object check) {
    return '«Fîx ţĥé $check çĥéçķ ábôvé béfôřé ĵôîñîñğ. ng ang mga sa ay»';
  }

  @override
  String get vidPoorConnectionTitle =>
      '«Ÿôûř çôññéçţîôñ ļôôķš ŵéáķ ng ang mga»';

  @override
  String get vidPoorConnectionBody =>
      '«Vîðéô máÿ fřééžé. Ÿôû çáñ ĵôîñ ŵîţĥ áûðîô ôñļÿ — ţĥé ñôţářÿ çáñ šţîļļ véřîfÿ ÿôû áñð ţĥé šéššîôñ šţîļļ çôûñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidNoCameraTitle => '«Ñô çáméřá áváîļábļé ng ang mga»';

  @override
  String get vidNoCameraBody =>
      '«Ÿôû çáñ ĵôîñ ŵîţĥ áûðîô ôñļÿ. Ţĥé ñôţářÿ çáñ šţîļļ véřîfÿ ÿôû áñð ţĥé šéššîôñ šţîļļ çôûñţš. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidAudioOnlyConfirmAudio =>
      '«Çôñfîřm ÿôû çáñ bé ĥéářð béfôřé ĵôîñîñğ. ng ang mga sa ay»';

  @override
  String get vidAudioOnlyJoin => '«Ĵôîñ ŵîţĥ áûðîô ôñļÿ ng ang mga»';

  @override
  String get vidCheckLiveness => '«Îðéñţîţÿ çĥéçķ ng ang»';

  @override
  String get vidFixLivenessRequired =>
      '«Á qûîçķ šéļfîé çôñfîřmš ÿôû\'řé ţĥé áççôûñţ ĥôļðéř. Ÿôûř ñôţářÿ çáñ\'ţ šţářţ ŵîţĥôûţ îţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidFixLivenessRefused =>
      '«Ţĥáţ çĥéçķ ðîðñ\'ţ pášš. Ţřÿ áğáîñ šôméŵĥéřé břîğĥţéř, ŵîţĥ ÿôûř fáçé fûļļÿ îñ fřámé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidLivenessVerify => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get vidLivenessOpening => '«Ôpéñîñğ… ng ang»';

  @override
  String get vidLivenessCouldNotOpen =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé îðéñţîţÿ çĥéçķ. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ ĥéļp ÿôû ţĥřôûğĥ îţ. ng ang mga sa ay at ito para ng»';

  @override
  String get vidLivenessPassed =>
      '«Îðéñţîţÿ çôñfîřméð. Ÿôû çáñ ĵôîñ ñôŵ. ng ang mga sa ay»';

  @override
  String get vidLobbyGateBlockedTitle =>
      '«Ŵé çáñ\'ţ ļéţ ÿôû îñţô ţĥîš šéššîôñ ng ang mga sa»';

  @override
  String get vidLobbyGateBlockedBody =>
      '«Šôméţĥîñğ ábôûţ ţĥîš šéššîôñ méáñš ŵé çáñ\'ţ ļéţ ÿôû îñ řîğĥţ ñôŵ. Ğéţ îñ ţôûçĥ áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidLobbyUnavailableTitle =>
      '«Ŵé çôûļðñ\'ţ šţářţ ÿôûř šéššîôñ ng ang mga sa»';

  @override
  String get vidLobbyUnavailableBody =>
      '«Šôméţĥîñğ šţôppéð ûš ôpéñîñğ ţĥé vîðéô. Ţřÿ áğáîñ îñ á môméñţ — îf îţ ķéépš ĥáppéñîñğ, ğéţ îñ ţôûçĥ áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidLobbyEndedTitle => '«Ţĥîš šéššîôñ ĥáš éñðéð ng ang mga»';

  @override
  String get vidLobbyEndedBody =>
      '«Ÿôûř ñôţářÿ áļřéáðÿ fîñîšĥéð ţĥîš šéššîôñ. Îf ÿôûř ðôçûméñţ îš šţîļļ béîñğ přépářéð, ÿôû\'ļļ fîñð îţ îñ Ðôçûméñţš ôñçé îţ\'š řéáðÿ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get vidLobbyGoToDocuments => '«Ğô ţô Ðôçûméñţš ng ang»';

  @override
  String get vidControlCameraUnavailable => '«Ñô çáméřá ng ang»';

  @override
  String get vidAudioOnlyNotice =>
      '«Áûðîô ôñļÿ — ţĥîš ðévîçé ĥáš ñô çáméřá ŵé çáñ ûšé. Ÿôûř ñôţářÿ çáñ šţîļļ ĥéář ÿôû, áñð ţĥé šéššîôñ šţîļļ çôûñţš. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidControlMicUnavailable => '«Ñô mîçřôpĥôñé ng ang»';

  @override
  String get vidNoMediaNotice =>
      '«Ţĥîš ðévîçé çáñ\'ţ šéñð áûðîô ôř vîðéô. Ÿôû\'řé îñ ţĥé šéššîôñ áñð çáñ šéé áñð ĥéář ÿôûř ñôţářÿ — ğéţ îñ ţôûçĥ îf ÿôû ñééð ţô špéáķ ţô ţĥém. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get vidNotaryNotJoinedTitle =>
      '«Ŵáîţîñğ fôř ÿôûř ñôţářÿ ţô ĵôîñ ng ang mga sa»';

  @override
  String get vidNotaryNotJoinedBody =>
      '«Ÿôû\'řé çôññéçţéð áñð îñ ţĥé řîğĥţ pļáçé. Ţĥéÿ\'ļļ áppéář ĥéřé áš šôôñ áš ţĥéÿ ĵôîñ — pļéášé šţáÿ ôñ ţĥîš šçřééñ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidShareServiceTitle => '«Šĥářîñğ ÿôûř šçřééñ ng ang mga»';

  @override
  String get vidShareServiceBody =>
      '«Ÿôûř ñôţářîáļ šéššîôñ çáñ šéé ÿôûř šçřééñ. Ţáp Šţôp šĥářîñğ îñ ţĥé šéššîôñ ţô éñð îţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidControlShare => '«Šĥářé šçřééñ ng ang»';

  @override
  String get vidControlStopShare => '«Šţôp šĥářîñğ ng ang»';

  @override
  String get vidOwnScreenShareNotice =>
      '«Ÿôû ářé šĥářîñğ ÿôûř šçřééñ ng ang mga»';

  @override
  String get vidScreenShareNotice =>
      '«Ÿôûř ñôţářÿ îš šĥářîñğ ţĥéîř šçřééñ ng ang mga sa»';

  @override
  String get vidSwapToCamera => '«Šĥôŵ ÿôûř ñôţářÿ îñšţéáð ng ang mga»';

  @override
  String get vidSwapToScreen =>
      '«Šĥôŵ ţĥé šĥářéð šçřééñ îñšţéáð ng ang mga sa»';

  @override
  String get vidChatOpen => '«Méššáğéš ng ang»';

  @override
  String vidChatUnread(int count) {
    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$count ûñřéáð méššáğéš',
      one: '1 ûñřéáð méššáğé',
    );
    return '«$_temp0 ng ang mga sa ay»';
  }

  @override
  String get vidChatEmpty =>
      '«Ñô méššáğéš ÿéţ. Áñÿţĥîñğ ÿôûř ñôţářÿ ţÿpéš ðûřîñğ ţĥé šéššîôñ áppéářš ĥéřé. ng ang mga sa ay at ito para ng»';

  @override
  String get vidChatHint => '«Ţÿpé á méššáğé ng ang»';

  @override
  String get vidChatSend => '«Šéñð ng»';

  @override
  String get vidChatClose => '«Çļôšé méššáğéš ng ang»';

  @override
  String get vidChatFailed =>
      '«Ţĥáţ méššáğé ðîðñ\'ţ šéñð. Çĥéçķ ÿôûř çôññéçţîôñ áñð ţřÿ áğáîñ — ñôţĥîñğ ÿôû ţÿpéð ĥáš bééñ ļôšţ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidSignNow => '«Šîğñ ñôŵ ng ang»';

  @override
  String get vidSignRefusedUnknown =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ÿôûř šîğñîñğ ļîñķ ĵûšţ ÿéţ. Ÿôûř ñôţářÿ îš šţîļļ ĥéřé — ášķ ţĥém, áñð ţĥéÿ çáñ šţářţ îţ fřôm ţĥéîř šîðé. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidSignSheetTitle => '«Šîğñ ţĥîš ðôçûméñţ ng ang mga»';

  @override
  String get vidSignAcknowledgeTitle => '«Béfôřé ÿôû šîğñ ng ang»';

  @override
  String get vidSignAcknowledgeClose => '«Çļôšé ţĥîš šţáţéméñţ ng ang mga»';

  @override
  String get vidSignAcknowledgeConfirm => '«Î áçķñôŵļéðğé ţĥîš ng ang mga»';

  @override
  String get vidSignAcknowledgeMissing =>
      '«Ŵé çôûļðñ\'ţ ļôáð ţĥé šţáţéméñţ ÿôû ñééð ţô áçķñôŵļéðğé. Ğéţ îñ ţôûçĥ — ÿôûř ñôţářÿ çáñ çôñţîñûé ţĥîš ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidSignAcknowledging =>
      '«Řéçôřðîñğ ÿôûř áçķñôŵļéðğéméñţ… ng ang mga sa»';

  @override
  String get vidSignOpening => '«Ôpéñîñğ ţĥé šîğñîñğ páğé… ng ang mga»';

  @override
  String get vidSignFailed =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé šîğñîñğ páğé. Ÿôûř ñôţářÿ îš šţîļļ ĥéřé — ğéţ îñ ţôûçĥ áñð ţĥéÿ\'ļļ çôñţîñûé ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSignClose => '«Çļôšé šîğñîñğ ng ang»';

  @override
  String get vidSignNotReady =>
      '«Ÿôûř ñôţářÿ ĥášñ\'ţ šţářţéð šîğñîñğ ÿéţ. Ţĥéÿ\'ļļ ášķ ŵĥéñ ţĥé ðôçûméñţ îš řéáðÿ. ng ang mga sa ay at ito para ng»';

  @override
  String vidSignWaitingTurn(String name) {
    return '«Ŵáîţîñğ fôř $name ţô šîğñ fîřšţ. Ŵé\'ļļ ţéļļ ÿôû ţĥé môméñţ îţ\'š ÿôûř ţûřñ. ng ang mga sa ay at ito para»';
  }

  @override
  String get vidSignWaitingTurnUnknown =>
      '«Áñôţĥéř šîğñéř îš ğôîñğ fîřšţ. Ŵé\'ļļ ţéļļ ÿôû ţĥé môméñţ îţ\'š ÿôûř ţûřñ. ng ang mga sa ay at ito para»';

  @override
  String vidSignProgress(num signed, num total) {
    return '«$signed ôf $total šîğñáţûřéš ðôñé ng ang mga»';
  }

  @override
  String get vidSignRecording => '«Řéçôřðîñğ ÿôûř šîğñáţûřé… ng ang mga»';

  @override
  String get vidSignRecorded =>
      '«Ÿôûř šîğñáţûřé îš řéçôřðéð. Ţĥé ñéxţ šîğñéř çáñ ğô áĥéáð. ng ang mga sa ay at ito»';

  @override
  String get vidSignNotRecorded =>
      '«Ţĥé šîğñîñğ páğé çļôšéð ŵîţĥôûţ řéçôřðîñğ á šîğñáţûřé. Ñôţĥîñğ îš ļôšţ — ÿôû çáñ ôpéñ îţ áñð šîğñ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSignDeclinedByParty =>
      '«Šôméôñé ðéçļîñéð ţĥîš ðôçûméñţ, šô îţ çáñ\'ţ bé ñôţářîšéð. Ÿôûř ñôţářÿ îš šţîļļ ĥéřé áñð ŵîļļ éxpļáîñ ŵĥáţ ĥáppéñš ñéxţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidSignWaitingNotary =>
      '«Ÿôûř šîğñáţûřé îš řéçôřðéð. Ÿôûř ñôţářÿ îš šîğñîñğ ñôŵ, áñð ţĥé ñôţářîáļ bôôķ ôpéñš šţřáîğĥţ áfţéř. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get vidDocumentPreparing =>
      '«Ğéţţîñğ ÿôûř ñôţářîšéð ðôçûméñţ… ng ang mga sa»';

  @override
  String get vidDocumentReady =>
      '«Ÿôûř ñôţářîšéð ðôçûméñţ îš řéáðÿ ţô šávé ôř šĥářé. ng ang mga sa ay at»';

  @override
  String get vidSignAllDone =>
      '«Évéřÿôñé ĥáš šîğñéð. Ÿôûř ñôţářÿ îš çômpļéţîñğ ţĥé ñôţářîšáţîôñ ñôŵ. ng ang mga sa ay at ito para»';

  @override
  String get vidSignAwaitingPlot =>
      '«Ţĥé ñôţářÿ îš šţîļļ šéţţîñğ ûp ŵĥéřé ţĥé šîğñáţûřéš ğô. Ÿôûř bûţţôñ áppéářš ĥéřé ţĥé môméñţ îţ\'š řéáðÿ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get vidSignNotAssigned =>
      '«Ÿôû\'řé ñôţ ôñé ôf ţĥé šîğñéřš ôñ ţĥîš ðôçûméñţ, šô ţĥéřé\'š ñôţĥîñğ fôř ÿôû ţô šîğñ. Ÿôû çáñ šţáÿ îñ ţĥé šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidSignMarkFailed =>
      '«Ÿôû\'vé šîğñéð, bûţ ŵé çôûļðñ\'ţ ţéļļ ÿôûř ñôţářÿ. Ţĥéÿ\'řé šţîļļ ĥéřé — ļéţ ţĥém ķñôŵ, áñð ţĥéÿ çáñ môvé ţĥé šéššîôñ ôñ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get enbTitle => '«Ñôţářîáļ bôôķ éñţřÿ ng ang mga»';

  @override
  String get enbClose => '«Çļôšé ñôţářîáļ bôôķ éñţřÿ ng ang mga»';

  @override
  String enbEntryOf(String entryNumber, String documentTitle) {
    return '«Éñţřÿ $entryNumber — $documentTitle ng ang»';
  }

  @override
  String get enbRolePrincipal => '«Přîñçîpáļ ng ang»';

  @override
  String get enbRoleWitness => '«Ŵîţñéšš ng»';

  @override
  String enbCoversAll(int count) {
    return '«Šîğñîñğ ĥéřé řéçôřðš áļļ $count ôf ÿôûř éñţřîéš îñ ţĥîš šéššîôñ áţ ôñçé. ng ang mga sa ay at ito para»';
  }

  @override
  String get enbAcknowledge =>
      '«Î ĥávé řéáð áñð áçķñôŵļéðğé ţĥé fôřéğôîñğ šţáţéméñţ. ng ang mga sa ay at ito»';

  @override
  String get enbUsesDocumentSignature =>
      '«Ţĥé šîğñáţûřé ÿôû máðé ôñ ţĥé ðôçûméñţ îš ûšéð fôř ţĥîš éñţřÿ ţôô. Ÿôû ðôñ\'ţ ñééð ţô ðřáŵ îţ áğáîñ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get enbSubmit => '«Šîğñ ţĥé bôôķ éñţřÿ ng ang mga»';

  @override
  String get enbSubmitting => '«Řéçôřðîñğ ÿôûř šîğñáţûřé… ng ang mga»';

  @override
  String get enbNeedsAcknowledgement =>
      '«Ţîçķ ţĥé bôx ábôvé ţô çôñfîřm ÿôû\'vé řéáð ţĥé šţáţéméñţ. ng ang mga sa ay at ito»';

  @override
  String get enbNeedsSignature =>
      '«Ðřáŵ ÿôûř šîğñáţûřé ábôvé, ţĥéñ çĥôôšé \"Ûšé ţĥîš šîğñáţûřé\". ng ang mga sa ay at ito»';

  @override
  String get enbNothingPending =>
      '«Ţĥéřé\'š ñôţĥîñğ ŵáîţîñğ fôř ÿôûř šîğñáţûřé îñ ţĥé ñôţářîáļ bôôķ. ng ang mga sa ay at ito para»';

  @override
  String get enbNextStep =>
      '«Ÿôûř ðôçûméñţ šîğñáţûřé îš řéçôřðéð. Ôñé šţép ļéfţ: ţĥé ñôţářîáļ bôôķ éñţřÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get enbOpen => '«Šîğñ ţĥé ñôţářîáļ bôôķ ng ang mga»';

  @override
  String get enbSignatureLost =>
      '«Ŵé çôûļðñ\'ţ šávé ţĥé šîğñáţûřé ÿôû ðřéŵ. Çļéář îţ áñð ðřáŵ îţ ôñçé môřé. ng ang mga sa ay at ito para»';

  @override
  String get enbSigned =>
      '«Ÿôûř ñôţářîáļ bôôķ éñţřÿ îš šîğñéð. Ţĥáţ\'š évéřÿţĥîñğ ÿôû ñééðéð ţô ðô. ng ang mga sa ay at ito para»';

  @override
  String get vidSessionTitle => '«Ñôţářÿ Šéššîôñ ng ang»';

  @override
  String get vidSessionSecure => '«Šéçûřé ng»';

  @override
  String vidSessionElapsed(String duration) {
    return '«Îñ šéššîôñ fôř $duration ng ang»';
  }

  @override
  String get vidControlMute => '«Mûţé ng»';

  @override
  String get vidControlUnmute => '«Ûñmûţé ng»';

  @override
  String get vidControlCamera => '«Çáméřá ng»';

  @override
  String get vidControlCameraOff => '«Çáméřá ôff ng ang»';

  @override
  String get vidControlSpeaker => '«Špéáķéř ng»';

  @override
  String get vidControlHelp => '«Ĥéļp ng»';

  @override
  String get vidControlEnd => '«Éñð ng»';

  @override
  String get vidLeaveTitle => '«Ļéávé ţĥîš šéššîôñ? ng ang mga»';

  @override
  String get vidLeaveConsequence =>
      '«Ţĥé ñôţářîžáţîôñ îšñ\'ţ fîñîšĥéð. Îf ÿôû ļéávé ñôŵ ÿôû\'ļļ ñééð ţô řéĵôîñ ôř bôôķ áğáîñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidLeaveConfirm => '«Ļéávé ţĥé šéššîôñ ng ang»';

  @override
  String get vidLeaveStay => '«Šţáÿ îñ ţĥé šéššîôñ ng ang mga»';

  @override
  String get vidReconnectingTitle => '«Řéçôññéçţîñğ… ng ang»';

  @override
  String get vidReconnectingBody =>
      '«Ÿôûř çôññéçţîôñ ðřôppéð. Ŵé\'řé ğéţţîñğ ÿôû báçķ îñ — šţáÿ ôñ ţĥîš šçřééñ. Ÿôûř áppôîñţméñţ îš šáfé. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String vidReconnectingAttempt(num attempt, num total) {
    return '«Áţţémpţ $attempt ôf $total ng ang»';
  }

  @override
  String get vidNotaryDroppedTitle =>
      '«Ÿôûř ñôţářÿ\'š çôññéçţîôñ ðřôppéð ng ang mga sa»';

  @override
  String get vidNotaryDroppedBody =>
      '«Ţĥîš ĥáppéñš šôméţîméš. Ţĥéÿ\'řé řéĵôîñîñğ — pļéášé ŵáîţ ĥéřé. Ÿôûř áppôîñţméñţ îš šáfé. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidReconnectFailedTitle =>
      '«Ŵé çôûļðñ\'ţ ğéţ ÿôû báçķ îñ ng ang mga»';

  @override
  String get vidReconnectFailedBody =>
      '«Ÿôûř áppôîñţméñţ ĥášñ\'ţ bééñ ļôšţ. Řéĵôîñ ŵĥéñ ÿôû\'řé řéáðÿ, ôř ŵé çáñ ĥéļp ÿôû řébôôķ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidRejoin => '«Řéĵôîñ ţĥé šéššîôñ ng ang mga»';

  @override
  String get vidRecordingTitle =>
      '«Ţĥîš šéššîôñ ŵîļļ bé řéçôřðéð ng ang mga sa»';

  @override
  String get vidRecordingBody =>
      '«Ţĥé Řûļéš ôñ Éļéçţřôñîç Ñôţářîžáţîôñ řéqûîřé ţĥé ñôţářÿ ţô řéçôřð ţĥé šéššîôñ áñð ķéép îţ. Ţĥé řéçôřðîñğ béļôñğš ţô ţĥé ñôţářÿ, ñôţ ţô ÿôû ôř ţô ûš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get vidRecordingAcknowledge =>
      '«Î ûñðéřšţáñð ţĥîš šéššîôñ ŵîļļ bé řéçôřðéð ng ang mga sa ay»';

  @override
  String get vidBatteryLowTitle => '«Ÿôûř báţţéřÿ îš ğéţţîñğ ļôŵ ng ang mga»';

  @override
  String get vidBatteryLowBody =>
      '«Pļûğ îñ îf ÿôû çáñ. Îf ÿôûř pĥôñé ðîéš ÿôû çáñ řéĵôîñ — ţĥé áppôîñţméñţ ŵôñ\'ţ bé ļôšţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get vidSignTitle => '«Řévîéŵ & Šîğñ ng ang»';

  @override
  String get vidSignAdd => '«Áðð mÿ šîğñáţûřé ng ang»';

  @override
  String get vidSignLater => '«Î\'ļļ šîğñ ļáţéř ng ang»';

  @override
  String get vidSignClear => '«Çļéář áñð šţářţ áğáîñ ng ang mga»';

  @override
  String get vidSignConfirm => '«Ûšé ţĥîš šîğñáţûřé ng ang mga»';

  @override
  String get vidSignEmptyReason =>
      '«Ðřáŵ ÿôûř šîğñáţûřé ábôvé, ţĥéñ ŵé\'ļļ šávé îţ. ng ang mga sa ay at»';

  @override
  String get vidSignInstruction =>
      '«Šîğñ îñšîðé ţĥé bôx ŵîţĥ ÿôûř fîñğéř. Ţáķé ÿôûř ţîmé — ÿôû çáñ çļéář îţ áñð šţářţ áğáîñ áš ôfţéñ áš ÿôû ļîķé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get vidSignSemantics =>
      '«Šîğñáţûřé ářéá. Ðřáŵ ŵîţĥ ÿôûř fîñğéř. ng ang mga sa ay»';

  @override
  String get vidSignTapAlternative =>
      '«Îf ðřáŵîñğ îš ðîffîçûļţ, ášķ ţĥé ñôţářÿ áñð ţĥéÿ\'ļļ ĥéļp ÿôû áñôţĥéř ŵáÿ. ng ang mga sa ay at ito para ng»';

  @override
  String get vidDocCtcRequired =>
      '«Ţô vîéŵ ÿôûř ñôţářîžéð ðôçûméñţ, ášķ ÿôûř ñôţářÿ ţô áppřôvé á çéřţîfîéð ţřûé çôpÿ. Ÿôûř šîğñáţûřé îš řéçôřðéð éîţĥéř ŵáÿ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidDocCtcPaymentRequired =>
      '«Ÿôûř çéřţîfîéð ţřûé çôpÿ îš áppřôvéð — îţ ôpéñš ôñçé îţš féé îš páîð. ng ang mga sa ay at ito para»';

  @override
  String get vidDocSessionFeeRequired =>
      '«Ÿôûř ñôţářîžéð ðôçûméñţ ôpéñš ôñçé ţĥé šéššîôñ féé îš šéţţļéð. ng ang mga sa ay at ito para»';

  @override
  String get vidEndedTitle => '«Ÿôûř šéššîôñ îš fîñîšĥéð ng ang mga»';

  @override
  String get vidEndedBody =>
      '«Ţĥé ñôţářÿ îš çômpļéţîñğ ÿôûř ðôçûméñţ ñôŵ. Ŵé\'ļļ ñôţîfÿ ÿôû ţĥé môméñţ îţ\'š řéáðÿ, áñð ÿôû\'ļļ fîñð îţ îñ ÿôûř ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String vidEndedWhen(String window) {
    return '«Ţĥîš ûšûáļļÿ ţáķéš $window. ng ang mga»';
  }

  @override
  String get vidSessionUnavailableTitle =>
      '«Ŵé çôûļðñ\'ţ šţářţ ţĥîš šéššîôñ ng ang mga sa»';

  @override
  String get vidSessionUnavailableBody =>
      '«Ţĥé vîðéô ŵôûļðñ\'ţ ôpéñ. Ğô báçķ ţô ÿôûř ðôçûméñţ áñð ĵôîñ áğáîñ — îf îţ ķéépš ĥáppéñîñğ, ğéţ îñ ţôûçĥ áñð ŵé\'ļļ šôřţ îţ ôûţ ŵîţĥ ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get notCentreSubtitle =>
      '«Šţáÿ ûp ţô ðáţé ŵîţĥ ÿôûř ñôţářÿ áçţîvîţÿ, ðôçûméñţš, áñð môřé. ng ang mga sa ay at ito para»';

  @override
  String get msgTitle => '«Méššáğéš ng ang»';

  @override
  String get msgEmptyTitle => '«Ñô méššáğéš ÿéţ ng ang»';

  @override
  String get msgEmptyBody =>
      '«Ŵĥéñ ÿôûř ñôţářÿ ôř ţĥé QĻéğáļ ţéám ŵřîţéš ţô ÿôû, ţĥé çôñvéřšáţîôñ áppéářš ĥéřé. ng ang mga sa ay at ito para ng ang»';

  @override
  String msgUnreadBadge(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString ûñřéáð',
      one: '1 ûñřéáð',
    );
    return '«$_temp0 ng ang mga»';
  }

  @override
  String get msgNoPreview => '«Ñô méššáğéš ÿéţ ng ang»';

  @override
  String get notCaughtUp => '«Ÿôû\'řé áļļ çáûğĥţ ûp! ng ang mga»';

  @override
  String notUnreadCount(num count) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    String _temp0 = intl.Intl.pluralLogic(
      count,
      locale: localeName,
      other: '$countString ñéŵ ñôţîfîçáţîôñš',
      one: '1 ñéŵ ñôţîfîçáţîôñ',
    );
    return '«$_temp0 ng ang mga sa ay»';
  }

  @override
  String get notCentreTitle => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get notMarkAllRead => '«Mářķ áļļ áš řéáð ng ang»';

  @override
  String get notSectionToday => '«Ţôðáÿ ng»';

  @override
  String get notSectionEarlier => '«Éářļîéř ng»';

  @override
  String get notUnread => '«Ûñřéáð ng»';

  @override
  String get notRead => '«Řéáð ng»';

  @override
  String get notEmptyTitle => '«Ñôţĥîñğ ţô çáţçĥ ûp ôñ ng ang mga»';

  @override
  String get notEmptyBody =>
      '«Ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ ôř ÿôûř ðôçûméñţ ářřîvéš, ŵé\'ļļ ţéļļ ÿôû ĥéřé. ng ang mga sa ay at ito para»';

  @override
  String get notPrePromptTitle => '«Šĥáļļ ŵé ļéţ ÿôû ķñôŵ? ng ang mga»';

  @override
  String get notPrePromptBody =>
      '«Ŵé\'ļļ šéñð ÿôû á méššáğé ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ áñð ŵĥéñ ÿôûř ðôçûméñţ ářřîvéš. Ñôţĥîñğ éļšé — ñô ôfféřš, ñô řémîñðéřš ÿôû ðîðñ\'ţ ášķ fôř. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get notPrePromptAllow => '«Ÿéš, ţéļļ mé ng ang»';

  @override
  String get notPrePromptDecline => '«Ñôţ ñôŵ ng»';

  @override
  String get notCategorySession => '«Ÿôûř ñôţářÿ šéššîôñ ng ang mga»';

  @override
  String get notCategoryDocument => '«Ÿôûř ðôçûméñţš ng ang»';

  @override
  String get notCategoryInvitation => '«Îñvîţáţîôñš ţô šîğñ ng ang mga»';

  @override
  String get notCategoryMessage => '«Méššáğéš ng ang»';

  @override
  String get notCategoryAccount => '«Ÿôûř áççôûñţ ng ang»';

  @override
  String get notQuietHours => '«Qûîéţ ĥôûřš ng ang»';

  @override
  String notQuietHoursRange(String from, String to) {
    return '«Ñô méššáğéš béţŵééñ $from áñð $to. ng ang mga»';
  }

  @override
  String get notQuietHoursOverride =>
      '«Ŵé\'ļļ šţîļļ ţéļļ ÿôû ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ — ţĥáţ ôñé çáñ\'ţ ŵáîţ. ng ang mga sa ay at ito para»';

  @override
  String notMessageFrom(String peer) {
    return '«Ñéŵ méššáğé fřôm $peer ng ang»';
  }

  @override
  String notMessagesFrom(num count, String peer) {
    final intl.NumberFormat countNumberFormat = intl.NumberFormat.compact(
      locale: localeName,
    );
    final String countString = countNumberFormat.format(count);

    return '«$countString ûñřéáð méššáğéš fřôm $peer ng ang mga»';
  }

  @override
  String get notMessageFromUnknown => '«Ñéŵ méššáğé ng ang»';

  @override
  String get notMessageArrivedTitle => '«Ñéŵ méššáğé ng ang»';

  @override
  String get notMessageArrivedBody =>
      '«Ţĥé Q-Ļéğáļ ţéám šéñţ ÿôû á méššáğé. ng ang mga sa ay»';

  @override
  String get notLockScreenTitle => '«QĻéğáļ ng»';

  @override
  String get notLockScreenBody =>
      '«Ÿôû ĥávé á ñéŵ méššáğé. Ôpéñ QĻéğáļ ţô řéáð îţ. ng ang mga sa ay at»';

  @override
  String get notUnavailableTitle =>
      '«Ŵé çáñ\'ţ šéñð ÿôû méššáğéš ÿéţ ng ang mga sa»';

  @override
  String get notUnavailableBody =>
      '«Šéñðîñğ ñôţîfîçáţîôñš îšñ\'ţ šŵîţçĥéð ôñ ÿéţ. Ķéép áñ éÿé ôñ ÿôûř ðôçûméñţš ļîšţ — évéřÿţĥîñğ šĥôŵš ûp ţĥéřé ţôô. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get delCompletedTitle => '«Ÿôû\'řé áļļ šéţ! 🎉 ng ang mga»';

  @override
  String get delCompletedBody =>
      '«Ÿôûř ðôçûméñţ ĥáš bééñ šûççéššfûļļÿ ñôţářîžéð. ng ang mga sa ay at»';

  @override
  String get delViewDocument => '«Vîéŵ ðôçûméñţ ng ang»';

  @override
  String get delDownload => '«Ðôŵñļôáð ng ang»';

  @override
  String get delShare => '«Šĥářé ng»';

  @override
  String get delBackToHome => '«Báçķ ţô Ĥômé ng ang»';

  @override
  String get delDocumentTitle => '«Ÿôûř ñôţářîžéð ðôçûméñţ ng ang mga»';

  @override
  String get delDetailsHeading => '«Ñôţářîáļ ðéţáîļš ng ang»';

  @override
  String get delDetailNotary => '«Ñôţářîžéð bÿ ng ang»';

  @override
  String get delDetailDate => '«Ðáţé ñôţářîžéð ng ang»';

  @override
  String get delDetailActNumber => '«Áçţ ñûmbéř ng ang»';

  @override
  String get delRegisterHeading => '«Ñôţářîáļ řéğîšţéř éñţřÿ ng ang mga»';

  @override
  String get delRegisterDoc => '«Ðôç. Ñô. ng ang»';

  @override
  String get delRegisterPage => '«Páğé Ñô. ng ang»';

  @override
  String get delRegisterBook => '«Bôôķ Ñô. ng ang»';

  @override
  String get delRegisterSeries => '«Šéřîéš ôf ng ang»';

  @override
  String get delVerificationHeading => '«Přôôf ţĥîš îš řéáļ ng ang mga»';

  @override
  String get delVerificationReference => '«Véřîfîçáţîôñ çôðé ng ang»';

  @override
  String get delVerificationExplainer =>
      '«Áñÿôñé çáñ éñţéř ţĥîš çôðé ôñ ţĥé QĻéğáļ ŵébšîţé ţô çôñfîřm ţĥîš ðôçûméñţ ŵáš ñôţářîžéð — ŵîţĥôûţ ôpéñîñğ ţĥé ðôçûméñţ îţšéļf. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get delCopyReference => '«Çôpÿ çôðé ng ang»';

  @override
  String get delCopiedConfirmation => '«Çôðé çôpîéð. ng ang»';

  @override
  String get delCheckNow => '«Çĥéçķ îţ ñôŵ ng ang»';

  @override
  String get delVerifiedTitle => '«Çôñfîřméð ñôţářîžéð ng ang mga»';

  @override
  String delVerifiedBody(String notary, String date) {
    return '«Ţĥé řéğîšţřÿ çôñfîřmš ţĥîš ðôçûméñţ ŵáš ñôţářîžéð bÿ $notary ôñ $date. ng ang mga sa ay at ito»';
  }

  @override
  String get delNotVerifiedTitle =>
      '«Ţĥîš ðôéš ñôţ máţçĥ ţĥé řéğîšţřÿ ng ang mga sa»';

  @override
  String get delNotVerifiedBody =>
      '«Ţĥé řéğîšţřÿ ĥáš ñô řéçôřð máţçĥîñğ ţĥîš çôðé, ôř ţĥé ðôçûméñţ ĥáš çĥáñğéð šîñçé îţ ŵáš ñôţářîžéð. Çôñţáçţ ûš béfôřé řéļÿîñğ ôñ îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get delUncheckedTitle => '«Ŵé çôûļðñ\'ţ çĥéçķ ĵûšţ ñôŵ ng ang mga»';

  @override
  String get delUncheckedBody =>
      '«Ţĥîš ðôéšñ\'ţ méáñ áñÿţĥîñğ îš ŵřôñğ ŵîţĥ ÿôûř ðôçûméñţ — ţĥé véřîfîçáţîôñ šéřvîçé ðîðñ\'ţ áñšŵéř. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get delChecking =>
      '«Çĥéçķîñğ ţĥîš çôðé áğáîñšţ ţĥé řéğîšţřÿ… ng ang mga sa ay»';

  @override
  String get delOfflineNotice =>
      '«Ÿôû\'řé ôffļîñé. Ÿôû çáñ šţîļļ řéáð ţĥîš ðôçûméñţ; çĥéçķîñğ ţĥé çôðé ñééðš á çôññéçţîôñ. ng ang mga sa ay at ito para ng ang»';

  @override
  String delDownloadedAt(String date) {
    return '«Šávéð ţô ţĥîš pĥôñé ôñ $date ng ang mga»';
  }

  @override
  String get docPreviewDownloading => '«Šávîñğ… ng»';

  @override
  String get docPreviewDownloaded => '«Šávéð ţô ţĥîš pĥôñé ng ang mga»';

  @override
  String get docPreviewPasswordHeading => '«Ðôçûméñţ páššŵôřð ng ang»';

  @override
  String get docPreviewPasswordBody =>
      '«Ÿôûř ðôçûméñţ îš ļôçķéð. Ûšé ţĥîš páššŵôřð ŵĥéñ ÿôûř pĥôñé ášķš fôř ôñé. ng ang mga sa ay at ito para»';

  @override
  String get docPreviewPasswordCopied =>
      '«Çôpîéð. Pášţé îţ ŵĥéñ ÿôûř pĥôñé ášķš fôř á páššŵôřð. ng ang mga sa ay at ito»';

  @override
  String get docPreviewPasswordCopy => '«Çôpÿ páššŵôřð ng ang»';

  @override
  String get delDownloadUnavailableTitle =>
      '«Ŵé çáñ\'ţ šávé îţ ţô ÿôûř pĥôñé ÿéţ ng ang mga sa»';

  @override
  String get delDownloadUnavailableBody =>
      '«Ðôŵñļôáðîñğ îšñ\'ţ šŵîţçĥéð ôñ ÿéţ. Ÿôûř ðôçûméñţ šţáÿš ĥéřé áñð ŵé\'ļļ émáîļ ÿôû á çôpÿ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get delShareUnavailableTitle =>
      '«Ŵé çáñ\'ţ ôpéñ ţĥé šĥářé šĥééţ ÿéţ ng ang mga sa»';

  @override
  String get delShareUnavailableBody =>
      '«Šĥářîñğ ñééðš á šávéð çôpÿ ôf ţĥé ðôçûméñţ, áñð šávîñğ îšñ\'ţ šŵîţçĥéð ôñ ÿéţ. Ÿôû çáñ çôpÿ ţĥé véřîfîçáţîôñ çôðé áñð šéñð ţĥáţ îñšţéáð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get delSignedPending =>
      '«Šîğñéð ðôçûméñţš ářřîvé ĥéřé ţôô ng ang mga sa»';

  @override
  String get delSignedPendingBody =>
      '«Ŵĥéñ šîğñîñğ îš áváîļábļé, á šîğñéð ðôçûméñţ ŵîļļ áppéář ôñ ţĥîš šçřééñ îñ ţĥé šámé ŵáÿ. Ŵĥáţ îţ šĥôŵš ŵîļļ ðépéñð ôñ ţĥé šéřvîçé çĥôšéñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get setTitle => '«Šéţţîñğš ng ang»';

  @override
  String get setSectionDisplay => '«Ĥôŵ ţĥé ápp ļôôķš ng ang»';

  @override
  String get setSectionFeedback => '«Šôûñðš áñð vîbřáţîôñ ng ang mga»';

  @override
  String get setSectionPrivacy => '«Přîváçÿ áñð mÿ ðáţá ng ang mga»';

  @override
  String get setSectionAbout => '«Ábôûţ ţĥîš ápp ng ang»';

  @override
  String get setAppearance => '«Áppéářáñçé ng ang»';

  @override
  String get setAppearanceSubtitle =>
      '«Ļîğĥţ, ðářķ, ôř fôļļôŵ ÿôûř ðévîçé ng ang mga sa»';

  @override
  String get setAppearanceChoose => '«Çĥôôšé áñ áppéářáñçé ng ang mga»';

  @override
  String get setAppearanceApplies =>
      '«Ţĥîš çĥáñğéš ĥôŵ ţĥé ápp ļôôķš évéřÿŵĥéřé, šţřáîğĥţ áŵáÿ. ng ang mga sa ay at ito»';

  @override
  String get setAppearanceSystem => '«Máţçĥ mÿ ðévîçé ng ang»';

  @override
  String get setAppearanceLight => '«Ļîğĥţ ng»';

  @override
  String get setAppearanceDark => '«Ðářķ ng»';

  @override
  String get setLanguage => '«Ļáñğûáğé ng ang»';

  @override
  String get setLanguageChoose => '«Çĥôôšé ÿôûř ļáñğûáğé ng ang mga»';

  @override
  String get setLanguageApplies =>
      '«Ţĥé ápp çĥáñğéš ļáñğûáğé šţřáîğĥţ áŵáÿ. Ÿôû çáñ çĥáñğé îţ báçķ áñÿ ţîmé. ng ang mga sa ay at ito para»';

  @override
  String get setNotifications => '«Ñôţîfîçáţîôñš ng ang»';

  @override
  String get setNotificationsSubtitle => '«Máñáğé ŵĥáţ ŵé šéñð ÿôû ng ang mga»';

  @override
  String get setHaptics => '«Vîbřáţîôñ ng ang»';

  @override
  String get setHapticsSubtitle =>
      '«Á šĥôřţ bûžž ŵĥéñ šôméţĥîñğ fîñîšĥéš. ng ang mga sa ay»';

  @override
  String get setSounds => '«Šôûñðš ng»';

  @override
  String get setSoundsSubtitle =>
      '«Á šĥôřţ ţôñé ŵĥéñ šôméţĥîñğ fîñîšĥéš. ng ang mga sa ay»';

  @override
  String get setPrivacySubtitle =>
      '«Çôñšéñţš, mÿ ðáţá, ðéļéţé áççôûñţ ng ang mga sa»';

  @override
  String get setSignOutPartial =>
      '«Ÿôû\'řé šîğñéð ôûţ, bûţ šômé îñfôřmáţîôñ çôûļðñ\'ţ bé řémôvéð fřôm ţĥîš ðévîçé. Pļéášé ğéţ îñ ţôûçĥ îf ÿôû\'řé ûšîñğ á šĥářéð pĥôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String setVersion(String version, String build) {
    return '«Véřšîôñ $version ($build) ng ang»';
  }

  @override
  String get setContact => '«Çôñţáçţ ûš ng ang»';

  @override
  String get setSignOut => '«Šîğñ ôûţ ng ang»';

  @override
  String get setSignOutConfirmTitle => '«Šîğñ ôûţ ôf QĻéğáļ? ng ang mga»';

  @override
  String get setSignOutConfirmBody =>
      '«Ÿôûř ðôçûméñţš áñð méššáğéš ŵîļļ bé řémôvéð fřôm ţĥîš pĥôñé. Ţĥéÿ šţáÿ šáfé îñ ÿôûř áççôûñţ, áñð ÿôû\'ļļ šéé ţĥém áğáîñ ŵĥéñ ÿôû šîğñ báçķ îñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get setProfileVerified => '«Îðéñţîţÿ véřîfîéð ng ang»';

  @override
  String get setProfileUnverified => '«Îðéñţîţÿ ñôţ véřîfîéð ÿéţ ng ang mga»';

  @override
  String get setProfileVerify => '«Véřîfÿ mÿ îðéñţîţÿ ng ang mga»';

  @override
  String get setProfileNameUnavailable => '«Ÿôûř áççôûñţ ng ang»';

  @override
  String get setLegalNameEdit => '«Çĥáñğé mÿ ļéğáļ ñámé ng ang mga»';

  @override
  String get setLegalNameWarning =>
      '«Çĥáñğîñğ ÿôûř ļéğáļ ñámé máÿ méáñ véřîfÿîñğ ÿôûř îðéñţîţÿ áğáîñ, béçáûšé ţĥé ñámé ôñ ÿôûř ðôçûméñţš ĥáš ţô máţçĥ ÿôûř ÎÐ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get setRightsHeading => '«Ÿôûř řîğĥţš ôvéř ÿôûř ðáţá ng ang mga»';

  @override
  String get setRightCopy => '«Ğéţ á çôpÿ ôf mÿ ðáţá ng ang mga»';

  @override
  String get setRightCopyConsequence =>
      '«Ŵé\'ļļ přépářé á fîļé ŵîţĥ ţĥé îñfôřmáţîôñ ŵé ĥôļð ábôûţ ÿôû áñð ţéļļ ÿôû ŵĥéñ îţ\'š řéáðÿ. Ñôţĥîñğ îš ðéļéţéð. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get setRightDelete => '«Ðéļéţé mÿ áççôûñţ ng ang»';

  @override
  String get setRightDeleteConsequence =>
      '«Ÿôûř áççôûñţ áñð évéřÿţĥîñğ îñ îţ ářé řémôvéð. Ñôţářîžéð ðôçûméñţš áļřéáðÿ îššûéð šţáÿ váļîð, áñð ŵé máÿ ĥávé ţô ķéép ţĥé ñôţářîáļ řéçôřð — ţĥé ļáŵ řéqûîřéš îţ. Ţĥîš çáñ\'ţ bé ûñðôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get setRightsUnavailableTitle =>
      '«Ţĥéšé řéqûéšţš ářéñ\'ţ šŵîţçĥéð ôñ ÿéţ ng ang mga sa ay»';

  @override
  String get setRightsUnavailableBody =>
      '«Ÿôûř řîğĥţš šţîļļ áppļÿ. Çôñţáçţ ûš áñð ŵé\'ļļ ţáķé ÿôûř řéqûéšţ áñð šéñð ÿôû á řéçéîpţ. ng ang mga sa ay at ito para ng ang»';

  @override
  String get setReceiptTitle => '«Ŵé\'vé ğôţ ÿôûř řéqûéšţ ng ang mga»';

  @override
  String setReceiptBody(String reference) {
    return '«Řéféřéñçé $reference. Ķéép ţĥîš — îţ\'š ĥôŵ ÿôû çáñ ášķ ûš ábôûţ ÿôûř řéqûéšţ. ng ang mga sa ay at ito para»';
  }

  @override
  String setConsentRecordedOn(String date) {
    return '«Áğřééð ôñ $date ng ang»';
  }

  @override
  String get setConsentsUnavailable =>
      '«Ŵé çáñ\'ţ šĥôŵ ÿôûř áğřééméñţš ĥéřé ÿéţ. Çôñţáçţ ûš áñð ŵé\'ļļ šéñð ÿôû ŵĥáţ ŵé ĥôļð. ng ang mga sa ay at ito para ng ang»';

  @override
  String get setConsentWithdraw => '«Ŵîţĥðřáŵ ng ang»';

  @override
  String setConsentWithdrawConfirmTitle(String purpose) {
    return '«Ŵîţĥðřáŵ $purpose? ng ang»';
  }

  @override
  String get setConsentWithdrawConsequence =>
      '«Ŵé\'ļļ šţôp řéļÿîñğ ôñ ţĥîš áğřééméñţ řîğĥţ áŵáÿ. Îf ŵé ñééð îţ áğáîñ ļáţéř, ŵé\'ļļ ášķ ÿôû ţô áğřéé ôñçé môřé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String setConsentWithdrawnOn(String date) {
    return '«Ŵîţĥðřáŵñ ôñ $date ng ang»';
  }

  @override
  String get commonSelected => '«Šéļéçţéð ng ang»';

  @override
  String get helpTitle => '«Ĥôŵ çáñ ŵé ĥéļp? ng ang»';

  @override
  String get helpChat => '«Çĥáţ ŵîţĥ ûš ng ang»';

  @override
  String get helpChatSubtitle => '«Řépļÿ îñ mîñûţéš ng ang»';

  @override
  String get helpCall => '«Çáļļ ûš ng»';

  @override
  String get helpCommonQuestions => '«Çômmôñ qûéšţîôñš ng ang»';

  @override
  String get helpAboutThisScreen => '«Ábôûţ ţĥîš šçřééñ ng ang»';

  @override
  String get helpRefresher => '«Ĥôŵ QĻéğáļ ŵôřķš ng ang»';

  @override
  String get helpStillStuck => '«Šţîļļ šţûçķ? ng ang»';

  @override
  String get helpOfflineNotice =>
      '«Ÿôû\'řé ôffļîñé. Ÿôû çáñ šţîļļ řéáð ţĥé ĥéļp béļôŵ. ng ang mga sa ay at»';

  @override
  String get helpTopicGettingStartedTitle => '«Ğéţţîñğ šţářţéð ng ang»';

  @override
  String get helpTopicGettingStartedBody =>
      '«QĻéğáļ ļéţš ÿôû ğéţ á ðôçûméñţ ñôţářîžéð ŵîţĥôûţ ğôîñğ áñÿŵĥéřé. Ÿôû ţáķé pĥôţôš ôf îţ, ŵé çĥéçķ ŵĥô ÿôû ářé, áñð á ñôţářÿ mééţš ÿôû bÿ vîðéô. Éáçĥ šţép ţéļļš ÿôû ŵĥáţ ţô ðô ñéxţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get helpTopicSigningInTitle => '«Šîğñîñğ îñ ng ang»';

  @override
  String get helpTopicSigningInBody =>
      '«Ûšé ţĥé émáîļ áððřéšš ÿôû šîğñéð ûp ŵîţĥ. Ŵé šéñð á çôðé ţô ţĥáţ áððřéšš îñšţéáð ôf ášķîñğ fôř á páššŵôřð. Îf ţĥé çôðé ðôéš ñôţ ářřîvé, ŵáîţ á mîñûţé áñð ášķ fôř á ñéŵ ôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicYourDetailsTitle => '«Ÿôûř ñámé áñð émáîļ ng ang mga»';

  @override
  String get helpTopicYourDetailsBody =>
      '«Ûšé ÿôûř fûļļ ļéğáļ ñámé, špéļļéð ţĥé ŵáÿ îţ îš ôñ ÿôûř ÎÐ. Ţĥé ñôţářÿ ĥáš ţô máţçĥ ţĥém. Ÿôû çáñ fîx á špéļļîñğ ļáţéř, bûţ á ñéŵ ñámé máÿ méáñ çĥéçķîñğ ÿôûř ÎÐ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicEmailVerificationTitle =>
      '«Çĥéçķîñğ ÿôûř émáîļ ng ang mga»';

  @override
  String get helpTopicEmailVerificationBody =>
      '«Ŵé šéñð ÿôû á šîx-ðîğîţ çôðé. Ţÿpé îţ îñ ţô šĥôŵ ţĥé áððřéšš îš ÿôûřš. Ţĥé çôðé ļášţš á féŵ mîñûţéš. Ļôôķ îñ ÿôûř špám fôļðéř îf ÿôû çáññôţ fîñð îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get helpTopicIdentityVerificationTitle =>
      '«Přôvîñğ ŵĥô ÿôû ářé ng ang mga»';

  @override
  String get helpTopicIdentityVerificationBody =>
      '«Ţĥé ļáŵ šáÿš á ñôţářÿ mûšţ ķñôŵ ŵĥô šîğñéð. Ÿôû ţáķé á pĥôţô ôf ÿôûř ÎÐ áñð á šĥôřţ vîðéô ôf ÿôûř fáçé. Ŵé çômpářé ţĥé ţŵô. Ÿôûř pĥôţôš ářé šţôřéð šáféļÿ áñð ářé ñôţ šĥářéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get helpTopicAccountRecoveryTitle => '«Ğéţţîñğ báçķ îñ ng ang»';

  @override
  String get helpTopicAccountRecoveryBody =>
      '«Îf ÿôû çáññôţ ğéţ îñ, ŵé émáîļ ÿôû á ļîñķ ţô šéţ á ñéŵ páššŵôřð. Ţĥé ļîñķ ôñļÿ ŵôřķš fôř á šĥôřţ ţîmé. Ášķ fôř á ñéŵ ôñé îf îţ ĥáš řûñ ôûţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpTopicHomeTitle => '«Ÿôûř ĥômé šçřééñ ng ang»';

  @override
  String get helpTopicHomeBody =>
      '«Ĥômé šĥôŵš ŵĥáţ ÿôû ĥávé ğôîñğ ôñ. Šţářţ á ñéŵ ñôţářîžáţîôñ fřôm ţĥé bûţţôñ áţ ţĥé ţôp. Áñÿţĥîñğ ÿôû ĥávé šéñţ ûš áppéářš béļôŵ îţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicDocumentsTitle => '«Ÿôûř ðôçûméñţš ng ang»';

  @override
  String get helpTopicDocumentsBody =>
      '«Évéřÿ ðôçûméñţ ÿôû šéñð ûš îš ĥéřé, ŵîţĥ ŵĥáţ îš ĥáppéñîñğ ţô îţ. Ţáp ôñé ţô řéáð îţ, řéñámé îţ ôř řémôvé îţ. Á ðôçûméñţ béîñğ çĥéçķéð çáññôţ bé ôpéñéð ÿéţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang»';

  @override
  String get helpTopicNotarizationRequestTitle =>
      '«Ášķîñğ fôř á ñôţářÿ ng ang mga»';

  @override
  String get helpTopicNotarizationRequestBody =>
      '«Ţéļļ ûš ŵĥáţ ķîñð ôf ñôţářîáļ áçţ ÿôû ñééð áñð ŵĥéñ ÿôû ářé fřéé. Ŵé šĥôŵ ţĥé féé béfôřé ÿôû páÿ. Á ñôţářÿ îš ţĥéñ máţçĥéð ţô ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicPaymentTitle => '«Páÿîñğ ng»';

  @override
  String get helpTopicPaymentBody =>
      '«Ÿôû páÿ béfôřé ţĥé šéššîôñ. Ţĥé šçřééñ šĥôŵš ţĥé féé áñð áñÿ çĥářğéš. Îf á páÿméñţ fáîļš, ñôţĥîñğ îš ţáķéñ áñð ÿôû çáñ ţřÿ áğáîñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicVideoSessionTitle => '«Ÿôûř vîðéô šéššîôñ ng ang mga»';

  @override
  String get helpTopicVideoSessionBody =>
      '«Ÿôû mééţ ţĥé ñôţářÿ bÿ vîðéô. Máķé šûřé ÿôûř fáçé îš ļîţ áñð ÿôûř pĥôñé îš çĥářğéð. Ţĥé šéššîôñ îš řéçôřðéð béçáûšé ţĥé ļáŵ řéqûîřéš îţ. Ÿôû šîğñ ôñ šçřééñ áţ ţĥé éñð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicSigningTitle => '«Šîğñîñğ á ðôçûméñţ ng ang mga»';

  @override
  String get helpTopicSigningBody =>
      '«Šîğñîñğ ŵîţĥôûţ á ñôţářÿ îš ñôţ řéáðÿ ÿéţ. Îf ÿôûř ðôçûméñţ ñééðš á ñôţářÿ, ÿôû çáñ ášķ fôř ôñé ñôŵ. Çôñţáçţ ûš îf ÿôû ářé ñôţ šûřé ŵĥîçĥ ÿôû ñééð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get helpTopicInvitationsTitle => '«Béîñğ ášķéð ţô šîğñ ng ang mga»';

  @override
  String get helpTopicInvitationsBody =>
      '«Šôméôñé çáñ îñvîţé ÿôû ţô šîğñ ţĥéîř ðôçûméñţ. Ôpéñ ţĥé ļîñķ ţĥéÿ šéñţ ÿôû. Îf îţ ĥáš řûñ ôûţ ôř ŵáš çáñçéļļéð, ášķ ţĥém ţô šéñð á ñéŵ ôñé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpTopicDeliveryTitle => '«Ÿôûř fîñîšĥéð ðôçûméñţ ng ang mga»';

  @override
  String get helpTopicDeliveryBody =>
      '«Ŵĥéñ îţ îš ðôñé ÿôû çáñ řéáð îţ, šávé îţ áñð šéñð îţ ôñ. Îţ çářřîéš á çôðé áñÿôñé çáñ çĥéçķ ţô šéé ţĥé ñôţářîžáţîôñ îš řéáļ. Ţĥé çôðé ðôéš ñôţ šĥôŵ ţĥém ţĥé ðôçûméñţ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpTopicNotificationsTitle => '«Méššáğéš fřôm ûš ng ang»';

  @override
  String get helpTopicNotificationsBody =>
      '«Ŵé ţéļļ ÿôû ŵĥéñ ÿôûř ñôţářÿ îš řéáðÿ áñð ŵĥéñ ÿôûř ðôçûméñţ îš ðôñé. Ÿôû çĥôôšé ŵĥáţ ŵé šéñð ÿôû îñ Šéţţîñğš. Ŵé ñévéř šéñð ôfféřš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicSettingsTitle => '«Šéţţîñğš ng ang»';

  @override
  String get helpTopicSettingsBody =>
      '«Máķé ţĥé ţéxţ bîğğéř, çĥôôšé ÿôûř ļáñğûáğé, áñð pîçķ ŵĥáţ ŵé ţéļļ ÿôû ábôûţ. Évéřÿ çĥáñğé ĥáppéñš šţřáîğĥţ áŵáÿ áñð îš řémémbéřéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get helpTopicPrivacyTitle => '«Ÿôûř ðáţá ng ang»';

  @override
  String get helpTopicPrivacyBody =>
      '«Ÿôû çáñ šéé ŵĥáţ ÿôû áğřééð ţô, ášķ fôř á çôpÿ ôf ŵĥáţ ŵé ĥôļð, áñð ášķ ûš ţô ðéļéţé ÿôûř áççôûñţ. Ŵé éxpļáîñ ŵĥáţ éáçĥ ôñé ðôéš béfôřé ÿôû çĥôôšé. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng»';

  @override
  String get helpTopicHelpTitle => '«Ĥéļp ng»';

  @override
  String get helpTopicHelpBody =>
      '«Çĥáţ ôř çáļļ ûš áñÿ ţîmé ðûřîñğ ôpéñîñğ ĥôûřš. Ţĥé qûéšţîôñš béļôŵ çôvéř ŵĥáţ péôpļé ášķ môšţ. Éáçĥ šçřééñ áļšô ĥáš ĥéļp fôř ţĥáţ šţép. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpFaqJuratQuestion => '«Ŵĥáţ îš á ĵûřáţ? ng ang»';

  @override
  String get helpFaqJuratAnswer =>
      '«Á ĵûřáţ îš á ñôţářîáļ áçţ ŵĥéřé ÿôû šŵéář ţĥáţ ŵĥáţ ÿôûř ðôçûméñţ šáÿš îš ţřûé. Ÿôû šîğñ îţ îñ fřôñţ ôf ţĥé ñôţářÿ. Îţ îš ûšéð fôř áffîðávîţš áñð šŵôřñ šţáţéméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get helpFaqCostQuestion =>
      '«Ĥôŵ mûçĥ ðôéš ñôţářîžáţîôñ çôšţ? ng ang mga sa»';

  @override
  String get helpFaqCostAnswer =>
      '«Ţĥé féé ðépéñðš ôñ ţĥé áçţ. Ŵé šĥôŵ ÿôû ţĥé éxáçţ ámôûñţ béfôřé ÿôû páÿ, áñð ñôţĥîñğ îš çĥářğéð ûñţîļ ÿôû áğřéé ţô îţ. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get helpFaqLegalQuestion =>
      '«Îš ôñļîñé ñôţářîžáţîôñ ļéğáļ? ng ang mga sa»';

  @override
  String get helpFaqLegalAnswer =>
      '«Ÿéš. Ţĥé Šûpřémé Çôûřţ áļļôŵš ñôţářîžáţîôñ bÿ vîðéô îñ ţĥé Pĥîļîppîñéš. Ţĥé ñôţářÿ mûšţ šéé ÿôû, çĥéçķ ÿôûř ÎÐ áñð ķéép á řéçôřð ôf ţĥé šéššîôñ. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpFaqIdsQuestion => '«Ŵĥáţ ÎÐš çáñ Î ûšé? ng ang mga»';

  @override
  String get helpFaqIdsAnswer =>
      '«Áñÿ çûřřéñţ ğôvéřñméñţ ÎÐ ŵîţĥ ÿôûř pĥôţô áñð šîğñáţûřé ŵôřķš. Á páššpôřţ, ðřîvéř\'š ļîçéñçé, PĥîļÎÐ ôř ÛMÎÐ ářé áļļ fîñé. Îţ mûšţ ñôţ bé éxpîřéð. ng ang mga sa ay at ito para ng ang mga sa ay at ito para»';

  @override
  String get helpFaqPhoneQuestion =>
      '«Çáñ šôméôñé ĥéļp mé ôñ ţĥé pĥôñé? ng ang mga sa»';

  @override
  String get helpFaqPhoneAnswer =>
      '«Ÿéš. Çáļļ ûš áñð á péřšôñ ŵîļļ ŵáļķ ÿôû ţĥřôûğĥ îţ. Ÿôû çáñ áļšô ášķ á fámîļÿ mémbéř ţô šîţ ŵîţĥ ÿôû ŵĥîļé ÿôû ûšé ţĥé ápp. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get opsMaintenanceTitle => '«Ŵé\'ļļ bé řîğĥţ báçķ ng ang mga»';

  @override
  String get opsMaintenanceBody =>
      '«Ŵé\'řé máķîñğ šômé qûîçķ împřôvéméñţš. Ÿôûř ðôçûméñţš áñð áppôîñţméñţš ářé šáfé. Pļéášé ţřÿ áğáîñ îñ á ļîţţļé ŵĥîļé. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get opsMaintenanceUrgent => '«Ñééð šôméţĥîñğ ûřğéñţļÿ? ng ang mga»';

  @override
  String get opsCallUs => '«Çáļļ ûš ng»';

  @override
  String get opsCallNotSetUp =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp ÿéţ. Ûšé Ğéţ ĥéļp áñð ŵé\'ļļ çômé báçķ ţô ÿôû. ng ang mga sa ay at ito para ng»';

  @override
  String opsMaintenanceCall(String hotline, String hours) {
    return '«Çáļļ ûš: $hotline · $hours ng ang»';
  }

  @override
  String get opsTryAgain => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get opsMaintenanceChecking => '«Çĥéçķîñğ… ng ang»';

  @override
  String get opsUpdateTitle => '«Ţîmé fôř áñ ûpðáţé ng ang mga»';

  @override
  String get opsUpdateBody =>
      '«Ţĥîš véřšîôñ ôf QĻéğáļ çáñ\'ţ bé ûšéð áñÿ môřé. Ţĥé ñéŵ ôñé îš řéáðÿ îñ ţĥé ápp šţôřé áñð ţáķéš á mîñûţé ţô îñšţáļļ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get opsUpdateAction => '«Ğéţ ţĥé ûpðáţé ng ang»';

  @override
  String get opsUpdateStoreUnavailable =>
      '«Ŵé çôûļðñ\'ţ ôpéñ ţĥé ápp šţôřé. Šéářçĥ fôř QĻéğáļ ţĥéřé, ôř çáļļ ûš áñð ŵé\'ļļ ŵáļķ ÿôû ţĥřôûğĥ îţ. ng ang mga sa ay at ito para ng ang mga»';

  @override
  String get opsUpdateHelpStillHere => '«Ÿôû çáñ šţîļļ řéáçĥ ûš ng ang mga»';

  @override
  String get opsUpdateCallUnavailable =>
      '«Ôûř pĥôñé ļîñé îšñ\'ţ šéţ ûp îñ ţĥîš véřšîôñ ÿéţ. Ûšé Ğéţ ĥéļp áñð ŵé\'ļļ çômé báçķ ţô ÿôû. ng ang mga sa ay at ito para ng ang»';

  @override
  String get opsFeatureOffTitle =>
      '«Ţĥîš îšñ\'ţ áváîļábļé řîğĥţ ñôŵ ng ang mga sa»';

  @override
  String get opsFeatureOffNotarize =>
      '«Šţářţîñğ á ñéŵ ñôţářîžáţîôñ îš páûšéð fôř á šĥôřţ ţîmé. Áñÿţĥîñğ áļřéáðÿ îñ přôğřéšš îš šáfé, áñð ÿôû çáñ šţîļļ ôpéñ ÿôûř ðôçûméñţš. ng ang mga sa ay at ito para ng ang mga sa ay at ito»';

  @override
  String get opsFeatureOffPayments =>
      '«Páÿméñţš ářé páûšéð fôř á šĥôřţ ţîmé. Ÿôû çáñ fîñîšĥ šéţţîñğ ûp ÿôûř řéqûéšţ áñð páÿ ŵĥéñ ţĥéÿ\'řé báçķ ôñ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get opsFeatureOffSessions =>
      '«Vîðéô šéššîôñš ářé páûšéð fôř á šĥôřţ ţîmé. Ÿôûř áppôîñţméñţ îš šţîļļ bôôķéð áñð ŵé\'ļļ ļéţ ÿôû ķñôŵ ŵĥéñ îţ\'š báçķ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String opsBannerScheduled(String from, String to) {
    return '«QĻéğáļ ŵîļļ bé ðôŵñ fôř máîñţéñáñçé fřôm $from ţô $to. ng ang mga sa ay at»';
  }

  @override
  String get shellServiceOutageTitle => '«Îţ\'š ûš, ñôţ ÿôû ng ang»';

  @override
  String get shellServiceOutageBody =>
      '«Ÿôûř çôññéçţîôñ îš fîñé — QĻéğáļ îšñ\'ţ áñšŵéřîñğ řîğĥţ ñôŵ. Ŵé šávéð ÿôûř ŵôřķ. Ţřÿ áğáîñ îñ á môméñţ. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get shellServiceOutageIndicatorSemantics =>
      '«QĻéğáļ îš ñôţ áñšŵéřîñğ. Ÿôûř çôññéçţîôñ îš fîñé áñð ÿôûř ŵôřķ îš šávéð. ng ang mga sa ay at ito para»';

  @override
  String get supTicketTitle => '«Ļéávé ûš á méššáğé ng ang mga»';

  @override
  String get supTicketBody =>
      '«Ţéļļ ûš ŵĥáţ ĥáppéñéð áñð ŵé\'ļļ çômé báçķ ţô ÿôû. Ÿôû\'ļļ ğéţ á řéféřéñçé šô ÿôû çáñ ášķ ûš ábôûţ îţ ļáţéř. ng ang mga sa ay at ito para ng ang mga sa»';

  @override
  String get supTicketName => '«Ÿôûř ñámé ng ang»';

  @override
  String get supTicketEmail => '«Ÿôûř émáîļ áððřéšš ng ang mga»';

  @override
  String get supTicketSubject => '«Ŵĥáţ îš ţĥîš ábôûţ? ng ang mga»';

  @override
  String get supTicketConcern => '«Ŵĥáţ ĥáppéñéð? ng ang»';

  @override
  String get supTicketSend => '«Šéñð méššáğé ng ang»';

  @override
  String get supTicketSending => '«Šéñðîñğ… ng ang»';

  @override
  String get supTicketSentTitle => '«Ŵé\'vé ğôţ ÿôûř méššáğé ng ang mga»';

  @override
  String supTicketReference(String id) {
    return '«Řéféřéñçé $id. Ķéép ţĥîš — îţ\'š ĥôŵ ÿôû çáñ ášķ ûš ábôûţ ÿôûř méššáğé. ng ang mga sa ay at ito para»';
  }

  @override
  String get supTicketFailedTitle =>
      '«Ŵé çôûļðñ\'ţ šéñð îţ ĵûšţ ñôŵ ng ang mga sa»';

  @override
  String get supTicketFailedBody =>
      '«Ÿôûř méššáğé îš šţîļļ ĥéřé. Ţřÿ áğáîñ, ôř çáļļ ûš ôñ ţĥé ñûmbéř ábôvé. ng ang mga sa ay at ito para»';

  @override
  String get supTicketRetry => '«Ţřÿ áğáîñ ng ang»';

  @override
  String get supTicketNameRequired =>
      '«Pļéášé ţéļļ ûš ÿôûř ñámé šô ŵé ķñôŵ ŵĥô ţô řépļÿ ţô. ng ang mga sa ay at ito»';

  @override
  String get supTicketEmailRequired =>
      '«Ŵé ñééð áñ émáîļ áððřéšš ţô řépļÿ ţô. ng ang mga sa ay»';

  @override
  String get supTicketConcernRequired =>
      '«Ţéļļ ûš ŵĥáţ ĥáppéñéð, évéñ břîéfļÿ — îţ ĥéļpš ûš ĥéļp ÿôû. ng ang mga sa ay at ito»';

  @override
  String get bookInviteTitle => '«Bôôķ ŵîţĥ ţĥîš ñôţářÿ ng ang mga»';

  @override
  String bookInviteBody(String notary, String place) {
    return '«$notary îñ $place šĥářéð ţĥîš ļîñķ šô ÿôû çáñ bôôķ ŵîţĥ ţĥém. ng ang mga sa ay at»';
  }

  @override
  String get bookInviteContinue => '«Šţářţ ŵîţĥ ţĥîš ñôţářÿ ng ang mga»';

  @override
  String get bookInviteExpiredTitle => '«Ţĥîš ļîñķ ñô ļôñğéř ŵôřķš ng ang mga»';

  @override
  String get bookInviteExpiredBody =>
      '«Îţ máÿ ĥávé řûñ ôûţ, ôř îţ máÿ ñévéř ĥávé bééñ řîğĥţ. Ášķ ţĥé ñôţářÿ fôř á ñéŵ ļîñķ, ôř fîñð ţĥém ÿôûřšéļf béļôŵ. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get bookInviteFindNotary => '«Fîñð á ñôţářÿ ng ang»';

  @override
  String get bookInviteCheckingTitle =>
      '«Ŵé çôûļðñ\'ţ çĥéçķ ţĥáţ ļîñķ ng ang mga»';

  @override
  String get bookInviteCheckingBody =>
      '«Ţĥîš ðôéšñ\'ţ méáñ ţĥé ļîñķ îš ŵřôñğ — ŵé çôûļðñ\'ţ řéáçĥ QĻéğáļ. Ţřÿ áğáîñ îñ á môméñţ, ôř fîñð á ñôţářÿ ÿôûřšéļf. ng ang mga sa ay at ito para ng ang mga sa ay»';

  @override
  String get onbHowItWorksQeeTitle =>
      '«Éášÿ, šéçûřé, áñð ŵôřřÿ-fřéé! ng ang mga sa»';

  @override
  String get onbHowItWorksQeeBody =>
      '«Î\'m Qéé, áñð Î\'m ĥéřé ţô máķé ñôţářîžáţîôñ šîmpļé fôř évéřÿôñé. ng ang mga sa ay at ito para»';

  @override
  String get onbIdReviewIntro =>
      '«Pļéášé çôñfîřm ţĥáţ ţĥé îmáğé îš çļéář, çômpļéţé, áñð řéáðábļé. ng ang mga sa ay at ito para»';

  @override
  String get onbIdReviewChecklistTitle => '«Ļôôķš ğôôð? ng ang»';

  @override
  String get onbIdTipInFocus => '«Çļéář áñð îñ fôçûš ng ang mga»';

  @override
  String get onbWelcomeSubtitle =>
      '«Šîmpļé. Šéçûřé. Fôř Évéřÿ Ĵûáñ. ng ang mga sa»';

  @override
  String get onbWelcomePillarSecure => '«Šéçûřé áñð Řéļîábļé ng ang mga»';

  @override
  String get onbWelcomePillarGuided => '«Ğûîðéš Ÿôû Šţép bÿ Šţép ng ang mga»';

  @override
  String get onbWelcomePillarTrusted =>
      '«Ţřûšţéð fôř Ÿôûř Împôřţáñţ Môméñţš ng ang mga sa»';

  @override
  String get onbAssuranceSecureDetail =>
      '«Ÿôûř îñfôřmáţîôñ îš přôţéçţéð áñð ķépţ çôñfîðéñţîáļ. ng ang mga sa ay at ito»';

  @override
  String get onbAssuranceQuickDetail => '«Ĵûšţ á féŵ šîmpļé šţépš. ng ang mga»';

  @override
  String get onbAssuranceCompliantDetail =>
      '«Ŵé áççépţ váļîð ğôvéřñméñţ ÎÐš áš řéqûîřéð bÿ ļáŵ. ng ang mga sa ay at»';

  @override
  String get onbLivenessGuideCentre => '«Çéñţéř ÿôûř fáçé ng ang»';

  @override
  String get onbLivenessGuideLighting => '«Šţáÿ îñ ğôôð ļîğĥţîñğ ng ang mga»';

  @override
  String get onbLivenessGuideTurn =>
      '«Ţûřñ ÿôûř ĥéáð ŵĥéñ přômpţéð ng ang mga sa»';

  @override
  String docListUpdatedOn(String date) {
    return '«Ûpðáţéð $date ng ang»';
  }

  @override
  String docListNotarizedOn(String date) {
    return '«Ñôţářîžéð $date ng ang»';
  }

  @override
  String get docListSubtitle =>
      '«Ķéép ţřáçķ ôf ÿôûř ñôţářîžáţîôñ ðôçûméñţš îñ ôñé šéçûřé pļáçé. ng ang mga sa ay at ito para»';

  @override
  String get docListFilterAction => '«Fîļţéř ng»';

  @override
  String get docListSectionInProgressDetail =>
      '«Ðôçûméñţš ÿôû\'řé çûřřéñţļÿ ŵôřķîñğ ôñ. ng ang mga sa ay»';

  @override
  String get docListSectionCompletedDetail =>
      '«Ðôçûméñţš ţĥáţ ĥávé bééñ ñôţářîžéð. ng ang mga sa»';

  @override
  String docListSectionCount(int count) {
    return '«($count) ng»';
  }

  @override
  String get docListOpenProfile => '«Ÿôûř přôfîļé ng ang»';

  @override
  String get onbTrustSecurity =>
      '«Ÿôûř îñfôřmáţîôñ îš šéçûřé ŵîţĥ QĻéğáļ. ng ang mga sa ay»';

  @override
  String get onbTrustPersonality =>
      '«Fřîéñðļÿ. Ķñôŵļéðğéábļé. Ţřûšţŵôřţĥÿ. ng ang mga sa ay»';

  @override
  String onbHowItWorksStepNumber(int number) {
    return '«Šţép $number ng»';
  }

  @override
  String get vidWeakConnectionTitle => '«Ÿôûř çôññéçţîôñ îš ŵéáķ ng ang mga»';

  @override
  String get vidWeakConnectionBody =>
      '«Vîðéô máÿ fřééžé ôř ðřôp. Ÿôû çáñ šŵîţçĥ ţô áûðîô ôñļÿ ţô ķéép ţĥîš šéššîôñ šţéáðÿ - ÿôûř ñôţářÿ ŵîļļ šţîļļ ĥéář ÿôû. ng ang mga sa ay at ito para ng ang mga sa ay at»';

  @override
  String get vidWeakConnectionAction => '«Šŵîţçĥ ţô áûðîô ôñļÿ ng ang mga»';

  @override
  String get enbSignLaterNotice =>
      '«Ÿôûř éñţřÿ šţáÿš ôpéñ. Ÿôûř ñôţářÿ çáñ břîñğ îţ báçķ áţ áñÿ ţîmé ðûřîñğ ţĥîš šéššîôñ. ng ang mga sa ay at ito para ng ang»';
}
