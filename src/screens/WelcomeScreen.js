import { useState } from 'react';
import {
  Platform,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import BrandBadge from '../components/BrandBadge';
import InfoCard from '../components/InfoCard';
import {
  ANDROID_PACKAGE_ID,
  APP_DISPLAY_NAME,
  APP_VERSION,
  CORE_PILLARS,
  CURRENCY,
} from '../constants/appConfig';
import {
  COLORS,
  COMPONENT_STYLES,
  RADIUS,
  SHADOWS,
  SPACING,
  TYPOGRAPHY,
  getStatusBadgeTokens,
} from '../styles/theme';

const TOP_INSET =
  Platform.OS === 'android' ? (StatusBar.currentHeight || 24) + SPACING.LG : SPACING.XXXL;

const BADGE_PAID = getStatusBadgeTokens('success');
const BADGE_PENDING = getStatusBadgeTokens('warning');
const BADGE_OVERDUE = getStatusBadgeTokens('error');
const BADGE_ACTIVE = getStatusBadgeTokens('emerald');

const DEFAULT_DEMO_LABEL = 'Flat 204 • Monthly Rent';

/**
 * Initial Welcome screen presenting RentRoost branding, overview,
 * and a temporary Milestone 03 design system demonstration.
 */
export default function WelcomeScreen() {
  const [unitInput, setUnitInput] = useState(DEFAULT_DEMO_LABEL);
  const [isInputFocused, setIsInputFocused] = useState(false);
  const [inputError, setInputError] = useState('');
  const [previewLabel, setPreviewLabel] = useState(DEFAULT_DEMO_LABEL);
  const [isPaidPreview, setIsPaidPreview] = useState(true);

  const handleApplyPreview = () => {
    const trimmed = unitInput.trim();
    if (!trimmed) {
      setInputError('Enter a sample unit label to preview.');
      return;
    }
    setInputError('');
    setPreviewLabel(trimmed);
    setIsPaidPreview((prev) => !prev);
  };

  const handleResetPreview = () => {
    setUnitInput(DEFAULT_DEMO_LABEL);
    setPreviewLabel(DEFAULT_DEMO_LABEL);
    setInputError('');
    setIsPaidPreview(true);
  };

  const activeBadge = isPaidPreview ? BADGE_PAID : BADGE_PENDING;

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={styles.contentContainer}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <BrandBadge />

      <View style={styles.welcomeBanner}>
        <Text style={styles.welcomeEyebrow}>WELCOME TO {APP_DISPLAY_NAME.toUpperCase()}</Text>
        <Text style={styles.welcomeHeading}>
          Manage every flat, tenant, and rent cycle in one place.
        </Text>
        <Text style={styles.welcomeBody}>
          Built for independent landlords to track properties, rental agreements,
          security deposits, monthly {CURRENCY.code} ({CURRENCY.symbol}) collections,
          digital receipts, and maintenance effortlessly.
        </Text>
      </View>

      {/* Temporary Design System Demonstration (Milestone 03) */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Design System Preview</Text>
        <Text style={styles.sectionMeta}>Temporary Demo</Text>
      </View>

      <View style={styles.demoCard}>
        <View style={styles.demoHeaderRow}>
          <View style={styles.demoHeaderCopy}>
            <Text style={styles.demoMainHeading}>RentRoost UI Tokens</Text>
            <Text style={styles.demoCaption}>
              Temporary showcase of typography, inputs, buttons, cards, and badges.
            </Text>
          </View>
          <View style={BADGE_ACTIVE.container}>
            <Text style={BADGE_ACTIVE.text}>Active</Text>
          </View>
        </View>

        <View style={styles.demoDivider} />

        {/* Headings & Body Text */}
        <Text style={styles.demoSectionHeading}>Typography &amp; Financial Sample</Text>
        <Text style={styles.demoBodyText}>
          Consistent hierarchy for landlord records, lease timelines, and {CURRENCY.code} summaries.
        </Text>

        {/* Preview Card + Status Badges */}
        <View style={styles.nestedPreviewCard}>
          <View style={styles.previewRow}>
            <View style={styles.previewTextWrap}>
              <Text style={styles.previewCardTitle}>{previewLabel}</Text>
              <Text style={styles.previewSubcaption}>Due on 5th of every month</Text>
            </View>
            <Text style={styles.previewAmount}>{CURRENCY.symbol}18,500</Text>
          </View>

          <View style={styles.badgeStrip}>
            <View style={activeBadge.container}>
              <Text style={activeBadge.text}>
                {isPaidPreview ? 'Paid' : 'Pending'}
              </Text>
            </View>
            <View style={BADGE_PENDING.container}>
              <Text style={BADGE_PENDING.text}>Due Soon</Text>
            </View>
            <View style={BADGE_OVERDUE.container}>
              <Text style={BADGE_OVERDUE.text}>Overdue</Text>
            </View>
          </View>
        </View>

        {/* Input Field */}
        <Text style={styles.inputLabel}>Sample Flat / Unit Input</Text>
        <TextInput
          value={unitInput}
          onChangeText={(text) => {
            setUnitInput(text);
            if (inputError && text.trim()) {
              setInputError('');
            }
          }}
          onFocus={() => setIsInputFocused(true)}
          onBlur={() => setIsInputFocused(false)}
          placeholder="e.g., Flat 302 • Monthly Rent"
          placeholderTextColor={COLORS.mutedText}
          style={[
            styles.textInput,
            isInputFocused && COMPONENT_STYLES.textInputFocused,
            inputError ? COMPONENT_STYLES.textInputError : null,
          ]}
        />
        {inputError ? <Text style={styles.errorText}>{inputError}</Text> : null}

        {/* Primary & Secondary Buttons */}
        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.primaryButton, styles.flexButton]}
            onPress={handleApplyPreview}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>Toggle Status</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.secondaryButton, styles.flexButton]}
            onPress={handleResetPreview}
            activeOpacity={0.85}
          >
            <Text style={styles.secondaryButtonText}>Reset</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>What RentRoost Manages</Text>
        <Text style={styles.sectionMeta}>10 Core Workflows</Text>
      </View>

      {CORE_PILLARS.map((pillar) => (
        <InfoCard
          key={pillar.id}
          badge={pillar.badge}
          title={pillar.title}
          description={pillar.description}
        />
      ))}

      <View style={styles.footerCard}>
        <View style={styles.statusRow}>
          <View style={styles.statusDot} />
          <Text style={styles.statusText}>Design System &amp; App Ready</Text>
        </View>
        <Text style={styles.footerMeta}>
          {APP_DISPLAY_NAME} v{APP_VERSION} • {ANDROID_PACKAGE_ID} • {CURRENCY.symbol}{' '}
          {CURRENCY.code}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  contentContainer: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: TOP_INSET,
  },
  welcomeBanner: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  welcomeEyebrow: {
    ...TYPOGRAPHY.label,
    color: COLORS.secondaryEmerald,
    marginBottom: SPACING.XS,
  },
  welcomeHeading: {
    ...TYPOGRAPHY.sectionHeading,
    marginBottom: SPACING.SM,
  },
  welcomeBody: {
    ...TYPOGRAPHY.bodySecondary,
  },
  sectionHeader: {
    ...COMPONENT_STYLES.sectionHeader,
    paddingHorizontal: SPACING.XS,
  },
  sectionTitle: {
    ...COMPONENT_STYLES.sectionHeaderTitle,
  },
  sectionMeta: {
    ...COMPONENT_STYLES.sectionHeaderSubtitle,
  },
  demoCard: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XXL,
  },
  demoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: SPACING.MD,
  },
  demoHeaderCopy: {
    flex: 1,
  },
  demoMainHeading: {
    ...TYPOGRAPHY.mainHeading,
    fontSize: 22,
    lineHeight: 28,
    marginBottom: SPACING.XS,
  },
  demoCaption: {
    ...TYPOGRAPHY.caption,
  },
  demoDivider: {
    height: 1,
    backgroundColor: COLORS.divider,
    marginVertical: SPACING.LG,
  },
  demoSectionHeading: {
    ...TYPOGRAPHY.cardTitle,
    marginBottom: SPACING.XS,
  },
  demoBodyText: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.LG,
  },
  nestedPreviewCard: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
    ...SHADOWS.propertyCard,
  },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  previewTextWrap: {
    flex: 1,
  },
  previewCardTitle: {
    ...TYPOGRAPHY.cardTitle,
    marginBottom: 2,
  },
  previewSubcaption: {
    ...TYPOGRAPHY.caption,
  },
  previewAmount: {
    ...TYPOGRAPHY.financialAmount,
    color: COLORS.primaryNavy,
  },
  badgeStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
  },
  inputLabel: {
    ...COMPONENT_STYLES.inputLabel,
  },
  textInput: {
    ...COMPONENT_STYLES.textInput,
    marginBottom: SPACING.XS,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginBottom: SPACING.SM,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
    marginTop: SPACING.MD,
  },
  flexButton: {
    flex: 1,
  },
  primaryButton: {
    ...COMPONENT_STYLES.primaryButton,
  },
  primaryButtonText: {
    ...COMPONENT_STYLES.primaryButtonText,
  },
  secondaryButton: {
    ...COMPONENT_STYLES.secondaryButton,
  },
  secondaryButtonText: {
    ...COMPONENT_STYLES.secondaryButtonText,
  },
  footerCard: {
    marginTop: SPACING.SM,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.MD,
    alignItems: 'center',
  },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: SPACING.XS,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.success,
    marginRight: SPACING.SM,
  },
  statusText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.primaryText,
    fontWeight: '700',
  },
  footerMeta: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    textAlign: 'center',
  },
});
