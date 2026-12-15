export type Language = 'ar' | 'en';
export type ThemeMode = 'light' | 'dark';
export type AppTab = 'home' | 'quran' | 'listen' | 'library' | 'worship' | 'profile';
export type AuthStage = 'splash' | 'onboarding' | 'auth' | 'app';
export type HighlightColor = 'none' | 'gold' | 'emerald' | 'sky' | 'rose';
export type MushafViewMode = 'page' | 'verse';
export type TafsirSlug = 'muyassar' | 'saadi';

export interface Chapter {
  id: number;
  revelation_place: 'makkah' | 'madinah';
  revelation_order: number;
  bismillah_pre: boolean;
  name_simple: string;
  name_complex: string;
  name_arabic: string;
  verses_count: number;
  pages: [number, number];
  translated_name?: {
    language_name: string;
    name: string;
  };
}

export interface Verse {
  id: number;
  verse_number: number;
  verse_key: string;
  hizb_number: number;
  rub_el_hizb_number: number;
  page_number: number;
  juz_number: number;
  text_uthmani: string;
  text_uthmani_tajweed?: string;
}

export interface Moshaf {
  id: number;
  name: string;
  rewaya_id?: number;
  server: string;
  surah_total: number;
  moshaf_type: number;
  surah_list: string;
}

export interface Reciter {
  id: number;
  name: string;
  letter: string;
  date?: string;
  moshaf: Moshaf[];
}

export interface RadioStation {
  id: number;
  name: string;
  url: string;
  recent_date?: string;
}

export interface SurahAudioMeta {
  id: number;
  name: string;
  start_page?: number;
  end_page?: number;
  makkia?: number;
}

export interface VerseBookmark {
  id: string;
  uid: string;
  verseKey: string;
  surahNumber: number;
  ayahNumber: number;
  pageNumber: number;
  highlightColor: HighlightColor;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MemorizationItem {
  id: string;
  uid: string;
  surahNumber: number;
  startAyah: number;
  endAyah: number;
  repetitions: number;
  easeFactor: number;
  intervalDays: number;
  nextReviewDate: string;
  createdAt: string;
  updatedAt: string;
}

export interface FavoriteRadio {
  id: string;
  uid: string;
  radioId: number;
  name: string;
  url: string;
  createdAt: string;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  language: Language;
  theme: ThemeMode;
  defaultReciterId: number;
  streakDays: number;
  lastReadPage: number;
  lastReadSurah: number;
  lastReadAyah: number;
  lastReadDate: string;
  khatmaTargetDays: number;
  khatmaCurrentPage: number;
  khatmaStartDate: string;
  weeklyPages: number[];
  isGuest?: boolean;
  emailVerified?: boolean;
}

export interface AudioTrack {
  id: string;
  type: 'surah' | 'radio' | 'ayah';
  title: string;
  subtitle: string;
  url: string;
  surahNumber?: number;
  ayahNumber?: number;
  reciterId?: number;
  qdcReciterId?: number;
  reciterName?: string;
  moshafServer?: string;
  verseKey?: string;
  verseText?: string;
  pageNumber?: number;
}

export interface LastListenedInfo {
  trackId: string;
  type: 'surah' | 'ayah' | 'radio';
  title: string;
  subtitle: string;
  url: string;
  reciterId?: number;
  reciterName?: string;
  surahNumber?: number;
  ayahNumber?: number;
  verseKey?: string;
  verseText?: string;
  pageNumber?: number;
  moshafServer?: string;
  listenedAt: string;
}

export interface AdhkarItem {
  id: string;
  category: 'morning' | 'evening' | 'ruqyah';
  arabic: string;
  translation: string;
  reference: string;
  targetCount: number;
}

export type BackgroundType = 'default_mosque' | 'preset' | 'custom_url' | 'custom_upload' | 'none';
export type AppLogoScale = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type SeasonalEffectType =
  | 'none'
  | 'winter_snow'
  | 'ramadan'
  | 'shaban'
  | 'rajab'
  | 'eid_adha'
  | 'eid_fitr'
  | 'syrian_national';

export interface AppAppearance {
  backgroundType: BackgroundType;
  backgroundUrl: string;
  backgroundOpacity: number;
  backgroundBlur: number;
  appLogoScale?: AppLogoScale;
  seasonalEffect?: SeasonalEffectType;
  updatedBy?: string;
  updatedAt?: string;
}

export type BuiltinAppIconKey =
  | 'home'
  | 'quran'
  | 'listen'
  | 'library'
  | 'worship'
  | 'profile'
  | 'appLogo'
  | 'tafsir'
  | 'assistant'
  | 'qibla'
  | 'adhkar'
  | 'radios'
  | 'prayerTimes'
  | 'downloads'
  | 'appDownload';

export interface NavIconsConfig {
  home?: string;
  quran?: string;
  listen?: string;
  library?: string;
  worship?: string;
  profile?: string;
  appLogo?: string;
  tafsir?: string;
  assistant?: string;
  qibla?: string;
  adhkar?: string;
  radios?: string;
  prayerTimes?: string;
  downloads?: string;
  appDownload?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface CustomIconRecord {
  iconId: string;
  targetKey: string;
  labelAr: string;
  labelEn: string;
  iconUrl: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface VisitRecord {
  visitId: string;
  country: string;
  countryCode: string;
  city: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  language: Language;
  path: string;
  appVersion?: string;
  buildNumber?: number;
  createdAt: string;
}

export type AdminPermissionScope =
  | 'appearance'
  | 'reciters'
  | 'prayer'
  | 'releases'
  | 'communications'
  | 'ai'
  | 'support'
  | 'analytics';

export type AdminPermissionMap = Record<AdminPermissionScope, boolean>;

export type AdminRolePreset =
  | 'full_ops'
  | 'content_editor'
  | 'release_manager'
  | 'support_agent'
  | 'analyst'
  | 'custom';

export interface AdminRoleRecord {
  uid: string;
  email: string;
  addedBy: string;
  rolePreset?: AdminRolePreset;
  permissions?: AdminPermissionMap;
  suspended?: boolean;
  createdAt: string;
  updatedAt?: string;
}

export interface RegisteredUserSummary {
  uid: string;
  displayName: string;
  email?: string;
  language: Language;
  streakDays: number;
  lastReadPage: number;
  khatmaCurrentPage: number;
  khatmaTargetDays: number;
  createdAt?: string;
}

export interface ReciterPortraitRecord {
  reciterId: number;
  photoUrl: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface AppUpdateConfig {
  enabled: boolean;
  forceUpdate: boolean;
  minVersion: string;
  latestVersion: string;
  minBuildNumber: number;
  titleAr: string;
  titleEn: string;
  messageAr: string;
  messageEn: string;
  updateUrl: string;
  updatedBy?: string;
  updatedAt?: string;
}

export type AppDownloadSourceType = 'link' | 'file';

export interface AppDownloadConfig {
  enabled: boolean;
  sourceType: AppDownloadSourceType;
  downloadUrl: string;
  packageId: string;
  fileName: string;
  fileSizeBytes: number;
  totalChunks: number;
  versionLabel: string;
  notesAr: string;
  notesEn: string;
  updatedBy?: string;
  updatedAt?: string;
}

export type AppReleaseChannel = 'stable' | 'beta' | 'hotfix';
export type AppReleaseRolloutMode = 'optional' | 'force' | 'silent';
export type AppReleaseSourceType = 'file' | 'link' | 'web';
export type AppReleaseStatus = 'published' | 'archived';

export interface AppReleaseRecord {
  releaseId: string;
  version: string;
  buildNumber: number;
  channel: AppReleaseChannel;
  rolloutMode: AppReleaseRolloutMode;
  sourceType: AppReleaseSourceType;
  downloadUrl: string;
  packageId: string;
  fileName: string;
  fileSizeBytes: number;
  notesAr: string;
  notesEn: string;
  status: AppReleaseStatus;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export type RemotePrayerSoundMode =
  | 'athan_makkah'
  | 'athan_madinah'
  | 'athan_aqsa'
  | 'athan_egypt'
  | 'athan_fajr'
  | 'chime'
  | 'silent';

export type PrayerReminderSlotKey = 'fajr' | 'dhuhr' | 'jumuah' | 'asr' | 'maghrib' | 'isha';

export type PrayerAudioSlotKey =
  | 'prep_voice'
  | 'fajr_alarm'
  | 'reminder_fajr'
  | 'reminder_dhuhr'
  | 'reminder_jumuah'
  | 'reminder_asr'
  | 'reminder_maghrib'
  | 'reminder_isha';

export interface PrayerSlotReminderConfig {
  enabled: boolean;
  audioUrl: string;
  assetId: string;
  fileName: string;
  phraseAr: string;
}

export type PrayerRemindersMap = Record<PrayerReminderSlotKey, PrayerSlotReminderConfig>;

export interface PrayerAudioAssetMeta {
  assetId: string;
  slotKey: PrayerAudioSlotKey;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  totalChunks: number;
  inlineBase64: string;
  uploadedBy: string;
  createdAt: string;
}

export interface PrayerRemoteConfig {
  enabled: boolean;
  autoSyncEnabled: boolean;
  prepRemindersEnabled: boolean;
  prepMinutesFirst: number;
  prepMinutesSecond: number;
  prepVoiceEnabled: boolean;
  prepVoiceUrl: string;
  prepVoiceAssetId: string;
  prepVoiceFileName: string;
  prepVoicePhraseAr: string;
  defaultSoundMode: RemotePrayerSoundMode;
  fajrAlarmEnabled: boolean;
  fajrAlarmUrl: string;
  fajrAlarmAssetId: string;
  fajrAlarmLabel: string;
  fajrAlarmFileName: string;
  prayerReminders: PrayerRemindersMap;
  announcementEnabled: boolean;
  announcementAr: string;
  announcementEn: string;
  customPrePrayerDuaAr: string;
  customPrePrayerDuaEn: string;
  configRevision: number;
  updatedBy?: string;
  updatedAt?: string;
}

export type AiAssistantMode = 'dream' | 'religious' | 'general';
export type AiFontFamily = 'cairo' | 'readex' | 'naskh' | 'amiri';
export type AiFontScale = 'sm' | 'md' | 'lg' | 'xl';

export interface AiConfig {
  enabled: boolean;
  directivesAr: string;
  directivesEn: string;
  quickCommands: string[];
  fontFamily: AiFontFamily;
  fontScale: AiFontScale;
  updatedBy?: string;
  updatedAt?: string;
}

export type OfficialPlatformKey =
  | 'facebook'
  | 'telegram'
  | 'instagram'
  | 'tiktok'
  | 'whatsapp'
  | 'chachat';

export interface OfficialPlatformsConfig {
  enabled: boolean;
  facebookUrl: string;
  telegramUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  whatsappUrl: string;
  chachatUrl: string;
  facebookHidden: boolean;
  telegramHidden: boolean;
  instagramHidden: boolean;
  tiktokHidden: boolean;
  whatsappHidden: boolean;
  chachatHidden: boolean;
  facebookIconUrl: string;
  telegramIconUrl: string;
  instagramIconUrl: string;
  tiktokIconUrl: string;
  whatsappIconUrl: string;
  chachatIconUrl: string;
  updatedBy?: string;
  updatedAt?: string;
}

export interface AiQuotaStatus {
  dailyLimit: number;
  costPerRequest: number;
  cooldownHours?: number;
  pointsUsed: number;
  pointsRemaining: number;
  dateKey: string;
  resetAtIso: string;
}

export type SupportTicketCategory =
  | 'technical'
  | 'quran_audio'
  | 'prayer_notifications'
  | 'account_sync'
  | 'suggestion';

export type SupportTicketStatus = 'open' | 'answered' | 'closed';

export interface SupportTicket {
  id: string;
  ticketNumber?: string;
  uid: string;
  userName: string;
  userEmail: string;
  category: SupportTicketCategory;
  title: string;
  description: string;
  wordCount: number;
  status: SupportTicketStatus;
  lastMessagePreview: string;
  lastSenderRole: 'user' | 'admin';
  closedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  ticketId: string;
  ticketOwnerUid: string;
  senderUid: string;
  senderName: string;
  senderRole: 'user' | 'admin';
  text: string;
  createdAt: string;
}

export type SurveyQuestionType = 'single' | 'multiple' | 'rating' | 'text';
export type SurveyStatus = 'active' | 'closed';

export interface SurveyQuestion {
  id: string;
  type: SurveyQuestionType;
  promptAr: string;
  promptEn: string;
  required: boolean;
  options: string[];
}

export interface SurveyRecord {
  surveyId: string;
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  status: SurveyStatus;
  notifyInApp: boolean;
  questions: SurveyQuestion[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface SurveyAnswerItem {
  questionId: string;
  answerText: string;
}

export interface SurveyResponseRecord {
  responseId: string;
  surveyId: string;
  respondentUid: string;
  respondentName: string;
  answers: SurveyAnswerItem[];
  source: 'app' | 'link';
  language: Language;
  createdAt: string;
}

export type RifqAdhkarLangCode = 'ar' | 'en' | 'bn' | 'de' | 'fr' | 'id' | 'ms' | 'tr' | 'ur';
export type RifqAdhkarKind = 'hisn' | 'outside_hisn' | 'hadith' | 'dua_group' | 'guidance_group';

export interface RifqAdhkarCategory {
  id: string;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  descriptionEn: string;
  kind: RifqAdhkarKind;
}

export interface RifqAdhkarItem {
  id: string;
  categoryId: string;
  textAr: string;
  translation: string;
  reference: string;
  repeatCount: number;
  contentType?: string;
  source?: string;
  noteAr?: string;
  noteEn?: string;
}

export interface RifqHadithItem {
  id: string;
  categoryId: string;
  textAr: string;
  explanationAr: string;
  narrator: string;
  reference: string;
}

export interface RifqNameOfAllah {
  id: string;
  number: number;
  nameArabic: string;
  meaningNature: string;
  meaningShort: string;
  explanation: string;
  quranVerse?: {
    surah: number;
    ayah: number;
    surahNameAr: string;
    linkage?: string;
    textAr: string;
  } | null;
}

export interface RifqWhySource {
  title: string;
  author?: string;
  reference?: string;
  url?: string | null;
}

export interface RifqWhyEntry {
  id: string;
  title: string;
  question: string;
  summary: string;
  detailedAnswer: string;
  quoteText?: string;
  quoteSource?: string;
  category?: string;
  sources?: RifqWhySource[];
  readTimeMinutes?: number;
  sortOrder?: number;
}

export interface RifqWorshipStep {
  id: number | string;
  step_number: number;
  sort_order?: number;
  title: string;
  name_ar?: string;
  description: string;
  repetitions?: string;
  dhikr_ar?: string | null;
  checklist?: string[];
  is_pillar?: boolean;
  is_active?: boolean;
}

export interface RifqWuduFaq {
  id: string;
  question: string;
  answer: string;
  source?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface RifqWuduMistake {
  id: string;
  title: string;
  description: string;
  correction: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface RifqWuduQuiz {
  id: number | string;
  question: string;
  options: string[];
  correct_option_index: number;
  explanation: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface RifqWuduRuling {
  id: string;
  title: string;
  description: string;
  hadith_reference?: string;
  category?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface RifqWorshipData {
  prayerSteps: RifqWorshipStep[];
  wuduSteps: RifqWorshipStep[];
  wuduFaqs: RifqWuduFaq[];
  wuduMistakes: RifqWuduMistake[];
  wuduQuizzes: RifqWuduQuiz[];
  wuduRulings: RifqWuduRuling[];
}

export interface IslamicLibraryBundle {
  version: number;
  syncedAt: string;
  source: string;
  adhkarCategories: RifqAdhkarCategory[];
  adhkarAr: RifqAdhkarItem[];
  adhkarEn: RifqAdhkarItem[];
  hadiths: RifqHadithItem[];
  namesOfAllah: RifqNameOfAllah[];
  whyEntries: RifqWhyEntry[];
  worshipGuides: RifqWorshipData;
}

export type AppNotificationCategory = 'announcement' | 'update' | 'reminder' | 'maintenance';
export type AppNotificationStatus = 'active' | 'archived';
export type AppNotificationTargetRoute =
  | ''
  | '/'
  | '/quran'
  | '/tafsir'
  | '/recitations'
  | '/library'
  | '/adhkar'
  | '/prayer-times'
  | '/profile';

export interface AppNotificationRecord {
  notificationId: string;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  category: AppNotificationCategory;
  targetRoute: AppNotificationTargetRoute;
  actionUrl: string;
  status: AppNotificationStatus;
  sendPush: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminCopilotAdvice {
  summaryAr: string;
  summaryEn: string;
  priorities: Array<{
    titleAr: string;
    titleEn: string;
    detailAr: string;
    detailEn: string;
    impact: 'high' | 'medium' | 'low';
  }>;
  panelUpgradeIdeasAr: string[];
  answerAr?: string;
}

export interface GeneratedSurveyDraft {
  titleAr: string;
  titleEn: string;
  descriptionAr: string;
  descriptionEn: string;
  questions: SurveyQuestion[];
}
