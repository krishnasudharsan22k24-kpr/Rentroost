import { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Header } from '../components';
import { useAppTheme } from '../context/ThemeContext';
import {
  DATE_FORMAT_OPTIONS,
  DISPLAY_CURRENCY_OPTIONS,
  THEME_MODE_OPTIONS,
} from '../database';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { formatINR, formatShortDate } from '../utils/formatters';

const SAMPLE_DATE_ISO = '2026-01-05';
const SAMPLE_AMOUNT = 125000;

/**
 * Interactive Appearance, Date Format, and Display Currency Preferences screen.
 */
export default function AppearanceSettingsScreen({ navigation }) {
  const {
    preferences,
    resolvedScheme,
    colors,
    applyPreferencesUpdate,
  } = useAppTheme();

  const [savingKey, setSavingKey] = useState('');
  const [feedback, setFeedback] = useState(null);

  const handleSelectPreference = async (patch, tag) => {
    setSavingKey(tag);
    setFeedback(null);
    try {
      await applyPreferencesUpdate(patch);
      setFeedback({
        type: 'success',
        text: 'Display preference saved and applied.',
      });
    } catch (error) {
      setFeedback({
        type: 'error',
        text: error?.message || 'Unable to update preference.',
      });
    } finally {
      setSavingKey('');
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Appearance & Formats"
        subtitle="Theme, date formatting, and display currency"
        onBackPress={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {feedback ? (
          <View
            style={[
              styles.banner,
              {
                backgroundColor:
                  feedback.type === 'error'
                    ? colors.errorSoft
                    : colors.successSoft,
                borderColor:
                  feedback.type === 'error' ? colors.error : colors.success,
              },
            ]}
          >
            <Text
              style={[
                styles.bannerText,
                {
                  color:
                    feedback.type === 'error' ? colors.error : colors.success,
                },
              ]}
            >
              {feedback.text}
            </Text>
          </View>
        ) : null}

        {/* THEME MODE */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
              App Appearance
            </Text>
            <Text style={[styles.activeTag, { color: colors.secondaryEmerald }]}>
              Active: {resolvedScheme === 'dark' ? 'Dark' : 'Light'}
            </Text>
          </View>
          <Text style={[styles.sectionDesc, { color: colors.secondaryText }]}>
            Choose Light, Dark, or follow your Android system setting.
          </Text>

          {THEME_MODE_OPTIONS.map((option) => {
            const selected = preferences.themeMode === option.key;
            return (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: selected
                      ? colors.secondaryEmeraldSoft
                      : colors.surfaceElevated,
                    borderColor: selected
                      ? colors.secondaryEmerald
                      : colors.border,
                  },
                ]}
                onPress={() =>
                  handleSelectPreference({ themeMode: option.key }, `theme_${option.key}`)
                }
                disabled={Boolean(savingKey)}
                accessibilityRole="button"
                accessibilityLabel={`Theme ${option.label}`}
              >
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: colors.primaryText }]}>
                    {option.label}
                  </Text>
                  <Text
                    style={[
                      styles.optionSubtitle,
                      { color: colors.secondaryText },
                    ]}
                  >
                    {option.description}
                  </Text>
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={selected ? colors.secondaryEmerald : colors.mutedText}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* DATE FORMAT */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
              Date Format
            </Text>
            <Text style={[styles.activeTag, { color: colors.secondaryEmerald }]}>
              Preview: {formatShortDate(SAMPLE_DATE_ISO)}
            </Text>
          </View>
          <Text style={[styles.sectionDesc, { color: colors.secondaryText }]}>
            Updates displayed dates across Rent, Payments, Receipts, and Reports
            without modifying stored database dates.
          </Text>

          {DATE_FORMAT_OPTIONS.map((option) => {
            const selected = preferences.dateFormat === option.key;
            return (
              <TouchableOpacity
                key={option.key}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: selected
                      ? colors.secondaryEmeraldSoft
                      : colors.surfaceElevated,
                    borderColor: selected
                      ? colors.secondaryEmerald
                      : colors.border,
                  },
                ]}
                onPress={() =>
                  handleSelectPreference(
                    { dateFormat: option.key },
                    `date_${option.key}`
                  )
                }
                disabled={Boolean(savingKey)}
                accessibilityRole="button"
                accessibilityLabel={`Date format ${option.key}`}
              >
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: colors.primaryText }]}>
                    {option.label}
                  </Text>
                  <Text
                    style={[
                      styles.optionSubtitle,
                      { color: colors.secondaryText },
                    ]}
                  >
                    {option.description}
                  </Text>
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={selected ? colors.secondaryEmerald : colors.mutedText}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* DISPLAY CURRENCY */}
        <View
          style={[
            styles.card,
            { backgroundColor: colors.cardBg, borderColor: colors.border },
          ]}
        >
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
              Display Currency
            </Text>
            <Text style={[styles.activeTag, { color: colors.secondaryEmerald }]}>
              Preview: {formatINR(SAMPLE_AMOUNT)}
            </Text>
          </View>

          <View
            style={[
              styles.noticeBox,
              {
                backgroundColor: colors.warningSoft,
                borderColor: colors.warning,
              },
            ]}
          >
            <Ionicons
              name="alert-circle-outline"
              size={18}
              color={colors.warning}
              style={styles.noticeIcon}
            />
            <Text style={[styles.noticeText, { color: colors.warning }]}>
              Changing display currency changes the formatting symbol only and
              does not perform exchange-rate conversion or alter stored numeric
              amounts.
            </Text>
          </View>

          {DISPLAY_CURRENCY_OPTIONS.map((option) => {
            const selected = preferences.currencyCode === option.code;
            return (
              <TouchableOpacity
                key={option.code}
                style={[
                  styles.optionRow,
                  {
                    backgroundColor: selected
                      ? colors.secondaryEmeraldSoft
                      : colors.surfaceElevated,
                    borderColor: selected
                      ? colors.secondaryEmerald
                      : colors.border,
                  },
                ]}
                onPress={() =>
                  handleSelectPreference(
                    { currencyCode: option.code },
                    `currency_${option.code}`
                  )
                }
                disabled={Boolean(savingKey)}
                accessibilityRole="button"
                accessibilityLabel={`Currency ${option.code}`}
              >
                <View style={styles.optionTextWrap}>
                  <Text style={[styles.optionTitle, { color: colors.primaryText }]}>
                    {option.label}
                  </Text>
                  <Text
                    style={[
                      styles.optionSubtitle,
                      { color: colors.secondaryText },
                    ]}
                  >
                    {option.description}
                  </Text>
                </View>
                <Ionicons
                  name={selected ? 'checkmark-circle' : 'ellipse-outline'}
                  size={22}
                  color={selected ? colors.secondaryEmerald : colors.mutedText}
                />
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SPACING.LG, paddingBottom: SPACING.XXXL },
  banner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  bannerText: { ...TYPOGRAPHY.bodySecondary, fontWeight: '600' },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.XS,
  },
  sectionTitle: { ...TYPOGRAPHY.cardTitle },
  activeTag: { ...TYPOGRAPHY.caption, fontWeight: '700' },
  sectionDesc: { ...TYPOGRAPHY.caption, marginBottom: SPACING.MD, lineHeight: 18 },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.SM,
    gap: SPACING.MD,
  },
  optionTextWrap: { flex: 1 },
  optionTitle: { ...TYPOGRAPHY.body, fontWeight: '600' },
  optionSubtitle: { ...TYPOGRAPHY.caption, marginTop: 2 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.MD,
  },
  noticeIcon: { marginRight: SPACING.SM, marginTop: 1 },
  noticeText: { ...TYPOGRAPHY.caption, flex: 1, fontWeight: '600', lineHeight: 18 },
});
