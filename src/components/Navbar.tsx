import React, { useState } from 'react';
import { Bot, Globe, Menu, User, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';
import { PageRoute } from '../types/rental';

export const Navbar: React.FC = () => {
  const {
    route,
    navigate,
    compareIds,
    user,
    language,
    setLanguage,
    setAiAssistantOpen,
  } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = getT(language);

  const navItems: { label: string; target: PageRoute; count?: number }[] = [
    { label: t.nav.home, target: 'home' },
    { label: t.nav.explore, target: 'explore' },
    { label: t.nav.compare, target: 'compare', count: compareIds.length },
    { label: t.nav.aiMatch, target: 'recommendations' },
    { label: t.nav.roommates, target: 'roommates' },
    { label: t.nav.calculator, target: 'calculator' },
    { label: t.nav.listProperty, target: 'owner' },
  ];

  const handleNav = (target: PageRoute) => {
    navigate(target);
    setMobileOpen(false);
  };

  const handleOpenAssistant = () => {
    setAiAssistantOpen(true);
    setMobileOpen(false);
  };

  const toggleLanguage = () => {
    setLanguage(language === 'en' ? 'hi' : 'en');
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200/90 shadow-2xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
        {/* Zone 1: Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('home')}
          className="text-base sm:text-lg font-extrabold tracking-tight text-[#0F1E36] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-sky-600 rounded transition-opacity hover:opacity-85"
        >
          {t.brand}
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav className="hidden xl:flex items-center gap-3.5 text-[13px] font-medium text-slate-600">
          {navItems.map((item) => {
            const active = route === item.target;
            return (
              <button
                key={item.target}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`whitespace-nowrap shrink-0 py-1.5 border-b-2 transition-all duration-150 cursor-pointer ${
                  active
                    ? 'text-[#0F1E36] border-sky-600 font-semibold'
                    : 'border-transparent hover:text-[#0F1E36] hover:border-slate-300'
                }`}
              >
                {item.label}
                {typeof item.count === 'number' && item.count > 0 ? ` (${item.count})` : ''}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: AI Assistant + Language toggle + Primary Auth/Profile Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenAssistant}
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#0F1E36] bg-sky-50 hover:bg-sky-100 border border-sky-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bot className="w-3.5 h-3.5 text-sky-700" />
            <span>{t.nav.aiAssistant}</span>
          </button>

          <button
            type="button"
            onClick={toggleLanguage}
            title="Switch English / Hindi"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#0F1E36] bg-slate-100 hover:bg-sky-50 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-sky-700" />
            <span>{language === 'en' ? 'EN · हिं' : 'हिं · EN'}</span>
          </button>

          {user ? (
            <button
              type="button"
              onClick={() => handleNav('profile')}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1E36] rounded-lg hover:bg-[#162b4d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              <span className="max-w-[96px] truncate">{user.name.split(' ')[0]}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleNav('auth')}
              className="hidden sm:inline-flex items-center px-3.5 py-2 text-xs font-semibold text-white bg-[#0F1E36] rounded-lg hover:bg-[#162b4d] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.login}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="xl:hidden p-2 rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile & Tablet Navigation Drawer */}
      {mobileOpen && (
        <div className="xl:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-2">
          {navItems.map((item) => {
            const active = route === item.target;
            return (
              <button
                key={item.target}
                type="button"
                onClick={() => handleNav(item.target)}
                className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-sky-50 text-[#0F1E36] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50'
                }`}
              >
                {item.label}
                {typeof item.count === 'number' && item.count > 0 ? ` (${item.count})` : ''}
              </button>
            );
          })}
          <button
            type="button"
            onClick={handleOpenAssistant}
            className="w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-[#0F1E36] bg-sky-50 hover:bg-sky-100 inline-flex items-center gap-2 cursor-pointer"
          >
            <Bot className="w-4 h-4 text-sky-700" />
            <span>{t.nav.aiAssistant} (RentMate AI)</span>
          </button>
          <div className="pt-2 border-t border-slate-100 flex flex-col gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => handleNav('profile')}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#0F1E36] rounded-lg cursor-pointer"
              >
                {t.nav.profile} ({user.name})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNav('auth')}
                className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-[#0F1E36] rounded-lg cursor-pointer"
              >
                {t.nav.login}
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
