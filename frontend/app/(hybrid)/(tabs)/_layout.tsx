import { Tabs } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import { Platform, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { Theme } from '../../../constants/theme';
import { useDependentDisplay } from '../../../context/DependentDisplayContext';
import { ScalableTabBar } from '../../../components/navigation/ScalableTabBar';
import { useTextScale } from '../../../hooks/useTextScale';

export default function HybridTabsLayout() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { scale } = useTextScale();
  const { colors } = useDependentDisplay();
  const tabBarBottom =
    Platform.OS === 'android' ? Math.max(insets.bottom, 28) : Math.max(insets.bottom, 8);

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Tabs
        tabBar={props => <ScalableTabBar {...props} />}
        screenOptions={{
          headerShown: false,
          tabBarActiveTintColor: colors.accentOrangeText,
          tabBarInactiveTintColor: colors.textLight,
          tabBarStyle: {
            borderTopWidth: 1,
            borderTopColor: colors.border,
            height: Math.round(56 + (scale - 1) * 24) + tabBarBottom,
            paddingBottom: tabBarBottom,
            paddingTop: 8,
            backgroundColor: colors.background,
            elevation: 0,
          },
          tabBarLabelStyle: {
            fontSize: Theme.typography.caption,
            fontWeight: '600',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: t('tabs.today'),
            tabBarIcon: ({ color }) => <MaterialIcons name="home" size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="calendar"
          options={{
            title: t('tabs.calendar'),
            tabBarIcon: ({ color }) => <MaterialIcons name="calendar-today" size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="treatments"
          options={{
            title: t('tabs.treatment'),
            tabBarIcon: ({ color }) => <MaterialIcons name="healing" size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="insights"
          options={{
            title: t('tabs.insights'),
            tabBarIcon: ({ color }) => <MaterialIcons name="show-chart" size={24} color={color} />,
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            href: null,
            title: t('tabs.settings'),
          }}
        />
      </Tabs>
    </View>
  );
}
