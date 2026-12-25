import { useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAppTheme } from '../context/ThemeContext';
import { COLORS, COMPONENT_STYLES, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Reusable labeled TextInput supporting validation errors, multiline,
 * secure entry, keyboard types, and disabled states.
 */
export default function CustomInput({
  label,
  value = '',
  onChangeText,
  placeholder = '',
  error = '',
  helperText = '',
  multiline = false,
  numberOfLines = 4,
  secureTextEntry = false,
  keyboardType = 'default',
  autoCapitalize = 'sentences',
  returnKeyType = 'done',
  maxLength,
  editable = true,
  disabled = false,
  required = false,
  style,
  inputStyle,
  accessibilityLabel,
}) {
  const { colors } = useAppTheme();
  const [isFocused, setIsFocused] = useState(false);
  const [isPasswordVisible, setIsPasswordVisible] = useState(false);

  const isEditable = editable && !disabled;
  const effectiveSecure = secureTextEntry && !isPasswordVisible;

  return (
    <View style={[styles.container, style]}>
      {label ? (
        <Text style={[styles.label, { color: colors.headingText }]}>
          {label}
          {required ? <Text style={styles.requiredMark}> *</Text> : null}
        </Text>
      ) : null}

      <View
        style={[
          styles.inputWrapper,
          {
            backgroundColor: colors.cardBg,
            borderColor: colors.border,
          },
          multiline ? styles.multilineWrapper : null,
          isFocused && isEditable ? COMPONENT_STYLES.textInputFocused : null,
          error ? COMPONENT_STYLES.textInputError : null,
          !isEditable
            ? {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
              }
            : null,
        ]}
      >
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedText}
          multiline={multiline}
          numberOfLines={multiline ? numberOfLines : 1}
          textAlignVertical={multiline ? 'top' : 'center'}
          secureTextEntry={effectiveSecure}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          returnKeyType={multiline ? 'default' : returnKeyType}
          maxLength={maxLength}
          editable={isEditable}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          accessibilityLabel={accessibilityLabel || label || placeholder || 'Text input'}
          accessibilityState={{ disabled: !isEditable }}
          style={[
            styles.input,
            { color: colors.primaryText },
            multiline ? styles.multilineInput : null,
            !isEditable ? { color: colors.secondaryText } : null,
            inputStyle,
          ]}
        />

        {secureTextEntry && !multiline ? (
          <TouchableOpacity
            style={styles.eyeButton}
            onPress={() => setIsPasswordVisible((prev) => !prev)}
            disabled={!isEditable}
            accessibilityRole="button"
            accessibilityLabel={isPasswordVisible ? 'Hide password' : 'Show password'}
          >
            <Ionicons
              name={isPasswordVisible ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.secondaryText}
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {error ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {error}
        </Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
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
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COMPONENT_STYLES.textInput.backgroundColor,
    borderWidth: COMPONENT_STYLES.textInput.borderWidth,
    borderColor: COMPONENT_STYLES.textInput.borderColor,
    borderRadius: COMPONENT_STYLES.textInput.borderRadius,
    minHeight: COMPONENT_STYLES.textInput.minHeight,
    paddingHorizontal: SPACING.LG,
  },
  multilineWrapper: {
    alignItems: 'flex-start',
    minHeight: 104,
    paddingVertical: SPACING.MD,
  },
  disabledWrapper: {
    backgroundColor: COLORS.surfaceAlt,
    borderColor: COLORS.border,
  },
  input: {
    flex: 1,
    ...TYPOGRAPHY.body,
    color: COLORS.primaryText,
    paddingVertical: SPACING.MD,
  },
  multilineInput: {
    minHeight: 80,
    paddingVertical: 0,
  },
  disabledInput: {
    color: COLORS.secondaryText,
  },
  eyeButton: {
    paddingLeft: SPACING.SM,
    paddingVertical: SPACING.XS,
  },
  errorText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.error,
    marginTop: SPACING.XS,
  },
  helperText: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
    marginTop: SPACING.XS,
  },
});
