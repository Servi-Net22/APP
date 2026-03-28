import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';
import * as DocumentPicker from 'expo-document-picker';
import {
  cacheDirectory,
  writeAsStringAsync,
  EncodingType,
} from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getPortalWebUrl, SOPORTE_RECLAMOS_URL } from '../constants';
import { PortalWebModal } from './PortalWebModal';
import type { Cliente, ComprobanteRow, FacturaRow } from '../lib/portalData';
import {
  exportCuentaCorrienteCsv,
  fetchComprobantesData,
  fetchFacturasData,
  formatValorCuenta,
  mergeCuentaCorriente,
  uploadComprobante,
} from '../lib/portalData';

type Props = {
  supabase: SupabaseClient;
  cliente: Cliente;
  onSignOut: () => void;
};

function sanitizeFileBase(name: string): string {
  return String(name || 'archivo')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .trim()
    .slice(0, 120) || 'archivo';
}

export function PortalDashboard({ supabase, cliente, onSignOut }: Props) {
  const [facturas, setFacturas] = useState<FacturaRow[]>([]);
  const [comprobantes, setComprobantes] = useState<ComprobanteRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exportMsg, setExportMsg] = useState('');
  const [uploadErr, setUploadErr] = useState('');
  const [uploadOk, setUploadOk] = useState('');
  const [uploading, setUploading] = useState(false);
  const [pickOpen, setPickOpen] = useState(false);
  const [portalWebOpen, setPortalWebOpen] = useState(false);
  const [selectedFacturaId, setSelectedFacturaId] = useState<string | null>(null);
  const selectedFacturaLabel =
    facturas.find((f) => f.id === selectedFacturaId)?.nombre || 'Seleccionar factura…';

  async function loadData() {
    const f = await fetchFacturasData(supabase, cliente.id);
    const c = await fetchComprobantesData(supabase, cliente.id);
    setFacturas(f);
    setComprobantes(c);
  }

  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadData().finally(() => {
      if (alive) setLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [supabase, cliente.id]);

  useEffect(() => {
    if (!facturas.length) return;
    if (selectedFacturaId && facturas.some((x) => x.id === selectedFacturaId)) return;
    setSelectedFacturaId(facturas[0].id);
  }, [facturas, selectedFacturaId]);

  async function refresh() {
    setRefreshing(true);
    setExportMsg('');
    await loadData();
    setRefreshing(false);
  }

  async function openUrl(url: string) {
    const ok = await Linking.canOpenURL(url);
    if (ok) await Linking.openURL(url);
  }

  async function exportCsv() {
    setExportMsg('');
    try {
      const f = await fetchFacturasData(supabase, cliente.id);
      const c = await fetchComprobantesData(supabase, cliente.id);
      const rows = mergeCuentaCorriente(f, c);
      if (!rows.length) {
        setExportMsg('No hay movimientos para exportar.');
        return;
      }
      const csv = exportCuentaCorrienteCsv(cliente.empresa || 'cuenta', rows);
      const base = sanitizeFileBase(cliente.empresa || 'cuenta') + '-cuenta-corriente.csv';
      const cacheDir = cacheDirectory;
      if (!cacheDir) {
        setExportMsg('No hay carpeta temporal en este dispositivo.');
        return;
      }
      const path = `${cacheDir}${base}`;
      await writeAsStringAsync(path, csv, {
        encoding: EncodingType.UTF8,
      });
      const can = await Sharing.isAvailableAsync();
      if (can) {
        await Sharing.shareAsync(path, {
          mimeType: 'text/csv',
          dialogTitle: 'Exportar cuenta corriente',
        });
        setExportMsg('Listo. Elegí dónde guardar o compartir el CSV.');
      } else {
        setExportMsg('No se pudo abrir el menú de compartir en este dispositivo.');
      }
    } catch (e) {
      setExportMsg(e instanceof Error ? e.message : 'Error al exportar.');
    }
  }

  async function pickAndUpload() {
    setUploadErr('');
    setUploadOk('');
    if (!selectedFacturaId) {
      setUploadErr('Seleccioná una factura asociada al comprobante.');
      return;
    }
    const result = await DocumentPicker.getDocumentAsync({
      copyToCacheDirectory: true,
      type: '*/*',
    });
    if (result.canceled || !result.assets?.length) return;
    const asset = result.assets[0];
    setUploading(true);
    try {
      await uploadComprobante(
        supabase,
        cliente.id,
        selectedFacturaId,
        asset.uri,
        asset.mimeType ?? undefined
      );
      setUploadOk('Comprobante subido correctamente.');
      await loadData();
    } catch (e) {
      setUploadErr(e instanceof Error ? e.message : 'Error al subir.');
    } finally {
      setUploading(false);
    }
  }

  async function openSoporte() {
    await openUrl(SOPORTE_RECLAMOS_URL);
  }

  function openPortalWeb() {
    const u = getPortalWebUrl();
    if (!u) {
      Alert.alert(
        'URL del portal web',
        'Definí en mobile/.env la variable EXPO_PUBLIC_PORTAL_WEB_URL con la dirección completa del portal publicado (ej. https://www.tusitio.com/portal-clientes.html). Reiniciá Expo con npx expo start -c.',
        [{ text: 'Entendido' }]
      );
      return;
    }
    setPortalWebOpen(true);
  }

  const portalWebUrl = getPortalWebUrl();

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      {portalWebUrl ? (
        <PortalWebModal visible={portalWebOpen} url={portalWebUrl} onClose={() => setPortalWebOpen(false)} />
      ) : null}

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Mi espacio</Text>
          <Text style={styles.sub}>{cliente.empresa || cliente.email || ''}</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable style={styles.btnGhost} onPress={openPortalWeb}>
            <Text style={styles.btnGhostText}>Portal web</Text>
          </Pressable>
          <Pressable style={styles.btnGhost} onPress={openSoporte}>
            <Text style={styles.btnGhostText}>Soporte / reclamos</Text>
          </Pressable>
          <Pressable style={styles.btnGhost} onPress={onSignOut}>
            <Text style={styles.btnGhostText}>Salir</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Sitio web del portal</Text>
        <Text style={styles.cardDesc}>
          «Portal web» abre la misma página que usás en el navegador (diseño completo). La sesión puede ser distinta a la
          de esta app: si hace falta, iniciá sesión de nuevo ahí.
        </Text>
        <Pressable style={styles.btnPrimary} onPress={openPortalWeb}>
          <Text style={styles.btnPrimaryText}>Abrir portal web</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Cuenta corriente</Text>
        <Text style={styles.cardDesc}>Exportá el resumen en CSV (podés abrirlo en Excel o Drive).</Text>
        <Pressable style={styles.btnPrimary} onPress={exportCsv} disabled={loading}>
          <Text style={styles.btnPrimaryText}>Descargar CSV</Text>
        </Pressable>
        {exportMsg ? <Text style={styles.msg}>{exportMsg}</Text> : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Subir comprobante de pago</Text>
        <Text style={styles.cardDesc}>Elegí la factura a la que corresponde y adjuntá el archivo.</Text>
        <Pressable style={styles.selectFake} onPress={() => setPickOpen(true)}>
          <Text style={styles.selectFakeText} numberOfLines={2}>
            {selectedFacturaLabel}
          </Text>
        </Pressable>
        <Pressable
          style={[styles.btnPrimary, uploading && styles.btnDisabled]}
          onPress={pickAndUpload}
          disabled={uploading || loading}
        >
          {uploading ? (
            <ActivityIndicator color="#0c0e12" />
          ) : (
            <Text style={styles.btnPrimaryText}>Elegir archivo y subir</Text>
          )}
        </Pressable>
        {uploadErr ? <Text style={styles.err}>{uploadErr}</Text> : null}
        {uploadOk ? <Text style={styles.ok}>{uploadOk}</Text> : null}
      </View>

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Facturas</Text>
        <Pressable onPress={refresh} disabled={refreshing}>
          <Text style={styles.link}>{refreshing ? '…' : 'Actualizar'}</Text>
        </Pressable>
      </View>
      {loading ? (
        <ActivityIndicator color="#00d4aa" style={styles.loader} />
      ) : facturas.length === 0 ? (
        <Text style={styles.empty}>No hay facturas cargadas.</Text>
      ) : (
        <FlatList
          data={facturas}
          scrollEnabled={false}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={styles.listItem}>
              <Pressable onPress={() => openUrl(item.archivo_url)}>
                <Text style={styles.linkItem}>{item.nombre || 'Factura'}</Text>
              </Pressable>
              <Text style={styles.meta}>
                {item.fecha ? new Date(item.fecha).toLocaleDateString('es-AR') : ''}
                {item.numero_factura != null && String(item.numero_factura).trim() !== ''
                  ? ` · Nº ${String(item.numero_factura).trim()}`
                  : ''}
                {item.valor != null && item.valor !== '' ? ` · ${formatValorCuenta(item.valor)}` : ''}
              </Text>
            </View>
          )}
        />
      )}

      <Text style={styles.sectionTitle}>Comprobantes</Text>
      {loading ? null : comprobantes.length === 0 ? (
        <Text style={styles.empty}>Todavía no subiste comprobantes.</Text>
      ) : (
        <FlatList
          data={comprobantes}
          scrollEnabled={false}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <View style={styles.listItem}>
              <Pressable onPress={() => openUrl(item.archivo_url)}>
                <Text style={styles.linkItem}>Comprobante: {item.factura_nombre || 'Factura'}</Text>
              </Pressable>
              <Text style={styles.meta}>
                {item.fecha ? new Date(item.fecha).toLocaleDateString('es-AR') : ''}
                {item.factura_numero != null && String(item.factura_numero).trim() !== ''
                  ? ` · Nº ${String(item.factura_numero).trim()}`
                  : ''}
                {item.factura_valor != null && String(item.factura_valor).trim() !== ''
                  ? ` · ${formatValorCuenta(item.factura_valor)}`
                  : ''}
              </Text>
            </View>
          )}
        />
      )}

      <Modal visible={pickOpen} animationType="slide" transparent>
        <Pressable style={styles.modalBackdrop} onPress={() => setPickOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Factura asociada</Text>
            <FlatList
              data={facturas}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <Pressable
                  style={styles.modalRow}
                  onPress={() => {
                    setSelectedFacturaId(item.id);
                    setPickOpen(false);
                  }}
                >
                  <Text style={styles.modalRowText}>{item.nombre || 'Factura'}</Text>
                </Pressable>
              )}
              ListEmptyComponent={<Text style={styles.empty}>No hay facturas. No podés subir comprobantes aún.</Text>}
            />
            <Pressable style={styles.btnGhost} onPress={() => setPickOpen(false)}>
              <Text style={styles.btnGhostText}>Cerrar</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Text style={styles.footer}>
        Los reclamos y tickets de soporte se gestionan en el mismo sistema que el portal web (enlace arriba).
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
    width: '100%',
  },
  scrollContent: {
    paddingBottom: 40,
    maxWidth: 440,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    marginBottom: 20,
  },
  headerText: {
    marginBottom: 12,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#e8eaed',
  },
  sub: {
    fontSize: 15,
    color: '#9aa0a6',
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  btnGhost: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 8,
    backgroundColor: '#1a1d23',
    borderWidth: 1,
    borderColor: '#2d3139',
  },
  btnGhostText: {
    color: '#9aa0a6',
    fontSize: 14,
  },
  card: {
    backgroundColor: '#1a1d23',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#2d3139',
    padding: 16,
    marginBottom: 20,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e8eaed',
    marginBottom: 6,
  },
  cardDesc: {
    fontSize: 13,
    color: '#9aa0a6',
    marginBottom: 12,
    lineHeight: 18,
  },
  btnPrimary: {
    backgroundColor: '#00d4aa',
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnPrimaryText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0c0e12',
  },
  btnDisabled: {
    opacity: 0.7,
  },
  selectFake: {
    borderWidth: 1,
    borderColor: '#2d3139',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    marginBottom: 12,
    backgroundColor: '#0c0e12',
  },
  selectFakeText: {
    fontSize: 15,
    color: '#e8eaed',
  },
  msg: {
    marginTop: 10,
    fontSize: 12,
    color: '#9aa0a6',
  },
  err: {
    marginTop: 8,
    fontSize: 13,
    color: '#f87171',
  },
  ok: {
    marginTop: 8,
    fontSize: 13,
    color: '#34d399',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#e8eaed',
    marginBottom: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  link: {
    color: '#00d4aa',
    fontSize: 14,
  },
  loader: {
    marginVertical: 16,
  },
  empty: {
    color: '#6b7280',
    fontSize: 14,
    marginBottom: 16,
  },
  listItem: {
    marginBottom: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2d3139',
  },
  linkItem: {
    color: '#00d4aa',
    fontSize: 15,
  },
  meta: {
    color: '#9aa0a6',
    fontSize: 12,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: '#1a1d23',
    borderRadius: 12,
    padding: 16,
    maxHeight: '70%',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '600',
    color: '#e8eaed',
    marginBottom: 12,
  },
  modalRow: {
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#2d3139',
  },
  modalRowText: {
    color: '#e8eaed',
    fontSize: 15,
  },
  footer: {
    fontSize: 11,
    color: '#6b7280',
    lineHeight: 16,
    marginTop: 8,
    textAlign: 'center',
  },
});
