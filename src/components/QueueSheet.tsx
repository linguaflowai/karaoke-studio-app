import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { QueueItem, usePlaybackQueue } from '../playback/PlaybackQueue';
import { useTheme } from '../theme/ThemeContext';
import { useI18n } from '../i18n/I18nContext';

interface QueueSheetProps {
  visible: boolean;
  onClose: () => void;
  /** Wird nach dem Tippen auf einen Eintrag aufgerufen (Index ist bereits gesetzt) */
  onSelect: (item: QueueItem) => void;
}

/** Wiedergabeliste als Bottom-Sheet: Eintrag antippen = abspielen, x = entfernen. */
export const QueueSheet: React.FC<QueueSheetProps> = ({ visible, onClose, onSelect }) => {
  const { colors } = useTheme();
  const { t } = useI18n();
  const queue = usePlaybackQueue();
  const insets = useSafeAreaInsets();

  return (
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <TouchableOpacity style={{ flex: 1 }} activeOpacity={1} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: 16 + insets.bottom,
            },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: colors.border }]} />
          <View style={styles.header}>
            <Text style={{ color: colors.textPrimary, fontSize: 18, fontWeight: '800' }}>
              {t.queueTitle} ({queue.items.length})
            </Text>
            <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
              {queue.items.length > 0 ? (
                <TouchableOpacity onPress={queue.clear} hitSlop={8}>
                  <Text style={{ color: colors.accent, fontWeight: '700' }}>{t.queueClear}</Text>
                </TouchableOpacity>
              ) : null}
              <TouchableOpacity onPress={onClose} hitSlop={10}>
                <Text style={{ color: colors.textSecondary, fontSize: 24 }}>×</Text>
              </TouchableOpacity>
            </View>
          </View>
          {queue.items.length === 0 ? (
            <Text style={{ color: colors.textSecondary, textAlign: 'center', paddingVertical: 28 }}>
              {t.queueEmpty}
            </Text>
          ) : (
            <ScrollView showsVerticalScrollIndicator={false}>
              {queue.items.map((item, index) => {
                const active = index === queue.index;
                return (
                  <TouchableOpacity
                    key={`${item.id}-${index}`}
                    onPress={() => {
                      const picked = queue.jumpTo(index);
                      if (picked) onSelect(picked);
                    }}
                    style={[
                      styles.row,
                      { backgroundColor: active ? colors.surfaceElevated : 'transparent' },
                    ]}
                  >
                    <Text style={{ width: 22, color: active ? colors.accent : colors.textSecondary, fontWeight: '800' }}>
                      {active ? '▸' : index + 1}
                    </Text>
                    <Text style={{ fontSize: 16 }}>{item.type === 'project' ? '🎤' : item.kind === 'video' ? '🎬' : '🎵'}</Text>
                    <Text
                      numberOfLines={2}
                      style={{
                        flex: 1,
                        color: colors.textPrimary,
                        fontWeight: active ? '800' : '600',
                        fontSize: 14,
                      }}
                    >
                      {item.title}
                    </Text>
                    <TouchableOpacity onPress={() => queue.removeAt(index)} hitSlop={10}>
                      <Text style={{ color: colors.textSecondary, fontSize: 20 }}>×</Text>
                    </TouchableOpacity>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  sheet: {
    maxHeight: '75%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 10 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingHorizontal: 8, borderRadius: 10 },
});
