import { useCallback } from 'react';
import { Switch as NativeSwitch, type SwitchProps } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const SQUASH_SCALE = 0.84;

/** Native on/off switch with a short squash-and-spring toggle response. */
export function SquashSwitch({ onValueChange, ...props }: SwitchProps) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scaleX: scale.value },
      { scaleY: 1 + (1 - scale.value) * 0.2 },
    ],
  }));

  const handleValueChange = useCallback((nextValue: boolean) => {
    scale.value = withSequence(
      withTiming(SQUASH_SCALE, { duration: 70 }),
      withSpring(1, { damping: 12, stiffness: 420, mass: 0.5 }),
    );
    onValueChange?.(nextValue);
  }, [onValueChange, scale]);

  return (
    <Animated.View style={animatedStyle}>
      <NativeSwitch {...props} onValueChange={handleValueChange} />
    </Animated.View>
  );
}
