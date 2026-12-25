import { Modal, StyleSheet, Text, TouchableWithoutFeedback, View } from 'react-native';
import CustomButton from './CustomButton';
import { useAppTheme } from '../context/ThemeContext';
import { COLORS, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Reusable modal confirmation dialog for destructive or important landlord actions.
 */
export default function ConfirmationDialog({
  visible = false,
  title = 'Confirm Action',
  description = '',
  cancelText = 'Cancel',
  confirmText = 'Confirm',
  confirmVariant = 'danger',
  onCancel,
  onConfirm,
  loading = false,
  disabled = false,
}) {
  const { colors } = useAppTheme();
  const isBusyOrDisabled = loading || disabled;

  const handleRequestClose = () => {
    if (!loading && typeof onCancel === 'function') {
      onCancel();
    }
  };

  return (
    <Modal
      visible={Boolean(visible)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={handleRequestClose}
    >
      <TouchableWithoutFeedback onPress={handleRequestClose}>
        <View style={styles.backdrop}>
          <TouchableWithoutFeedback>
            <View
              style={[
                styles.dialog,
                {
                  backgroundColor: colors.cardBg,
                  borderColor: colors.border,
                },
              ]}
              accessibilityViewIsModal
              accessibilityLabel={title}
            >
              <Text style={[styles.title, { color: colors.headingText }]}>
                {title}
              </Text>
              {description ? (
                <Text
                  style={[styles.description, { color: colors.secondaryText }]}
                >
                  {description}
                </Text>
              ) : null}

              <View style={styles.actionsRow}>
                <CustomButton
                  title={cancelText}
                  onPress={onCancel}
                  variant="outlined"
                  disabled={loading}
                  style={styles.actionButton}
                />
                <CustomButton
                  title={confirmText}
                  onPress={onConfirm}
                  variant={confirmVariant}
                  loading={loading}
                  disabled={isBusyOrDisabled}
                  style={styles.actionButton}
                />
              </View>
            </View>
          </TouchableWithoutFeedback>
        </View>
      </TouchableWithoutFeedback>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XXL,
  },
  dialog: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.container,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: SPACING.XXL,
    ...SHADOWS.floating,
  },
  title: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.primaryText,
    marginBottom: SPACING.SM,
  },
  description: {
    ...TYPOGRAPHY.bodySecondary,
    marginBottom: SPACING.XL,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: SPACING.MD,
  },
  actionButton: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: SPACING.MD,
  },
});
