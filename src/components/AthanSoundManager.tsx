import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  Check,
  Link2,
  Plus,
  Smartphone,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Language } from '../types/nour';
import {
  addCustomAthanFile,
  addCustomAthanUrl,
  deleteCustomAthanVoice,
  getAllPrayerSoundOptions,
  getPrayerSoundMode,
  isFlipToSilenceEnabled,
  isPrayerAudioPlaying,
  playPrayerAlertSound,
  PRAYER_AUDIO_EVENT,
  PRAYER_FLIP_SETTING_CHANGED_EVENT,
  PRAYER_SOUND_CHANGED_EVENT,
  PrayerSoundMode,
  setFlipToSilenceEnabled,
  setPrayerSoundMode,
  stopPrayerAlertSound,
  syncPrayerNotificationsSchedule,
} from '../services/prayerNotificationService';

interface AthanSoundManagerProps {
  lang: Language;
  compact?: boolean;
  showFlipToggle?: boolean;
}

export const AthanSoundManager: React.FC<AthanSoundManagerProps> = ({
  lang,
  compact = false,
  showFlipToggle = true,
}) => {
  const [options, setOptions] = useState(() => getAllPrayerSoundOptions());
  const [soundMode, setSoundModeState] = useState<PrayerSoundMode>(() => getPrayerSoundMode());
  const [audioPlaying, setAudioPlaying] = useState(() => isPrayerAudioPlaying());
  const [flipEnabled, setFlipEnabledState] = useState(() => isFlipToSilenceEnabled());
  const [addOpen, setAddOpen] = useState(false);
  const [addMode, setAddMode] = useState<'file' | 'url'>('file');
  const [customTitle, setCustomTitle] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onSoundChanged = () => {
      setOptions(getAllPrayerSoundOptions());
      setSoundModeState(getPrayerSoundMode());
    };
    const onAudioState = (e: Event) => {
      const playing = (e as CustomEvent<{ playing?: boolean }>).detail?.playing;
      setAudioPlaying(typeof playing === 'boolean' ? playing : isPrayerAudioPlaying());
    };
    const onFlipChanged = () => {
      setFlipEnabledState(isFlipToSilenceEnabled());
    };
    window.addEventListener(PRAYER_SOUND_CHANGED_EVENT, onSoundChanged);
    window.addEventListener(PRAYER_AUDIO_EVENT, onAudioState);
    window.addEventListener(PRAYER_FLIP_SETTING_CHANGED_EVENT, onFlipChanged);
    return () => {
      window.removeEventListener(PRAYER_SOUND_CHANGED_EVENT, onSoundChanged);
      window.removeEventListener(PRAYER_AUDIO_EVENT, onAudioState);
      window.removeEventListener(PRAYER_FLIP_SETTING_CHANGED_EVENT, onFlipChanged);
    };
  }, []);

  const selectedLabel = useMemo(() => {
    const matched = options.find((opt) => opt.id === soundMode);
    if (!matched) return lang === 'ar' ? 'أذان الحرم المكي' : 'Makkah Adhan';
    return lang === 'ar' ? matched.labelAr : matched.labelEn;
  }, [options, soundMode, lang]);

  const handleSelectMode = (mode: PrayerSoundMode) => {
    setFeedback(null);
    setPrayerSoundMode(mode);
    setSoundModeState(mode);
    setOptions(getAllPrayerSoundOptions());
    void syncPrayerNotificationsSchedule(lang);
  };

  const handlePreviewToggle = async () => {
    setFeedback(null);
    if (audioPlaying) {
      stopPrayerAlertSound('manual');
      return;
    }
    const targetMode: PrayerSoundMode = soundMode === 'silent' ? 'athan_makkah' : soundMode;
    if (soundMode === 'silent') {
      handleSelectMode(targetMode);
    }
    await playPrayerAlertSound(targetMode);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaving(true);
    setFeedback(null);
    try {
      const created = await addCustomAthanFile(file, customTitle.trim() || undefined);
      setOptions(getAllPrayerSoundOptions());
      setSoundModeState(created.id);
      setCustomTitle('');
      setAddOpen(false);
      void syncPrayerNotificationsSchedule(lang);
      setFeedback(
        lang === 'ar' ? `تمت إضافة "${created.label}" وتحديده` : `Added and selected "${created.label}"`
      );
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'AUDIO_TOO_LARGE') {
        setFeedback(
          lang === 'ar'
            ? 'حجم الملف كبير جداً (الحد الأقصى 15 ميجابايت).'
            : 'Audio file is too large (max 15 MB).'
        );
      } else {
        setFeedback(
          lang === 'ar'
            ? 'اختر ملف صوتي صالح (MP3 أو M4A أو WAV).'
            : 'Please select a valid audio file (MP3, M4A, or WAV).'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAddUrl = (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const created = addCustomAthanUrl(customUrl, customTitle || (lang === 'ar' ? 'أذان مخصص' : 'Custom Athan'));
      setOptions(getAllPrayerSoundOptions());
      setSoundModeState(created.id);
      setCustomTitle('');
      setCustomUrl('');
      setAddOpen(false);
      void syncPrayerNotificationsSchedule(lang);
      setFeedback(
        lang === 'ar' ? `تمت إضافة "${created.label}" وتحديده` : `Added and selected "${created.label}"`
      );
    } catch {
      setFeedback(
        lang === 'ar'
          ? 'أدخل رابطاً صوتياً مباشراً يبدأ بـ https://'
          : 'Enter a direct audio URL starting with https://'
      );
    }
  };

  const handleDeleteCustom = async (id: `custom_${string}`) => {
    await deleteCustomAthanVoice(id);
    setOptions(getAllPrayerSoundOptions());
    setSoundModeState(getPrayerSoundMode());
    void syncPrayerNotificationsSchedule(lang);
  };

  return (
    <div className={compact ? 'space-y-3' : 'space-y-4'}>
      {/* Card Header with Audio Badge, Selected Voice Subtitle & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-11 h-11 rounded-2xl bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/45 text-[#6C1530] dark:text-[#FFB2BF] flex items-center justify-center shrink-0">
            {soundMode === 'silent' ? (
              <VolumeX className="w-5 h-5" />
            ) : (
              <AudioLines className="w-5 h-5" />
            )}
          </span>
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2] truncate">
              {lang === 'ar' ? 'اختر صوت الأذان المفضل' : 'Select Preferred Adhan Voice'}
            </h3>
            <p className="text-xs font-medium text-[#554245] dark:text-[#DBC0C3] truncate">
              {selectedLabel}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePreviewToggle()}
            className={`min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              audioPlaying
                ? 'bg-[#BA1A1A] text-white dark:bg-[#FFB4AB] dark:text-[#690005]'
                : 'bg-[#276866] text-white dark:bg-[#93D2CF] dark:text-[#003736] hover:opacity-90'
            }`}
          >
            {audioPlaying ? <Square className="w-3.5 h-3.5 fill-current" /> : <Volume2 className="w-4 h-4" />}
            <span>
              {audioPlaying
                ? lang === 'ar'
                  ? 'إيقاف'
                  : 'Stop'
                : lang === 'ar'
                ? 'استماع'
                : 'Preview'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setFeedback(null);
              setAddOpen((v) => !v);
            }}
            className={`min-h-[42px] px-4 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              addOpen
                ? 'bg-[#F8DCDF]/80 dark:bg-[#8A2D46]/45 border-[#6C1530]/45 dark:border-[#FFB2BF]/45 text-[#6C1530] dark:text-[#FFB2BF]'
                : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/75 dark:border-white/12 text-[#6C1530] dark:text-[#FFB2BF] hover:border-[#6C1530] dark:hover:border-[#FFB2BF]'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>{lang === 'ar' ? 'إضافة صوت' : 'Add Voice'}</span>
          </button>
        </div>
      </div>

      {/* Live Animated Audio Equalizer Bar when Previewing */}
      {audioPlaying && (
        <div className="rounded-2xl bg-[#AEEEEB]/55 dark:bg-[#00504E]/55 border border-[#276866]/25 dark:border-[#93D2CF]/30 px-4 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-end gap-1 h-4 shrink-0" aria-hidden="true">
              <span className="w-1 h-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] eq-bar eq-bar-1" />
              <span className="w-1 h-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] eq-bar eq-bar-2" />
              <span className="w-1 h-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] eq-bar eq-bar-3" />
              <span className="w-1 h-4 rounded-full bg-[#276866] dark:bg-[#93D2CF] eq-bar eq-bar-4" />
            </div>
            <p className="text-xs font-bold text-[#276866] dark:text-[#93D2CF] truncate">
              {lang === 'ar' ? `جاري تشغيل: ${selectedLabel}` : `Now playing: ${selectedLabel}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => stopPrayerAlertSound('manual')}
            className="min-h-[34px] px-3 rounded-full bg-[#BA1A1A] dark:bg-[#FFB4AB] text-white dark:text-[#690005] text-[11px] font-bold flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Square className="w-3 h-3 fill-current" />
            <span>{lang === 'ar' ? 'إيقاف' : 'Stop'}</span>
          </button>
        </div>
      )}

      {/* Voices Selection Pills */}
      <div className="flex flex-wrap gap-2">
        {options.map((opt) => {
          const active = soundMode === opt.id;
          return (
            <div key={opt.id} className="inline-flex items-center">
              <button
                type="button"
                onClick={() => handleSelectMode(opt.id)}
                className={`min-h-[42px] px-4 py-2 text-xs font-bold transition-all flex items-center gap-1.5 whitespace-nowrap ${
                  opt.isCustom ? 'rounded-s-full' : 'rounded-full'
                } border ${
                  active
                    ? 'bg-[#AEEEEB]/85 dark:bg-[#00504E] border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF] shadow-xs'
                    : 'bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 border-[#DBC0C3]/70 dark:border-white/12 text-[#1C1B1C] dark:text-[#E6E1E2] hover:border-[#6C1530]/45 dark:hover:border-[#FFB2BF]/45'
                }`}
              >
                {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                <span>{lang === 'ar' ? opt.labelAr : opt.labelEn}</span>
              </button>
              {opt.isCustom && (
                <button
                  type="button"
                  onClick={() => void handleDeleteCustom(opt.id as `custom_${string}`)}
                  aria-label={lang === 'ar' ? `حذف ${opt.labelAr}` : `Delete ${opt.labelEn}`}
                  className="min-h-[42px] px-3 rounded-e-full border border-s-0 border-[#DBC0C3]/70 dark:border-white/12 bg-[#F7F2F3]/90 dark:bg-[#201F20]/90 text-[#BA1A1A] dark:text-[#FFB4AB] hover:bg-[#FFDAD6]/50 dark:hover:bg-[#93000A]/30 flex items-center justify-center"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Custom Athan Panel */}
      {addOpen && (
        <div className="rounded-2xl bg-[#F7F2F3]/95 dark:bg-[#201F20]/95 border border-[#DBC0C3]/65 dark:border-white/12 p-4 space-y-3">
          <div className="flex items-center gap-1 p-1 rounded-full bg-[#E6E1E2]/75 dark:bg-[#141314]/85 w-fit">
            <button
              type="button"
              onClick={() => setAddMode('file')}
              className={`min-h-[38px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                addMode === 'file'
                  ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-xs'
                  : 'text-[#554245] dark:text-[#DBC0C3]'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'من ملفات الهاتف' : 'From Device'}</span>
            </button>
            <button
              type="button"
              onClick={() => setAddMode('url')}
              className={`min-h-[38px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                addMode === 'url'
                  ? 'bg-[#6C1530] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] shadow-xs'
                  : 'text-[#554245] dark:text-[#DBC0C3]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'رابط صوتي' : 'Audio URL'}</span>
            </button>
          </div>

          <input
            type="text"
            value={customTitle}
            onChange={(e) => setCustomTitle(e.target.value)}
            placeholder={lang === 'ar' ? 'اسم الصوت (مثلاً: أذان الشيخ محمد)' : 'Voice name (e.g. Custom Athan)'}
            className="w-full min-h-[44px] px-4 rounded-full bg-white/95 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-white/14 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
          />

          {addMode === 'file' ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="audio/*,.mp3,.m4a,.wav,.ogg"
                onChange={(e) => void handleFileChange(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
                className="min-h-[42px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold flex items-center gap-2 disabled:opacity-60 whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                <span>
                  {saving
                    ? lang === 'ar'
                      ? 'جارٍ الحفظ...'
                      : 'Saving...'
                    : lang === 'ar'
                    ? 'اختر ملف أذان (MP3 / M4A)'
                    : 'Choose Audio File'}
                </span>
              </button>
              <span className="text-[11px] text-[#554245] dark:text-[#DBC0C3]">
                {lang === 'ar' ? 'يُحفظ للعمل بدون إنترنت' : 'Saved offline'}
              </span>
            </div>
          ) : (
            <form onSubmit={handleAddUrl} className="flex flex-wrap gap-2">
              <input
                type="url"
                required
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
                placeholder="https://example.com/athan.mp3"
                className="flex-1 min-w-[180px] min-h-[42px] px-4 rounded-full bg-white/95 dark:bg-[#141314]/85 border border-[#DBC0C3]/70 dark:border-white/14 text-xs text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:border-[#6C1530] dark:focus:border-[#FFB2BF]"
              />
              <button
                type="submit"
                className="min-h-[42px] px-4 rounded-full bg-[#6C1530] hover:bg-[#8A2D46] text-white dark:bg-[#FFB2BF] dark:text-[#620C29] text-xs font-bold whitespace-nowrap"
              >
                {lang === 'ar' ? 'حفظ الصوت' : 'Save Voice'}
              </button>
            </form>
          )}
        </div>
      )}

      {/* Optional Flip Phone Face-Down to Silence Athan Control */}
      {showFlipToggle && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#DBC0C3]/40 dark:border-white/10 text-xs">
          <div className="flex items-center gap-2 text-[#554245] dark:text-[#DBC0C3]">
            <Smartphone className="w-4 h-4 text-[#6C1530] dark:text-[#FFB2BF] shrink-0" />
            <span>
              {lang === 'ar'
                ? 'إيقاف الأذان تلقائياً عند قلب الهاتف على وجهه'
                : 'Stop Athan automatically when phone is flipped face-down'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={flipEnabled}
            onClick={() => {
              const next = !flipEnabled;
              setFlipToSilenceEnabled(next);
              setFlipEnabledState(next);
            }}
            className={`min-h-[38px] px-4 rounded-full font-bold transition-colors border whitespace-nowrap ${
              flipEnabled
                ? 'bg-[#AEEEEB]/85 dark:bg-[#00504E] border-[#276866]/35 dark:border-[#93D2CF]/35 text-[#2E6E6C] dark:text-[#93D2CF]'
                : 'bg-[#F7F2F3] dark:bg-[#201F20] border-[#DBC0C3]/70 dark:border-white/12 text-[#554245] dark:text-[#DBC0C3]'
            }`}
          >
            {flipEnabled
              ? lang === 'ar'
                ? 'مفعّل'
                : 'Enabled'
              : lang === 'ar'
              ? 'معطّل'
              : 'Off'}
          </button>
        </div>
      )}

      {feedback && (
        <p className="text-xs font-semibold text-[#276866] dark:text-[#93D2CF]">{feedback}</p>
      )}
    </div>
  );
};
