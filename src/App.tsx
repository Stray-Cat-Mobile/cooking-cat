/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { CAT_CHEF_IMAGE } from './data/kitchenData';
import { AiAssistantScreen } from './screens/AiAssistantScreen';
import { BeginnerSkillsScreen } from './screens/BeginnerSkillsScreen';
import { CookingModeScreen } from './screens/CookingModeScreen';
import { HomeScreen } from './screens/HomeScreen';
import { MealJournalScreen } from './screens/MealJournalScreen';
import { OnboardingScreen } from './screens/OnboardingScreen';
import { ProfileBadgesScreen } from './screens/ProfileBadgesScreen';
import { RecipeDetailScreen } from './screens/RecipeDetailScreen';
import { SearchScreen } from './screens/SearchScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { ShoppingListScreen } from './screens/ShoppingListScreen';
import { StatsPlannerScreen } from './screens/StatsPlannerScreen';

const ScreenRouter: React.FC = () => {
  const { screen, isLoading, error, retryBootstrap } = useApp();

  if (isLoading) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="min-h-screen bg-light-surface dark:bg-dark-surface flex flex-col items-center justify-center gap-3 p-6 text-center"
      >
        <img
          src={CAT_CHEF_IMAGE}
          alt="Mèo Bếp Sakura"
          className="w-16 h-16 rounded-full object-cover border-2 border-light-primary/30 animate-pulse"
        />
        <p className="font-label text-sm font-semibold text-light-on-surface-variant dark:text-dark-on-surface-variant">
          Đang mở Bếp Mèo Sakura...
        </p>
      </div>
    );
  }

  let activeScreen: React.ReactNode;
  switch (screen) {
    case 'onboarding':
      activeScreen = <OnboardingScreen />;
      break;
    case 'home':
      activeScreen = <HomeScreen />;
      break;
    case 'search':
      activeScreen = <SearchScreen />;
      break;
    case 'recipe':
      activeScreen = <RecipeDetailScreen />;
      break;
    case 'cooking':
      activeScreen = <CookingModeScreen />;
      break;
    case 'ai':
      activeScreen = <AiAssistantScreen />;
      break;
    case 'stats':
      activeScreen = <StatsPlannerScreen />;
      break;
    case 'shopping':
      activeScreen = <ShoppingListScreen />;
      break;
    case 'learn':
      activeScreen = <BeginnerSkillsScreen />;
      break;
    case 'journal':
      activeScreen = <MealJournalScreen />;
      break;
    case 'profile':
      activeScreen = <ProfileBadgesScreen />;
      break;
    case 'settings':
      activeScreen = <SettingsScreen />;
      break;
    default:
      activeScreen = <HomeScreen />;
  }

  return (
    <>
      {error && (
        <div
          role="alert"
          className="sticky top-0 z-50 bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container px-4 py-2.5 border-b border-light-error/20 dark:border-dark-error/20"
        >
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                cloud_off
              </span>
              <span className="font-label text-xs font-semibold truncate">
                Không thể đồng bộ dữ liệu: {error}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void retryBootstrap()}
              className="inline-flex items-center gap-1 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-error dark:text-dark-error px-3 py-1.5 font-label text-xs font-semibold shadow-sm hover:opacity-90 active:scale-95 transition-transform shrink-0"
            >
              <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                refresh
              </span>
              <span>Thử lại</span>
            </button>
          </div>
        </div>
      )}
      {activeScreen}
    </>
  );
};

export default function App() {
  return (
    <AppProvider>
      <ScreenRouter />
    </AppProvider>
  );
}
