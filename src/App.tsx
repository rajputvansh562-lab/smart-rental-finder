/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import { AiAssistantWidget } from './components/AiAssistantWidget';
import { Footer } from './components/Footer';
import { Navbar } from './components/Navbar';
import { ToastContainer } from './components/ToastContainer';
import { AppProvider, useApp } from './context/AppContext';
import { AuthPage } from './pages/AuthPage';
import { ComparePage } from './pages/ComparePage';
import { ExplorePage } from './pages/ExplorePage';
import { HomePage } from './pages/HomePage';
import { AboutFaqPage, ContactSupportPage } from './pages/InfoPages';
import { LivingCostCalculatorPage } from './pages/LivingCostCalculatorPage';
import { OwnerDashboardPage } from './pages/OwnerDashboardPage';
import { ProfilePage } from './pages/ProfilePage';
import { PropertyDetailsPage } from './pages/PropertyDetailsPage';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { RoommateFinderPage } from './pages/RoommateFinderPage';

const AppShell: React.FC = () => {
  const { route } = useApp();
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  const renderPage = () => {
    switch (route) {
      case 'home':
        return <HomePage />;
      case 'explore':
        return <ExplorePage />;
      case 'property':
        return <PropertyDetailsPage />;
      case 'compare':
        return <ComparePage />;
      case 'recommendations':
        return <RecommendationsPage />;
      case 'roommates':
        return <RoommateFinderPage />;
      case 'calculator':
        return <LivingCostCalculatorPage />;
      case 'owner':
        return <OwnerDashboardPage />;
      case 'auth':
        return <AuthPage />;
      case 'profile':
        return <ProfilePage />;
      case 'about':
        return <AboutFaqPage />;
      case 'contact':
        return <ContactSupportPage />;
      default:
        return <HomePage />;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      <Navbar />
      <main className="flex-1">{renderPage()}</main>
      <Footer />
      <AiAssistantWidget />
      <ToastContainer />
    </div>
  );
};

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
