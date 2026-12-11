/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext';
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
  const { screen } = useApp();

  switch (screen) {
    case 'onboarding':
      return <OnboardingScreen />;
    case 'home':
      return <HomeScreen />;
    case 'search':
      return <SearchScreen />;
    case 'recipe':
      return <RecipeDetailScreen />;
    case 'cooking':
      return <CookingModeScreen />;
    case 'ai':
      return <AiAssistantScreen />;
    case 'stats':
      return <StatsPlannerScreen />;
    case 'shopping':
      return <ShoppingListScreen />;
    case 'learn':
      return <BeginnerSkillsScreen />;
    case 'journal':
      return <MealJournalScreen />;
    case 'profile':
      return <ProfileBadgesScreen />;
    case 'settings':
      return <SettingsScreen />;
    default:
      return <HomeScreen />;
  }
};

export default function App() {
  return (
    <AppProvider>
      <ScreenRouter />
    </AppProvider>
  );
}
