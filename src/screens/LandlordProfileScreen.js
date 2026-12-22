import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { CustomButton, Header, SectionHeader, StatusBadge } from '../components';
import { getInitials } from '../components/TenantCard';
import { STACK_ROUTES } from '../navigation/routes';
import { COLORS, COMPONENT_STYLES, RADIUS, SHADOWS, SPACING, TYPOGRAPHY } from '../styles/theme';

/**
 * Landlord profile view displaying contact details and receipt identity.
 */
export default function LandlordProfileScreen({ navigation, route, profile: propProfile }) {
  const profile = propProfile || route?.params?.profile || {
    fullName: '',
    mobile: '',
    email: '',
    address: '',
    businessName: '',
  };

  const hasName = Boolean(String(profile.fullName || '').trim());
  const displayName = hasName ? profile.fullName : 'Landlord Profile Not Set';
  const initials = hasName ? getInitials(profile.fullName) : 'LR';

  const handleBack = () => {
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  return (
    <View style={styles.screen}>
      <Header
        title="Landlord Profile"
        subtitle="Account & Receipt Header"
        showBack
        onBackPress={handleBack}
      />

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.heroTop}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{initials}</Text>
            </View>
            <StatusBadge
              status={hasName ? 'Active' : 'Pending'}
              label={hasName ? 'Configured' : 'Setup Pending'}
              size="sm"
            />
          </View>
          <Text style={styles.heroName}>{displayName}</Text>
          {profile.businessName ? (
            <Text style={styles.heroBusiness}>{profile.businessName}</Text>
          ) : (
            <Text style={styles.heroBusiness}>
              Used for digital rent receipts and landlord records
            </Text>
          )}
        </View>

        <SectionHeader title="Profile Details" />
        <View style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.label}>Landlord Name</Text>
            <Text style={styles.value}>{profile.fullName || 'Not configured'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Mobile Number</Text>
            <Text style={styles.value}>{profile.mobile || 'Not configured'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Email Address</Text>
            <Text style={styles.value}>{profile.email || 'Not configured'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Address</Text>
            <Text style={styles.value}>{profile.address || 'Not configured'}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.row}>
            <Text style={styles.label}>Business Name</Text>
            <Text style={styles.value}>{profile.businessName || 'Optional'}</Text>
          </View>
        </View>

        <CustomButton
          title="Edit Profile"
          variant="primary"
          leftIcon={<Ionicons name="create-outline" size={18} color={COLORS.white} />}
          onPress={() =>
            navigation?.navigate(STACK_ROUTES.EDIT_PROFILE, { profile })
          }
          fullWidth
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  scroll: {
    flex: 1,
  },
  content: {
    ...COMPONENT_STYLES.screenContentContainer,
    paddingTop: SPACING.LG,
  },
  heroCard: {
    backgroundColor: COLORS.primaryNavy,
    borderRadius: RADIUS.container,
    padding: SPACING.XL,
    marginBottom: SPACING.XXL,
    ...SHADOWS.propertyCard,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  avatar: {
    width: 54,
    height: 54,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primaryNavyLight,
    borderWidth: 1.5,
    borderColor: COLORS.secondaryEmerald,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...TYPOGRAPHY.sectionHeading,
    color: COLORS.white,
  },
  heroName: {
    ...TYPOGRAPHY.mainHeading,
    fontSize: 22,
    lineHeight: 28,
    color: COLORS.white,
    marginBottom: SPACING.XS,
  },
  heroBusiness: {
    ...TYPOGRAPHY.body,
    color: '#CBD5E1',
  },
  card: {
    ...COMPONENT_STYLES.whiteCard,
    marginBottom: SPACING.XL,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: SPACING.SM + 2,
    gap: SPACING.MD,
  },
  divider: {
    height: 1,
    backgroundColor: COLORS.divider,
  },
  label: {
    ...TYPOGRAPHY.caption,
    color: COLORS.secondaryText,
  },
  value: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
    color: COLORS.primaryText,
    textAlign: 'right',
    flexShrink: 1,
  },
});
