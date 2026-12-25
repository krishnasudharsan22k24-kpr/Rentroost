import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AgreementForm, EmptyState, Header, LoadingIndicator } from '../components';
import { getAgreementById, updateAgreement } from '../database';
import { STACK_ROUTES } from '../navigation/routes';
import { COMPONENT_STYLES, SPACING } from '../styles/theme';

/**
 * Rental agreement editing screen preventing overwrites on expired or terminated agreements.
 */
export default function EditAgreementScreen({
  navigation,
  route,
  agreement: propAgreement,
}) {
  const incoming = propAgreement || route?.params?.agreement || null;
  const agreementId = route?.params?.agreementId || incoming?.id || '';

  const [agreement, setAgreement] = useState(incoming);
  const [loading, setLoading] = useState(Boolean(agreementId) && !incoming);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const loadAgreement = useCallback(async () => {
    if (!agreementId) {
      setLoading(false);
      if (!incoming) {
        setLoadError('Agreement ID is missing.');
      }
      return;
    }

    if (!incoming) {
      setLoading(true);
    }
    setLoadError('');
    try {
      const saved = await getAgreementById(agreementId);
      if (!saved) {
        if (!incoming) {
          setAgreement(null);
          setLoadError('Rental agreement could not be found in SQLite storage.');
        }
        return;
      }
      setAgreement(saved);
    } catch (error) {
      if (!incoming) {
        setLoadError(
          error?.message || 'Unable to load agreement details from database.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, [agreementId, incoming]);

  useEffect(() => {
    loadAgreement();
  }, [loadAgreement]);

  const handleBack = () => {
    if (saving) return;
    if (navigation && typeof navigation.goBack === 'function') {
      navigation.goBack();
    }
  };

  const handleSave = async (values) => {
    if (saving || !agreement?.id) return;
    setSaving(true);
    setSubmitError('');

    try {
      const updated = await updateAgreement(agreement.id, values);
      const successMessage = `Agreement "${updated.agreementNumber}" updated successfully.`;

      const routes = navigation?.getState?.()?.routes || [];
      const prevRoute = routes[routes.length - 2];

      if (
        prevRoute?.name === STACK_ROUTES.AGREEMENT_DETAILS &&
        typeof navigation?.navigate === 'function'
      ) {
        navigation.navigate({
          name: STACK_ROUTES.AGREEMENT_DETAILS,
          params: {
            agreementId: updated.id,
            agreement: updated,
            successMessage,
          },
          merge: true,
        });
      } else {
        handleBack();
      }
    } catch (error) {
      setSubmitError(
        error?.message || 'Unable to update rental agreement in SQLite database.'
      );
    } finally {
      setSaving(false);
    }
  };

  const isLockedHistory =
    agreement &&
    (agreement.status === 'Terminated' || agreement.status === 'Expired');

  return (
    <View style={styles.screen}>
      <Header
        title="Edit Agreement"
        subtitle={agreement?.agreementNumber || 'Update Lease Terms'}
        showBack
        onBackPress={handleBack}
      />

      {loading ? (
        <LoadingIndicator fullScreen message="Loading rental agreement..." />
      ) : loadError || !agreement ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="document-text-outline"
            title="Unable to Load Agreement"
            description={loadError || 'This rental agreement is unavailable.'}
            actionLabel="Go Back"
            onActionPress={handleBack}
          />
        </View>
      ) : isLockedHistory ? (
        <View style={styles.centerWrapper}>
          <EmptyState
            iconName="lock-closed-outline"
            title={`${agreement.status} Agreement Locked`}
            description={`${agreement.status} rental agreements cannot be overwritten to preserve lease history. Use Renew Agreement from Agreement Details if issuing a new term.`}
            actionLabel="Back to Agreement Details"
            onActionPress={handleBack}
          />
        </View>
      ) : (
        <AgreementForm
          key={agreement.updatedAt || agreement.id}
          initialValues={agreement}
          isEditMode
          submitLabel="Save Changes"
          loading={saving}
          submitError={submitError}
          onSubmit={handleSave}
          onCancel={handleBack}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    ...COMPONENT_STYLES.screenContainer,
  },
  centerWrapper: {
    flex: 1,
    padding: SPACING.LG,
    justifyContent: 'center',
  },
});
