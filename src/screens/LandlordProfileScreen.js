import { useCallback, useEffect, useState } from 'react';
import {
  Image,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
  CustomButton,
  EmptyState,
  Header,
  LoadingIndicator,
} from '../components';
import { useAppTheme } from '../context/ThemeContext';
import { getPropertyOwnerOverview } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { RADIUS, SPACING, TYPOGRAPHY } from '../styles/theme';

function getInitials(name = 'L') {
  const words = String(name || 'L')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return String(words[0] || 'L')
    .slice(0, 2)
    .toUpperCase();
}

function formatResidentialAddress(profile = {}) {
  return [profile.address, profile.city, profile.state, profile.pinCode]
    .filter((part) => String(part || '').trim().length > 0)
    .join(', ');
}

/**
 * Displays saved Landlord Profile, Rental Business Summary, and Property Ownership overview from SQLite.
 */
export default function LandlordProfileScreen({ navigation }) {
  const { colors } = useAppTheme();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [overview, setOverview] = useState(null);

  const loadProfileData = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setErrorMessage('');

    try {
      const data = await getPropertyOwnerOverview();
      setOverview(data);
    } catch (error) {
      setErrorMessage(error?.message || 'Unable to load landlord profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadProfileData(false);
  }, [loadProfileData]);

  useFocusEffect(
    useCallback(() => {
      loadProfileData(false);
    }, [loadProfileData])
  );

  const profile = overview?.profile || {};
  const properties = overview?.properties || [];
  const stats = overview?.stats || {
    totalProperties: 0,
    totalFlats: 0,
    occupiedFlats: 0,
  };
  const fullResidentialAddress = formatResidentialAddress(profile);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <Header
        title="Landlord Profile"
        subtitle="Owner contact, business details & properties"
        onBackPress={() => navigation.goBack()}
      />

      {loading && !overview ? (
        <LoadingIndicator message="Loading landlord profile..." />
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadProfileData(true)}
              colors={[colors.secondaryEmerald]}
            />
          }
          showsVerticalScrollIndicator={false}
        >
          {errorMessage ? (
            <View
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.errorSoft,
                  borderColor: colors.error,
                },
              ]}
            >
              <Text style={[styles.errorText, { color: colors.error }]}>
                {errorMessage}
              </Text>
            </View>
          ) : null}

          {/* PERSONAL PROFILE CARD */}
          <View
            style={[
              styles.heroCard,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            {profile.profilePhotoUri && profile.profilePhotoAvailable ? (
              <Image
                source={{ uri: profile.profilePhotoUri }}
                style={styles.avatarImage}
              />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: colors.primaryNavy },
                ]}
              >
                <Text style={styles.avatarText}>
                  {getInitials(profile.fullName || profile.businessName || 'RR')}
                </Text>
              </View>
            )}

            <Text style={[styles.heroName, { color: colors.headingText }]}>
              {profile.fullName || 'Set Landlord Profile'}
            </Text>
            <Text style={[styles.heroSub, { color: colors.secondaryText }]}>
              {profile.businessName
                ? profile.businessName
                : 'Individual Property Owner (On-Device Profile)'}
            </Text>

            {profile.profilePhotoUri && !profile.profilePhotoAvailable ? (
              <Text style={[styles.photoWarn, { color: colors.warning }]}>
                Profile photo file missing from device storage. Edit profile to
                select a new photo.
              </Text>
            ) : null}

            <View style={styles.heroActions}>
              <CustomButton
                title="Edit Profile"
                variant="primary"
                onPress={() => navigation.navigate(STACK_ROUTES.EDIT_PROFILE)}
                style={styles.heroBtn}
              />
              <CustomButton
                title="Business Info"
                variant="outlined"
                onPress={() => navigation.navigate(STACK_ROUTES.BUSINESS_INFO)}
                style={styles.heroBtn}
              />
            </View>
          </View>

          {/* CONTACT & RESIDENTIAL DETAILS */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
              Personal & Contact Information
            </Text>

            <View style={[styles.row, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>
                Mobile Number
              </Text>
              <Text style={[styles.value, { color: colors.primaryText }]}>
                {profile.phone || 'Not added'}
              </Text>
            </View>

            <View style={[styles.row, { borderBottomColor: colors.divider }]}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>
                Email Address
              </Text>
              <Text style={[styles.value, { color: colors.primaryText }]}>
                {profile.email || 'Not added'}
              </Text>
            </View>

            <View style={styles.rowLast}>
              <Text style={[styles.label, { color: colors.secondaryText }]}>
                Residential Address
              </Text>
              <Text style={[styles.value, { color: colors.primaryText }]}>
                {fullResidentialAddress || 'Not added'}
              </Text>
            </View>
          </View>

          {/* RENTAL BUSINESS DETAILS */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
                Rental Business Details
              </Text>
              <TouchableOpacity
                onPress={() => navigation.navigate(STACK_ROUTES.BUSINESS_INFO)}
                accessibilityRole="button"
                accessibilityLabel="Edit Business Information"
              >
                <Text style={[styles.linkText, { color: colors.secondaryEmerald }]}>
                  Edit
                </Text>
              </TouchableOpacity>
            </View>

            {profile.hasBusinessProfile ? (
              <>
                <View style={[styles.row, { borderBottomColor: colors.divider }]}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>
                    Business Name
                  </Text>
                  <Text style={[styles.value, { color: colors.primaryText }]}>
                    {profile.businessName || 'Optional / Not set'}
                  </Text>
                </View>
                <View style={[styles.row, { borderBottomColor: colors.divider }]}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>
                    Business Phone
                  </Text>
                  <Text style={[styles.value, { color: colors.primaryText }]}>
                    {profile.businessPhone || profile.phone || 'Not set'}
                  </Text>
                </View>
                <View style={[styles.row, { borderBottomColor: colors.divider }]}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>
                    Business Email
                  </Text>
                  <Text style={[styles.value, { color: colors.primaryText }]}>
                    {profile.businessEmail || profile.email || 'Not set'}
                  </Text>
                </View>
                <View style={styles.rowLast}>
                  <Text style={[styles.label, { color: colors.secondaryText }]}>
                    Business Address
                  </Text>
                  <Text style={[styles.value, { color: colors.primaryText }]}>
                    {profile.businessAddress || 'Not set'}
                  </Text>
                </View>
              </>
            ) : (
              <Text style={[styles.mutedBody, { color: colors.secondaryText }]}>
                Operating as an individual landlord. You can optionally add a
                business name, contact info, or logo for PDF rent receipts and
                financial reports (no GST registration required).
              </Text>
            )}
          </View>

          {/* PROPERTY OWNERSHIP INFORMATION */}
          <View
            style={[
              styles.card,
              { backgroundColor: colors.cardBg, borderColor: colors.border },
            ]}
          >
            <Text style={[styles.sectionTitle, { color: colors.headingText }]}>
              Property Ownership Summary
            </Text>
            <Text style={[styles.ownerStats, { color: colors.secondaryText }]}>
              {stats.totalProperties} {stats.totalProperties === 1 ? 'Property' : 'Properties'} •{' '}
              {stats.totalFlats} Total Flats • {stats.occupiedFlats} Occupied
            </Text>

            {properties.length === 0 ? (
              <EmptyState
                iconName="business-outline"
                title="No Properties Added Yet"
                description="Properties you create will appear here automatically under your ownership."
                actionLabel="Add Property"
                onActionPress={() =>
                  navigation.navigate(STACK_ROUTES.ADD_PROPERTY)
                }
              />
            ) : (
              properties.map((prop, index) => (
                <TouchableOpacity
                  key={prop.id}
                  style={[
                    styles.propertyRow,
                    {
                      borderBottomColor: colors.divider,
                      borderBottomWidth: index === properties.length - 1 ? 0 : 1,
                    },
                  ]}
                  onPress={() =>
                    navigation.navigate(STACK_ROUTES.PROPERTY_DETAILS, {
                      propertyId: prop.id,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`View ${prop.propertyName}`}
                >
                  <View
                    style={[
                      styles.propBadge,
                      { backgroundColor: colors.primaryNavySoft },
                    ]}
                  >
                    <Ionicons
                      name="business-outline"
                      size={18}
                      color={colors.secondaryEmerald}
                    />
                  </View>
                  <View style={styles.propInfo}>
                    <Text style={[styles.propName, { color: colors.primaryText }]}>
                      {prop.propertyName}
                    </Text>
                    <Text
                      style={[styles.propMeta, { color: colors.secondaryText }]}
                    >
                      {prop.address}
                    </Text>
                    <Text
                      style={[
                        styles.propFlats,
                        { color: colors.secondaryEmerald },
                      ]}
                    >
                      {prop.occupiedFlats}/{prop.totalFlats} flats occupied
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.mutedText}
                  />
                </TouchableOpacity>
              ))
            )}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: SPACING.LG, paddingBottom: SPACING.XXXL },
  errorBanner: {
    borderWidth: 1,
    borderRadius: RADIUS.md,
    padding: SPACING.MD,
    marginBottom: SPACING.LG,
  },
  errorText: { ...TYPOGRAPHY.caption, fontWeight: '600' },
  heroCard: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.XXL,
    alignItems: 'center',
    marginBottom: SPACING.LG,
  },
  avatarImage: {
    width: 82,
    height: 82,
    borderRadius: 41,
    marginBottom: SPACING.MD,
  },
  avatarFallback: {
    width: 82,
    height: 82,
    borderRadius: 41,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACING.MD,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  heroName: {
    ...TYPOGRAPHY.sectionHeading,
    textAlign: 'center',
  },
  heroSub: {
    ...TYPOGRAPHY.bodySecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: SPACING.LG,
  },
  photoWarn: {
    ...TYPOGRAPHY.caption,
    textAlign: 'center',
    marginBottom: SPACING.MD,
  },
  heroActions: {
    flexDirection: 'row',
    width: '100%',
    gap: SPACING.MD,
  },
  heroBtn: { flex: 1 },
  card: {
    borderRadius: RADIUS.card,
    borderWidth: 1,
    padding: SPACING.LG,
    marginBottom: SPACING.LG,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  sectionTitle: {
    ...TYPOGRAPHY.cardTitle,
    marginBottom: SPACING.SM,
  },
  linkText: {
    ...TYPOGRAPHY.caption,
    fontWeight: '700',
  },
  row: {
    paddingVertical: SPACING.MD,
    borderBottomWidth: 1,
  },
  rowLast: {
    paddingTop: SPACING.MD,
  },
  label: {
    ...TYPOGRAPHY.caption,
    marginBottom: 4,
  },
  value: {
    ...TYPOGRAPHY.body,
    fontWeight: '600',
  },
  mutedBody: {
    ...TYPOGRAPHY.bodySecondary,
    lineHeight: 20,
  },
  ownerStats: {
    ...TYPOGRAPHY.caption,
    fontWeight: '600',
    marginBottom: SPACING.MD,
  },
  propertyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.MD,
    gap: SPACING.MD,
  },
  propBadge: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  propInfo: { flex: 1 },
  propName: { ...TYPOGRAPHY.cardTitle, fontSize: 15 },
  propMeta: { ...TYPOGRAPHY.caption, marginTop: 2 },
  propFlats: { ...TYPOGRAPHY.caption, fontWeight: '700', marginTop: 2 },
});
