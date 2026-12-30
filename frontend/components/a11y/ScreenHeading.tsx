import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';

type Props = TextProps & {
  children: React.ReactNode;
  style?: TextStyle | TextStyle[];
};

export function ScreenHeading({ children, style, ...rest }: Props) {
  return (
    <Text accessibilityRole="header" style={style} {...rest}>
      {children}
    </Text>
  );
}
