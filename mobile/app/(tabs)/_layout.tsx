import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import Crisisbutton from '../../components/Crisisbutton';
import { Colors } from '../../constants/theme';
import { usePassiveMonitoring } from '../../hooks/usePassiveMonitoring';

type IconName = ComponentProps<typeof Ionicons>['name'];

const TABS: { name: string; title: string; icon: IconName }[] = [
  { name: 'index', title: 'Today', icon: 'home' },
  { name: 'medications', title: 'Meds', icon: 'medkit' },
  { name: 'chat', title: 'Chat', icon: 'chatbubbles' },
  { name: 'tracker', title: 'Tracker', icon: 'stats-chart' },
  { name: 'learn', title: 'Learn', icon: 'book' },
  { name: 'safety', title: 'Safety', icon: 'shield-checkmark' },
];

export default function TabsLayout() {
  usePassiveMonitoring(true);
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: Colors.primary,
        tabBarInactiveTintColor: Colors.textMuted,
        headerStyle: { backgroundColor: Colors.background },
        headerShadowVisible: false,
        headerTitleStyle: { color: Colors.text },
        // The help button is reachable from every screen.
        headerRight: () => <Crisisbutton compact />,
      }}
    >
      {TABS.map((t) => (
        <Tabs.Screen
          key={t.name}
          name={t.name}
          options={{
            title: t.title,
            tabBarIcon: ({ color, size }) => <Ionicons name={t.icon} size={size} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
