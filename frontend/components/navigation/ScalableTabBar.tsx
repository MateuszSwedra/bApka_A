import React from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BottomTabBar, type BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { CommonActions } from '@react-navigation/native';
import { Theme } from '../../constants/theme';
import { useTextScale } from '../../hooks/useTextScale';

/** Standardowe dolne menu, a przy dużej czcionce wersja, w której nazwy zakładek się nie ucinają. */
export function ScalableTabBar(props: BottomTabBarProps) {
  const { largeText } = useTextScale();
  return largeText ? <LargeTextTabBar {...props} /> : <BottomTabBar {...props} />;
}

function LargeTextTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const { width, height } = useWindowDimensions();
  const itemWidth = width > height ? '25%' : '50%';

  const barStyle = StyleSheet.flatten(
    descriptors[state.routes[state.index].key].options.tabBarStyle,
  ) as { paddingBottom?: number; backgroundColor?: string; borderTopColor?: string } | undefined;

  const visibleRoutes = state.routes.filter(route => {
    const itemStyle = StyleSheet.flatten(descriptors[route.key].options.tabBarItemStyle) as
      | { display?: string }
      | undefined;
    return itemStyle?.display !== 'none';
  });

  return (
    <View
      accessibilityRole="tablist"
      style={[
        styles.bar,
        {
          paddingBottom: barStyle?.paddingBottom ?? Theme.spacing.s,
          backgroundColor: barStyle?.backgroundColor ?? Theme.colors.background,
          borderTopColor: barStyle?.borderTopColor ?? Theme.colors.border,
        },
      ]}
    >
      {visibleRoutes.map(route => {
        const { options } = descriptors[route.key];
        const focused = state.routes[state.index].key === route.key;
        const color =
          (focused ? options.tabBarActiveTintColor : options.tabBarInactiveTintColor) ??
          Theme.colors.textDark;
        const label = options.title ?? route.name;

        const onPress = () => {
          const event = navigation.emit({
            type: 'tabPress',
            target: route.key,
            canPreventDefault: true,
          });
          if (!focused && !event.defaultPrevented) {
            navigation.dispatch({ ...CommonActions.navigate(route), target: state.key });
          }
        };

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityLabel={label}
            accessibilityState={{ selected: focused }}
            style={[styles.item, { width: itemWidth }]}
          >
            {options.tabBarIcon?.({ focused, color: String(color), size: 24 })}
            <Text style={[styles.label, { color }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    borderTopWidth: 1,
    paddingTop: Theme.spacing.xs,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 2,
  },
  label: {
    flexShrink: 1,
    fontSize: Theme.typography.caption,
    fontWeight: '600',
  },
});
