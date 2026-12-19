import React, { useMemo } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

interface Props {
  businessName?: string;
  email?: string;
}

const LOGO = require('@/assets/images/logo-blue.png');

const CELL_W = 200;
const CELL_H = 120;
const ANGLE  = -22;

export default function WholesaleConfidentialWatermark({ businessName, email }: Props) {
  const { width, height } = useWindowDimensions();
  const cols = Math.max(3, Math.ceil(width / CELL_W) + 2);
  const rows = Math.max(4, Math.ceil(height / CELL_H) + 4);

  const subLine = useMemo(() => {
    const parts: string[] = [];
    if (businessName) parts.push(businessName);
    if (email)        parts.push(email);
    return parts.join('  ·  ');
  }, [businessName, email]);

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={styles.grid}>
        {Array.from({ length: rows }).map((_, r) =>
          Array.from({ length: cols }).map((__, c) => (
            <View
              key={`${r}-${c}`}
              style={[
                styles.cell,
                {
                  top:  r * CELL_H - 80,
                  left: c * CELL_W - 40,
                  transform: [{ rotate: `${ANGLE}deg` }],
                },
              ]}
            >
              <Image source={LOGO} style={styles.logo} resizeMode="contain" />
              <Text style={styles.heading}>CONFIDENTIAL</Text>
              {!!subLine && (
                <Text style={styles.sub} numberOfLines={1}>{subLine}</Text>
              )}
            </View>
          ))
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'hidden',
  },
  cell: {
    position:   'absolute',
    alignItems: 'center',
    width:      CELL_W,
  },
  logo: {
    width:   28,
    height:  28,
    opacity: 0.06,
    marginBottom: 3,
  },
  heading: {
    fontSize:    10,
    fontWeight:  '700',
    color:       'rgba(0,0,0,0.07)',
    letterSpacing: 2.5,
  },
  sub: {
    fontSize:    7.5,
    fontWeight:  '400',
    color:       'rgba(0,0,0,0.05)',
    letterSpacing: 0.3,
    marginTop:   1,
    maxWidth:    CELL_W - 10,
  },
});
