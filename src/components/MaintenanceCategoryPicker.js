import { useState } from 'react';
import {
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';
import { MAINTENANCE_CATEGORIES } from '../utils/validators';
import CustomButton from './CustomButton';

const CATEGORY_ICON_MAP = {
  Plumbing: 'water-outline',
  Electrical: 'flash-outline',
  Painting: 'color-palette-outline',
  Cleaning: 'sparkles-outline',
  Carpentry: 'hammer-outline',
  'Air Conditioning': 'snow-outline',
  'Water Supply': 'rainy-outline',
  'Structural Repairs': 'business-outline',
  'Pest Control': 'bug-outline',
  'Appliance Repair': 'tv-outline',
  'General Maintenance': 'construct-outline',
  Other: 'ellipsis-horizontal-circle-outline',
};

/**
 * Reusable 12-category maintenance picker supporting optional "All" mode for history filters
 * or strict single selection in Add/Edit Maintenance and Service Provider forms.
 */
export default function MaintenanceCategoryPicker({
  label = 'Maintenance Category',
  required = false,
  selectedCategory = 'Plumbing',
  onSelect,
  includeAllOption = false,
  error = '',
  style,
}) {
  const [modalVisible, setModalVisible] = useState(false);

  const options = includeAllOption
    ? ['All', ...MAINTENANCE_CATEGORIES]
    : MAINTENANCE_CATEGORIES;
  const activeIcon =
    CATEGORY_ICON_MAP[selectedCategory] || 'construct-outline';

  const handleChoose = (category) => {
    setModalVisible(false);
    if (typeof onSelect === 'function') {
      onSelect(category);
    }
  };

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={styles.requiredMark}> *</Text> : null}
        </Text>
      ) : null}

      <TouchableOpacity
        style={[styles.selector, error ? styles.selectorError : null]}
        onPress={() => setModalVisible(true)}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selectedCategory}`}
      >
        <View style={styles.selectorLeft}>
          <View style={styles.iconBadge}>
            <Ionicons name={activeIcon} size={18} color={COLORS.primaryNavy} />
          </View>
          <Text style={styles.selectorText}>{selectedCategory}</Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={COLORS.secondaryText} />
      </TouchableOpacity>

      {error ? <Text style={styles.errorText}>{error}</Text> : null}

      <Modal
        visible={modalVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Category</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close category selector"
              >
                <Ionicons name="close" size={22} color={COLORS.primaryText} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.grid}
            >
              {options.map((cat) => {
                const selected = selectedCategory === cat;
                const iconName = CATEGORY_ICON_MAP[cat] || 'apps-outline';
                return (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.itemRow, selected ? styles.itemRowSelected : null]}
                    onPress={() => handleChoose(cat)}
                    activeOpacity={0.8}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={cat}
                  >
                    <View style={styles.itemLeft}>
                      <View
                        style={[
                          styles.itemIcon,
                          selected ? styles.itemIconSelected : null,
                        ]}
                      >
                        <Ionicons
                          name={iconName}
                          size={18}
                          color={selected ? COLORS.white : COLORS.primaryNavy}
                        />
                      </View>
                      <Text
                        style={[
                          styles.itemText,
                          selected ? styles.itemTextSelected : null,
                        ]}
                      >
                        {cat}
                      </Text>
                    </View>
                    {selected ? (
                      <Ionicons
                        name="checkmark-circle"
                        size={20}
                        color={COLORS.secondaryEmerald}
                      />
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <CustomButton
              title="Cancel"
              variant="outlined"
              onPress={() => setModalVisible(false)}
              fullWidth
              style={styles.cancelBtn}
            />
          </View>
        </View>
      </Modal>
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
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.input,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.SM + 3,
  },
  selectorError: {
    borderColor: COLORS.error,
  },
  selectorLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    flex: 1,
  },
  iconBadge: {
    width: 30,
    height: 30,
    borderRadius: RADIUS.small,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectorText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.container,
    borderTopRightRadius: RADIUS.container,
    maxHeight: '80%',
    padding: SPACING.XL,
    ...SHADOWS.floating,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  modalTitle: {
    ...TYPOGRAPHY.sectionHeading,
  },
  grid: {
    paddingBottom: SPACING.MD,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    paddingHorizontal: SPACING.MD,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: SPACING.SM,
    backgroundColor: COLORS.white,
  },
  itemRowSelected: {
    borderColor: COLORS.secondaryEmerald,
    backgroundColor: COLORS.secondaryEmeraldSoft,
  },
  itemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.MD,
  },
  itemIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.md,
    backgroundColor: COLORS.primaryNavySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemIconSelected: {
    backgroundColor: COLORS.primaryNavy,
  },
  itemText: {
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    fontWeight: '600',
  },
  itemTextSelected: {
    color: COLORS.primaryNavy,
    fontWeight: '700',
  },
  cancelBtn: {
    marginTop: SPACING.SM,
  },
});
