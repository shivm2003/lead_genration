import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Svg, { Path, Rect, Circle, G, Polygon, Ellipse } from 'react-native-svg';

/**
 * Multi-color Home Quick Action icons matching Home Page .png exactly.
 */
export function QuickEmiIcon({ size = 36 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Rect x="5" y="4" width="24" height="32" rx="4" fill="#0052CC" />
      <Rect x="8" y="7" width="18" height="7" rx="2" fill="#D8EAFF" />
      <Rect x="8" y="17" width="4.5" height="4" rx="1" fill="#FFFFFF" />
      <Rect x="14.5" y="17" width="4.5" height="4" rx="1" fill="#FFFFFF" />
      <Rect x="8" y="23" width="4.5" height="4" rx="1" fill="#FFFFFF" />
      <Rect x="14.5" y="23" width="4.5" height="4" rx="1" fill="#FFFFFF" />
      <Rect x="8" y="29" width="4.5" height="4" rx="1" fill="#FFFFFF" />
      <Rect x="14.5" y="29" width="4.5" height="4" rx="1" fill="#FFFFFF" />
      {/* Orange mini accent badge on right */}
      <Rect x="22" y="18" width="13" height="17" rx="3" fill="#F59E0B" />
      <Rect x="24.5" y="21" width="8" height="2.2" rx="1" fill="#FFFFFF" />
      <Rect x="24.5" y="25.5" width="8" height="2.2" rx="1" fill="#FFFFFF" />
      <Rect x="24.5" y="30" width="8" height="2.2" rx="1" fill="#FFFFFF" />
    </Svg>
  );
}

export function QuickEligibilityIcon({ size = 36 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      {/* Multi-color speedometer arc */}
      <Path d="M6,27 A14,14 0 0,1 13,11" stroke="#10B981" strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <Path d="M13,11 A14,14 0 0,1 27,11" stroke="#F59E0B" strokeWidth="5.5" strokeLinecap="round" fill="none" />
      <Path d="M27,11 A14,14 0 0,1 34,27" stroke="#EF4444" strokeWidth="5.5" strokeLinecap="round" fill="none" />
      {/* Needle */}
      <Path d="M20,27 L25,13" stroke="#0B2253" strokeWidth="3" strokeLinecap="round" />
      <Circle cx="20" cy="27" r="3.5" fill="#0B2253" />
    </Svg>
  );
}

export function QuickApplyIcon({ size = 36 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Rect x="6" y="4" width="22" height="31" rx="4" fill="#0052CC" />
      <Rect x="10" y="10" width="14" height="2.5" rx="1.2" fill="#FFFFFF" />
      <Rect x="10" y="16" width="14" height="2.5" rx="1.2" fill="#FFFFFF" />
      <Rect x="10" y="22" width="9" height="2.5" rx="1.2" fill="#FFFFFF" />
      {/* Orange circular plus badge */}
      <Circle cx="28" cy="28" r="8.5" fill="#F97316" stroke="#FFFFFF" strokeWidth="2" />
      <Path d="M28,24 L28,32 M24,28 L32,28" stroke="#FFFFFF" strokeWidth="2.6" strokeLinecap="round" />
    </Svg>
  );
}

export function QuickSupportIcon({ size = 36 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Path d="M8,22 A12,12 0 0,1 32,22" stroke="#0052CC" strokeWidth="3.5" fill="none" />
      <Rect x="5" y="19" width="6.5" height="11" rx="3" fill="#0052CC" />
      <Rect x="28.5" y="19" width="6.5" height="11" rx="3" fill="#0052CC" />
      <Path d="M31,29 Q31,34 22,34" stroke="#0052CC" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      <Circle cx="20" cy="34" r="3" fill="#0052CC" />
    </Svg>
  );
}

export function ClipboardCheckBadge({ size = 40 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 42 42">
      <Rect x="6" y="7" width="24" height="31" rx="4" fill="#0066E0" />
      <Rect x="12" y="4" width="12" height="6" rx="2.5" fill="#0B2253" />
      <Rect x="11" y="14" width="14" height="2.4" rx="1.2" fill="#FFFFFF" />
      <Rect x="11" y="20" width="14" height="2.4" rx="1.2" fill="#FFFFFF" />
      <Rect x="11" y="26" width="9" height="2.4" rx="1.2" fill="#FFFFFF" />
      <Circle cx="30" cy="30" r="8.5" fill="#10B981" stroke="#FFFFFF" strokeWidth="2" />
      <Path d="M26.5,30 L29,32.5 L33.8,27.5" stroke="#FFFFFF" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/**
 * Tilted smartphone + share node graphic for Refer Our App card.
 */
export function SharePhoneGraphic({ size = 46 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52">
      <G transform="rotate(-8 26 26)">
        <Rect x="11" y="4" width="24" height="42" rx="5" fill="#0057D9" />
        <Rect x="14" y="8" width="18" height="32" rx="2.5" fill="#FFFFFF" />
        <Circle cx="23" cy="43" r="1.6" fill="#93C5FD" />
      </G>
      <Path d="M22,26 L36,18 M22,26 L36,33" stroke="#0057D9" strokeWidth="2.6" strokeLinecap="round" />
      <Circle cx="21" cy="26" r="4.2" fill="#00C9A7" stroke="#FFFFFF" strokeWidth="1.5" />
      <Circle cx="37" cy="17" r="4.2" fill="#0057D9" stroke="#FFFFFF" strokeWidth="1.5" />
      <Circle cx="37" cy="34" r="4.2" fill="#0057D9" stroke="#FFFFFF" strokeWidth="1.5" />
    </Svg>
  );
}

/**
 * Decorative gear + emerald leaves framing Profile hero avatar matching mockup.
 */
export function ProfileHeroDecor({ children }) {
  return (
    <View style={decorStyles.wrap}>
      <Svg width={126} height={114} viewBox="0 0 126 114" style={StyleSheet.absoluteFill}>
        {/* Right-top blue gear */}
        <G transform="translate(96, 30)">
          <Circle cx="0" cy="0" r="13" fill="#0066E0" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <Rect
              key={deg}
              x="-3"
              y="-17"
              width="6"
              height="7"
              rx="1.5"
              fill="#0066E0"
              transform={`rotate(${deg})`}
            />
          ))}
          <Circle cx="0" cy="0" r="5.5" fill="#E8F4FF" />
        </G>
        {/* Left emerald leaves */}
        <Path d="M18,92 Q-2,68 12,48 Q26,68 18,92 Z" fill="#10B981" />
        <Path d="M26,98 Q2,84 4,62 Q24,74 26,98 Z" fill="#00C9A7" />
        {/* Right emerald leaves */}
        <Path d="M104,96 Q124,72 114,50 Q98,70 104,96 Z" fill="#10B981" />
        <Path d="M96,100 Q116,88 122,68 Q102,76 96,100 Z" fill="#00C9A7" />
      </Svg>
      {children}
    </View>
  );
}

/**
 * Authentic vector partner bank emblems for OffersScreen.
 */
export function BankLogoMark({ id }) {
  const key = String(id || '').toLowerCase();
  if (key.startsWith('hdfc')) {
    return (
      <View style={bankStyles.center}>
        <Svg width={40} height={40} viewBox="0 0 44 44">
          <Rect x="2" y="2" width="40" height="40" fill="#ED1C24" />
          <Rect x="10" y="10" width="24" height="24" fill="#FFFFFF" />
          <Rect x="16" y="16" width="12" height="12" fill="#004C8F" />
          {/* Signature white cross bars */}
          <Rect x="20" y="2" width="4" height="10" fill="#FFFFFF" />
          <Rect x="20" y="32" width="4" height="10" fill="#FFFFFF" />
          <Rect x="2" y="20" width="10" height="4" fill="#FFFFFF" />
          <Rect x="32" y="20" width="10" height="4" fill="#FFFFFF" />
        </Svg>
        <View style={bankStyles.hdfcPill}>
          <Text style={bankStyles.hdfcPillText}>HDFC BANK</Text>
        </View>
        <Text style={bankStyles.sub}>We understand your world</Text>
      </View>
    );
  }

  if (key.startsWith('sbi')) {
    return (
      <View style={bankStyles.center}>
        <View style={bankStyles.row}>
          <Svg width={24} height={24} viewBox="0 0 32 32">
            <Circle cx="16" cy="16" r="15" fill="#00A3E0" />
            <Circle cx="16" cy="16" r="5" fill="#FFFFFF" />
            <Rect x="14.3" y="18" width="3.4" height="14" fill="#FFFFFF" />
          </Svg>
          <Text style={bankStyles.sbiText}>SBI</Text>
        </View>
        <Text style={bankStyles.sub}>The banker to every Indian</Text>
      </View>
    );
  }

  if (key.startsWith('lic')) {
    return (
      <View style={bankStyles.center}>
        <View style={bankStyles.licWrap}>
          <Svg width={22} height={22} viewBox="0 0 28 28">
            <Polygon points="14,3 3,12 25,12" fill="#003B8E" />
            <Rect x="6" y="12" width="16" height="12" fill="#003B8E" />
            <Ellipse cx="14" cy="18" rx="4" ry="5" fill="#F5B800" />
            <Rect x="12.5" y="14" width="3" height="6" rx="1.5" fill="#003B8E" />
          </Svg>
          <View style={bankStyles.licTag}>
            <Text style={bankStyles.licTagText}>LIC HFL</Text>
          </View>
        </View>
        <Text style={bankStyles.sub}>LIC HOUSING FINANCE LTD.</Text>
      </View>
    );
  }

  if (key.startsWith('icici')) {
    return (
      <View style={bankStyles.center}>
        <Svg width={32} height={32} viewBox="0 0 32 32">
          <Circle cx="16" cy="16" r="14" fill="#F37021" />
          <Path d="M12,9 L20,9 L17,23 L13,23 Z" fill="#FFFFFF" />
        </Svg>
        <Text style={[bankStyles.genericTitle, { color: '#B02A30' }]}>ICICI BANK</Text>
        <Text style={bankStyles.sub}>Hum hai na!</Text>
      </View>
    );
  }

  if (key.startsWith('axis')) {
    return (
      <View style={bankStyles.center}>
        <Svg width={32} height={30} viewBox="0 0 32 30">
          <Polygon points="16,3 3,27 11,27 16,17 21,27 29,27" fill="#97144D" />
        </Svg>
        <Text style={[bankStyles.genericTitle, { color: '#97144D' }]}>AXIS BANK</Text>
        <Text style={bankStyles.sub}>Badhti Ka Naam Zindagi</Text>
      </View>
    );
  }

  return (
    <View style={bankStyles.center}>
      <Svg width={32} height={32} viewBox="0 0 32 32">
        <Rect x="2" y="2" width="28" height="28" rx="6" fill="#0062AC" />
        <Path d="M11,9 H19 C22,9 22,15 18,15.5 C22.5,16 22.5,23 18.5,23 H11 Z" fill="#FFFFFF" />
        <Rect x="14" y="12" width="4" height="2.2" fill="#0062AC" />
        <Rect x="14" y="17.5" width="4.5" height="2.5" fill="#0062AC" />
      </Svg>
      <Text style={[bankStyles.genericTitle, { color: '#0062AC' }]}>BAJAJ</Text>
      <Text style={bankStyles.sub}>FINSERV</Text>
    </View>
  );
}

const decorStyles = StyleSheet.create({
  wrap: {
    width: 126,
    height: 114,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
});

const bankStyles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  hdfcPill: { backgroundColor: '#004C8F', paddingHorizontal: 4, paddingVertical: 1.5, marginTop: 3 },
  hdfcPillText: { color: '#FFFFFF', fontSize: 7.5, fontWeight: '900', letterSpacing: 0.2 },
  sbiText: { color: '#0B3A7D', fontSize: 18, fontWeight: '900', letterSpacing: -0.5 },
  licWrap: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  licTag: { backgroundColor: '#F5B800', paddingHorizontal: 3.5, paddingVertical: 3, borderRadius: 2 },
  licTagText: { color: '#003B8E', fontSize: 7.5, fontWeight: '900' },
  genericTitle: { fontSize: 9.5, fontWeight: '900', marginTop: 3, textAlign: 'center' },
  sub: { fontSize: 6.2, color: '#64748B', textAlign: 'center', marginTop: 2, fontWeight: '600' },
});

