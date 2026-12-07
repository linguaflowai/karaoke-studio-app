import React from 'react';
import { View } from 'react-native';

export type TransportIconKind = 'play' | 'pause' | 'rewind' | 'forward';

interface TransportIconProps {
  kind: TransportIconKind;
  color: string;
  size?: number;
}

const Triangle: React.FC<{ dir: 'left' | 'right'; size: number; color: string }> = ({
  dir,
  size,
  color,
}) => {
  const half = size / 2;
  const depth = size * 0.85;
  return (
    <View
      style={
        dir === 'right'
          ? {
              width: 0,
              height: 0,
              borderTopWidth: half,
              borderBottomWidth: half,
              borderLeftWidth: depth,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderLeftColor: color,
            }
          : {
              width: 0,
              height: 0,
              borderTopWidth: half,
              borderBottomWidth: half,
              borderRightWidth: depth,
              borderTopColor: 'transparent',
              borderBottomColor: 'transparent',
              borderRightColor: color,
            }
      }
    />
  );
};

/** Einfarbige Wiedergabe-Symbole (ohne Emoji), die sich der Textfarbe des Designs anpassen. */
export const TransportIcon: React.FC<TransportIconProps> = ({ kind, color, size = 28 }) => {
  if (kind === 'play') {
    return (
      <View style={{ marginLeft: size * 0.12 }}>
        <Triangle dir="right" size={size} color={color} />
      </View>
    );
  }
  if (kind === 'pause') {
    const bar = {
      width: size * 0.28,
      height: size,
      borderRadius: 2,
      backgroundColor: color,
    };
    return (
      <View style={{ flexDirection: 'row', gap: size * 0.26 }}>
        <View style={bar} />
        <View style={bar} />
      </View>
    );
  }
  const small = size * 0.75;
  const dir = kind === 'rewind' ? 'left' : 'right';
  return (
    <View style={{ flexDirection: 'row' }}>
      <Triangle dir={dir} size={small} color={color} />
      <Triangle dir={dir} size={small} color={color} />
    </View>
  );
};
