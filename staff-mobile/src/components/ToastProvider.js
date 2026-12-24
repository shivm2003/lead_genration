import React, { createContext, useContext, useState, useCallback, useRef } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { radii, shadows } from '../theme/spacing';

const ToastContext = createContext({ show: () => {} });

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timerRef = useRef(null);
  const opacity = useRef(new Animated.Value(0)).current;

  const show = useCallback((message, type = 'info') => {
    if (!message) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    setToast({ message: String(message), type });
    Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }).start();
    timerRef.current = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 220, useNativeDriver: true }).start(() => {
        setToast(null);
      });
    }, 2800);
  }, [opacity]);

  const palette =
    toast?.type === 'success'
      ? { bg: '#065F46', icon: 'checkmark-circle' }
      : toast?.type === 'error'
        ? { bg: '#991B1B', icon: 'alert-circle' }
        : { bg: '#0B2253', icon: 'information-circle' };

  return (
    <ToastContext.Provider value={{ show }}>
      {children}
      {toast && (
        <Animated.View pointerEvents="none" style={[styles.wrap, { opacity }]}>
          <View style={[styles.pill, { backgroundColor: palette.bg }]}>
            <Ionicons name={palette.icon} size={18} color="#FFFFFF" />
            <Text style={styles.txt} numberOfLines={2}>{toast.message}</Text>
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute',
    bottom: 78,
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 15,
    paddingVertical: 11,
    borderRadius: radii.pill,
    maxWidth: '96%',
    ...shadows.card,
  },
  txt: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '700', flexShrink: 1 },
});

