import React from 'react';
import { formatFirestoreUiError } from '../services/firebase';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    const lang = typeof localStorage !== 'undefined' && localStorage.getItem('nour_lang') === 'en' ? 'en' : 'ar';
    return {
      hasError: true,
      message: formatFirestoreUiError(error, lang),
    };
  }

  render() {
    if (this.state.hasError) {
      const isAr = typeof document === 'undefined' || document.documentElement.lang !== 'en';
      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-[#FDF8F9] dark:bg-[#141314] text-[#1C1B1C] dark:text-[#E6E1E2]">
          <div className="max-w-md w-full rounded-3xl border border-[#6C1530]/20 dark:border-[#FFB2BF]/20 bg-white/95 dark:bg-[#1C1B1C]/95 p-6 text-center space-y-4 shadow-xl">
            <h2 className="text-xl font-bold text-[#6C1530] dark:text-[#FFB2BF]">
              {isAr ? 'حدث خطأ غير متوقع' : 'Unexpected Error'}
            </h2>
            <p className="text-sm text-[#554245] dark:text-[#DBC0C3] break-words leading-relaxed">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-6 py-2.5 rounded-full bg-[#6C1530] dark:bg-[#FFB2BF] text-white dark:text-[#620C29] text-sm font-semibold hover:opacity-95 transition-opacity"
            >
              {isAr ? 'إعادة تحميل التطبيق' : 'Reload App'}
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
