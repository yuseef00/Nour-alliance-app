import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Eye, EyeOff, Loader2, ShieldAlert, X } from 'lucide-react';
import { Language } from '../types/nour';
import { GoogleBrandIcon } from './GoogleBrandIcon';

interface DeleteAccountModalProps {
  open: boolean;
  lang: Language;
  userEmail?: string | null;
  hasPasswordProvider: boolean;
  hasGoogleProvider: boolean;
  requiresReauth: boolean;
  busy: boolean;
  errorMsg: string | null;
  infoMsg: string | null;
  onConfirmDirectDelete: () => Promise<void>;
  onReauthPasswordAndDelete: (password: string) => Promise<void>;
  onReauthGoogleAndDelete: () => Promise<void>;
  onClose: () => void;
}

export const DeleteAccountModal: React.FC<DeleteAccountModalProps> = ({
  open,
  lang,
  userEmail,
  hasPasswordProvider,
  hasGoogleProvider,
  requiresReauth,
  busy,
  errorMsg,
  infoMsg,
  onConfirmDirectDelete,
  onReauthPasswordAndDelete,
  onReauthGoogleAndDelete,
  onClose,
}) => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword('');
      setShowPassword(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const isAr = lang === 'ar';

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const secret = password;
    setPassword('');
    await onReauthPasswordAndDelete(secret);
  };

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center p-4 bg-black/55 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-modal-title"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl crystal-card border border-white/90 dark:border-white/12 p-5 sm:p-6 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-[#FFDAD6] dark:bg-[#93000A]/45 text-[#BA1A1A] dark:text-[#FFB4AB] flex items-center justify-center shrink-0">
              {requiresReauth ? <ShieldAlert className="w-5 h-5" /> : <AlertTriangle className="w-5 h-5" />}
            </span>
            <div>
              <h2
                id="delete-account-modal-title"
                className="text-base font-bold text-[#1C1B1C] dark:text-[#E6E1E2]"
              >
                {requiresReauth
                  ? isAr
                    ? 'تأكيد الهوية قبل حذف الحساب'
                    : 'Verify Identity to Delete Account'
                  : isAr
                  ? 'تأكيد حذف الحساب نهائياً'
                  : 'Confirm Permanent Account Deletion'}
              </h2>
              {userEmail && (
                <p className="text-[11px] font-mono text-[#554245] dark:text-[#DBC0C3] mt-0.5 truncate max-w-[230px]" dir="ltr">
                  {userEmail}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label={isAr ? 'إغلاق' : 'Close'}
            className="w-9 h-9 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] text-[#554245] dark:text-[#DBC0C3] hover:text-[#1C1B1C] dark:hover:text-white flex items-center justify-center transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#FFDAD6]/45 dark:bg-[#93000A]/25 border border-[#BA1A1A]/25 px-4 py-3 text-xs leading-relaxed text-[#554245] dark:text-[#E6E1E2]">
          {requiresReauth
            ? isAr
              ? 'لأمان حسابك، يتطلب حذف الحساب النهائي إعادة التحقق من هويتك الآن. سيؤدي الحذف إلى مسح ملفك السحابي والإشارات المرجعية وسجل الحفظ بشكل دائم.'
              : 'For your security, permanently deleting your account requires recent verification. This will permanently erase your cloud profile, bookmarks, and memorization progress.'
            : isAr
            ? 'هل أنت متأكد من رغبتك في حذف حسابك نهائياً؟ سيتم مسح ملفك السحابي والإشارات المرجعية وخطط الحفظ ولا يمكن التراجع عن هذا الإجراء.'
            : 'Are you sure you want to permanently delete your account? Your cloud profile, bookmarks, and memorization plans will be erased and cannot be undone.'}
        </div>

        {infoMsg && (
          <div className="rounded-2xl bg-[#AEEEEB]/35 dark:bg-[#00504E]/45 border border-[#276866]/30 px-4 py-3 text-xs font-medium text-[#276866] dark:text-[#93D2CF] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="rounded-2xl bg-[#FFDAD6] dark:bg-[#93000A]/40 border border-[#BA1A1A]/35 px-4 py-3 text-xs font-medium text-[#BA1A1A] dark:text-[#FFB4AB]"
          >
            {errorMsg}
          </div>
        )}

        {requiresReauth ? (
          <div className="space-y-3">
            {hasPasswordProvider && (
              <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3">
                <div>
                  <label
                    htmlFor="delete-account-password"
                    className="block text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] mb-1.5"
                  >
                    {isAr ? 'أدخل كلمة المرور الحالية' : 'Enter your current password'}
                  </label>
                  <div className="relative">
                    <input
                      id="delete-account-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      disabled={busy}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={isAr ? 'كلمة المرور' : 'Password'}
                      className="w-full min-h-[46px] rounded-2xl bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/70 dark:border-white/15 px-4 pe-11 text-sm text-[#1C1B1C] dark:text-[#E6E1E2] focus:outline-none focus:ring-2 focus:ring-[#6C1530]/40 dark:focus:ring-[#FFB2BF]/40"
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? (isAr ? 'إخفاء كلمة المرور' : 'Hide password') : isAr ? 'إظهار كلمة المرور' : 'Show password'}
                      className="absolute inset-y-0 end-1.5 px-2.5 flex items-center text-[#554245] dark:text-[#DBC0C3] hover:text-[#6C1530] dark:hover:text-[#FFB2BF]"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={busy || !password}
                  className="w-full min-h-[46px] px-5 rounded-full bg-[#BA1A1A] dark:bg-[#93000A] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:brightness-95 disabled:opacity-55 shadow-md transition-all"
                >
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>
                    {busy
                      ? isAr
                        ? 'جاري التحقق وحذف الحساب...'
                        : 'Verifying & deleting...'
                      : isAr
                      ? 'تأكيد كلمة المرور وحذف الحساب'
                      : 'Verify Password & Delete Account'}
                  </span>
                </button>
              </form>
            )}

            {(hasGoogleProvider || !hasPasswordProvider) && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void onReauthGoogleAndDelete()}
                className="w-full min-h-[46px] px-5 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/70 dark:border-white/15 text-[#1C1B1C] dark:text-[#E6E1E2] text-xs sm:text-sm font-bold flex items-center justify-center gap-2.5 hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 disabled:opacity-55 transition-colors"
              >
                {busy ? (
                  <Loader2 className="w-4 h-4 animate-spin text-[#6C1530] dark:text-[#FFB2BF]" />
                ) : (
                  <GoogleBrandIcon className="w-4 h-4 bg-white rounded-full p-0.5 shrink-0" />
                )}
                <span>
                  {busy
                    ? isAr
                      ? 'جاري التحقق عبر Google...'
                      : 'Verifying with Google...'
                    : isAr
                    ? 'التحقق عبر Google وحذف الحساب'
                    : 'Verify with Google & Delete Account'}
                </span>
              </button>
            )}

            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="w-full min-h-[44px] px-4 rounded-full border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#554245] dark:text-[#DBC0C3] hover:bg-[#F7F2F3] dark:hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={busy}
              onClick={onClose}
              className="flex-1 min-h-[46px] px-4 rounded-full bg-[#F7F2F3] dark:bg-[#201F20] border border-[#DBC0C3]/65 dark:border-white/15 text-xs font-bold text-[#1C1B1C] dark:text-[#E6E1E2] hover:bg-[#F8DCDF]/55 dark:hover:bg-white/10 transition-colors disabled:opacity-50"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onConfirmDirectDelete()}
              className="flex-1 min-h-[46px] px-5 rounded-full bg-[#BA1A1A] dark:bg-[#93000A] text-white text-xs font-bold flex items-center justify-center gap-2 hover:brightness-95 disabled:opacity-55 shadow-md transition-all"
            >
              {busy && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>
                {busy
                  ? isAr
                    ? 'جاري الحذف...'
                    : 'Deleting...'
                  : isAr
                  ? 'نعم، احذف الحساب'
                  : 'Yes, Delete Account'}
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
