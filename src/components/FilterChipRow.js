import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { COLORS, COMPONENT_STYLES, RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Reusable filter or option chip bar supporting wrapped or horizontal scrolling layout.
 */
export default function FilterChipRow({
  options = [],
  selectedValue = '',
  onSelect,
  label = '',
  required = false,
  error = '',
  scrollable = false,
  style,
}) {
  const renderChips = () =>
    options.map((option) => {
      const value = typeof option === 'object' ? option.value : option;
      const chipLabel = typeof option === 'object' ? option.label : option;
      const selected = selectedValue === value;

      return (
        <TouchableOpacity
          key={String(value)}
          style={[
            styles.chip,
            scrollable ? styles.scrollableChip : null,
            selected ? styles.chipSelected : null,
          ]}
          onPress={() => typeof onSelect === 'function' && onSelect(value)}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityState={{ selected }}
          accessibilityLabel={String(chipLabel)}
        >
          <Text
            style={[
              styles.chipText,
              selected ? styles.chipTextSelected : null,
            ]}
          >
            {chipLabel}
          </Text>
        </TouchableOpacity>
      );
    });

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.requiredMark}> *</Text> : null}
        </Text>
      ) : null}

      {scrollable ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scrollRow}
        >
          {renderChips()}
        </ScrollView>
      ) : (
        <View style={styles.wrapRow}>{renderChips()}</View>
      )}

      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: SPACING.LG,
  },
  label: {
    ...COMPONENT_STYLES.inputLabel,
  },
  requiredMark: {
    color: COLORS.error,
  },
  scrollRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 2,
  },
  wrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACING.SM,
  },
  chip: {
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.SM,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.white,
  },
  scrollableChip: {
    marginRight: SPACING.SM,
  },
  chipSelected: {
    backgroundColor: COLORS.primaryNavy,
    borderColor: COLORS.primaryNavy,
  },
  chipText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    fontWeight: '600',
  },
  chipTextSelected: {
    color: COLORS.white,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
  },
});
