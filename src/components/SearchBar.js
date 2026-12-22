import { useState } from 'react';
import { StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, COMPONENT_STYLES, SPACING } from '../styles/theme';

/**
 * Controlled search bar with search icon and one-tap clear button.
 */
export default function SearchBar({
  value = '',
  onChangeText,
  onClear,
  placeholder = 'Search...',
  style,
  accessibilityLabel,
}) {
  const [isFocused, setIsFocused] = useState(false);

  const handleClear = () => {
    if (typeof onClear === 'function') {
      onClear();
    } else if (typeof onChangeText === 'function') {
      onChangeText('');
    }
  };

  return (
    <View
      style={[
        styles.container,
        isFocused ? styles.focused : null,
        style,
      ]}
    >
      <Ionicons
        name="search"
        size={18}
        color={isFocused ? COLORS.primaryNavy : COLORS.secondaryText}
        style={styles.searchIcon}
      />

      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={COLORS.mutedText}
        returnKeyType="search"
        autoCapitalize="none"
        autoCorrect={false}
        onFocus={() => setIsFocused(true)}
        onBlur={() => setIsFocused(false)}
        accessibilityLabel={accessibilityLabel || placeholder}
        style={styles.input}
      />

      {value ? (
        <TouchableOpacity
          onPress={handleClear}
          style={styles.clearButton}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Clear search"
        >
          <Ionicons name="close-circle" size={18} color={COLORS.secondaryText} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...COMPONENT_STYLES.searchInputContainer,
  },
  focused: {
    borderColor: COLORS.borderFocus,
    borderWidth: 1.5,
  },
  searchIcon: {
    marginRight: SPACING.SM,
  },
  input: {
    ...COMPONENT_STYLES.searchInputText,
  },
  clearButton: {
    marginLeft: SPACING.SM,
    padding: 2,
  },
});
