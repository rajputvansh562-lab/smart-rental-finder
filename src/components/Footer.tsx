import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';

export const Footer: React.FC = () => {
  const { navigate, language, setAiAssistantOpen } = useApp();
  const t = getT(language);

  return (
    <footer className="bg-[#0F1E36] text-slate-300 border-t border-slate-800 mt-20">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-4 gap-10">
        <div className="md:col-span-1">
          <p className="text-lg font-bold text-white tracking-tight">{t.brand}</p>
          <p className="mt-3 text-sm text-slate-400 leading-relaxed">
            {language === 'hi'
              ? 'छात्रों और पेशेवरों को कैंपस या ऑफिस के पास सत्यापित पीजी, हॉस्टल और कमरे खोजने में मदद करने वाला AI प्लेटफॉर्म।'
              : 'AI-powered rental discovery helping students and working professionals find verified PGs, hostels, and rooms close to campus or work.'}
          </p>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-white mb-4">
            {language === 'hi' ? 'प्लेटफॉर्म' : 'Platform'}
          </h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => navigate('explore')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                {t.nav.explore}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => setAiAssistantOpen(true)}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                RentMate AI ({t.nav.aiAssistant})
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('roommates')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                {t.nav.roommates}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('calculator')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                {t.nav.calculator}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('compare')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                {t.nav.compare}
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('owner')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                {t.nav.listProperty}
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-white mb-4">
            {language === 'hi' ? 'सहायता और सुरक्षा' : 'Company & Safety'}
          </h4>
          <ul className="space-y-2.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => navigate('about')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                About Us & FAQs
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('contact')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                Contact & Support
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('profile')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                Saved & Dashboard
              </button>
            </li>
            <li>
              <button
                type="button"
                onClick={() => navigate('auth')}
                className="hover:text-sky-300 transition-colors cursor-pointer"
              >
                {t.nav.login}
              </button>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-sm font-semibold text-white mb-4">Contact</h4>
          <ul className="space-y-3 text-sm text-slate-400">
            <li className="flex items-start gap-2.5">
              <MapPin className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
              <span>Zone II, MP Nagar, Bhopal, MP 462011</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-sky-400 shrink-0" />
              <span>support@smartrentalfinder.in</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="tabular-nums">+91 755 000 4100 (Sample)</span>
            </li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <span>© {new Date().getFullYear()} Smart Rental Finder. Demo data & sample contacts for evaluation.</span>
          <span>Bhopal · Indore · Pune · Bengaluru · Delhi</span>
        </div>
      </div>
    </footer>
  );
};
