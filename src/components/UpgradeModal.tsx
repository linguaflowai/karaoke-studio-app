import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';
import { usePro } from '../pro/ProContext';
import { StudioButton } from './StudioButton';

export const UpgradeModal: React.FC = () => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const pro = usePro();

  const limitReached = pro.remaining <= 0;
  const unlockLabel = pro.price ? `${t.proUnlockBtn} · ${pro.price}` : t.proUnlockBtn;

  return (
    <Modal visible={pro.upgradeVisible} transparent animationType="fade" onRequestClose={pro.closeUpgrade}>
      <Pressable style={styles.backdrop} onPress={pro.closeUpgrade}>
        <Pressable
          onPress={() => {}}
          style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <Text style={styles.icon}>🎤</Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{t.proUpgradeTitle}</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {limitReached ? t.proLimitReached : t.proUpgradeIntro}
          </Text>

          <View style={[styles.box, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}>
            <Text style={[styles.point, { color: colors.textPrimary }]}>✓ {t.proPointUnlimited}</Text>
            <Text style={[styles.point, { color: colors.textPrimary }]}>✓ {t.proPointKeepFree}</Text>
            <Text style={[styles.point, { color: colors.textPrimary }]}>✓ {t.proPointOnce}</Text>
          </View>

          <Text style={[styles.price, { color: colors.textSecondary }]}>
            {pro.price ? `${t.proPriceLabel}: ${pro.price}` : t.proPriceFallback}
          </Text>

          <StudioButton label={unlockLabel} loading={pro.busy} onPress={pro.buy} />
          <StudioButton variant="secondary" label={t.proRestoreBtn} disabled={pro.busy} onPress={pro.restore} />
          <StudioButton variant="ghost" label={t.proLater} onPress={pro.closeUpgrade} />
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', padding: 20 },
  card: { borderRadius: 24, borderWidth: 1, padding: 20, gap: 12 },
  icon: { fontSize: 40, textAlign: 'center' },
  title: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  box: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 6 },
  point: { fontSize: 14, fontWeight: '600' },
  price: { fontSize: 13, textAlign: 'center' },
});
