import { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';

type Props = {
  visible: boolean;
  url: string;
  onClose: () => void;
};

/**
 * Muestra el portal HTML publicado (misma experiencia que el navegador).
 * La sesión del WebView es independiente de la app: puede hacer falta iniciar sesión otra vez en la web.
 */
export function PortalWebModal({ visible, url, onClose }: Props) {
  const webRef = useRef<WebView>(null);
  const [loading, setLoading] = useState(true);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.safe}>
        <View style={styles.toolbar}>
          <Pressable style={styles.tbBtn} onPress={onClose} hitSlop={8}>
            <Text style={styles.tbBtnPrimary}>← Volver a la app</Text>
          </Pressable>
          <Pressable style={styles.tbBtn} onPress={() => webRef.current?.reload()} hitSlop={8}>
            <Text style={styles.tbBtnText}>Actualizar</Text>
          </Pressable>
        </View>
        <View style={styles.webWrap}>
          {loading ? (
            <View style={styles.loaderOverlay}>
              <ActivityIndicator size="large" color="#00d4aa" />
              <Text style={styles.loaderHint}>Cargando portal…</Text>
            </View>
          ) : null}
          <WebView
            ref={webRef}
            source={{ uri: url }}
            style={styles.web}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            onError={() => setLoading(false)}
            onHttpError={() => setLoading(false)}
            javaScriptEnabled
            domStorageEnabled
            setSupportMultipleWindows={false}
            allowsBackForwardNavigationGestures
            {...(Platform.OS === 'ios' ? { sharedCookiesEnabled: true } : {})}
            {...(Platform.OS === 'android'
              ? {
                  thirdPartyCookiesEnabled: true,
                  mixedContentMode: 'compatibility' as const,
                }
              : {})}
          />
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#0c0e12',
  },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#2d3139',
    backgroundColor: '#1a1d23',
  },
  tbBtn: {
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  tbBtnPrimary: {
    color: '#00d4aa',
    fontSize: 15,
    fontWeight: '600',
  },
  tbBtnText: {
    color: '#9aa0a6',
    fontSize: 15,
  },
  webWrap: {
    flex: 1,
    position: 'relative',
    backgroundColor: '#fff',
  },
  web: {
    flex: 1,
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(12,14,18,0.85)',
    zIndex: 2,
  },
  loaderHint: {
    marginTop: 12,
    color: '#9aa0a6',
    fontSize: 14,
  },
});
