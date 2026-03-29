import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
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
import { getWebSectionUrl, SOPORTE_RECLAMOS_URL } from '../constants';
import { PortalWebModal } from './PortalWebModal';
import type { Cliente, ComprobanteRow, FacturaRow } from '../lib/portalData';
import {
  exportCuentaCorrienteCsv,
  fetchComprobantesData,
  fetchFacturasData,
  formatFechaDisplay,
  formatValorCuenta,
  mergeCuentaCorriente,
  updateClienteProfile,
  uploadComprobante,
} from '../lib/portalData';

type Props = {
  supabase: SupabaseClient;
  cliente: Cliente;
  onSignOut: () => void;
  onClienteUpdated: () => void | Promise<void>;
};

function sanitizeFileBase(name: string): string {
  return (
    String(name || 'archivo')
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .trim()
      .slice(0, 120) || 'archivo'
  );
}

const COL_W = {
  nombre: 130,
  fecha: 88,
  numero: 72,
  importe: 88,
  descF: 100,
  comp: 130,
};

/** Imagen de cabecera en `assets/hero-web.jpg` (JPEG o PNG real; un JPEG con extensión `.png` rompe el build Android). */
const HERO_WEB = require('../../assets/hero-web.jpg');

export function PortalDashboard({ supabase, cliente, onSignOut, onClienteUpdated }: Props) {
  const [clienteLocal, setClienteLocal] = useState(cliente);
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
  const [editOpen, setEditOpen] = useState(false);
  const [editEmpresa, setEditEmpresa] = useState('');
  const [editDir, setEditDir] = useState('');
  const [editServ, setEditServ] = useState('');
  const [saving, setSaving] = useState(false);
  const [editErr, setEditErr] = useState('');

  useEffect(() => {
    setClienteLocal(cliente);
  }, [cliente]);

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
      const csv = exportCuentaCorrienteCsv(clienteLocal.empresa || 'cuenta', rows);
      const base = sanitizeFileBase(clienteLocal.empresa || 'cuenta') + '-cuenta-corriente.csv';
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
    const u = getWebSectionUrl();
    if (!u) {
      Alert.alert(
        'URL del sitio web',
        'Definí en mobile/.env EXPO_PUBLIC_SITE_URL (página principal, opcional) o EXPO_PUBLIC_PORTAL_WEB_URL (portal HTML), con la dirección completa (https://…). Reiniciá Expo con npx expo start -c.',
        [{ text: 'Entendido' }]
      );
      return;
    }
    setPortalWebOpen(true);
  }

  function openEdit() {
    setEditErr('');
    setEditEmpresa(clienteLocal.empresa || '');
    setEditDir(clienteLocal.direccion || '');
    setEditServ(clienteLocal.servicio_contratado || '');
    setEditOpen(true);
  }

  async function saveEdit() {
    setEditErr('');
    const emp = editEmpresa.trim();
    if (!emp) {
      setEditErr('La razón social es obligatoria.');
      return;
    }
    setSaving(true);
    const { error } = await updateClienteProfile(supabase, cliente.id, {
      empresa: emp,
      direccion: editDir.trim() || null,
      servicio_contratado: editServ.trim() || null,
    });
    setSaving(false);
    if (error) {
      setEditErr(error.message);
      return;
    }
    setEditOpen(false);
    await onClienteUpdated();
  }

  const webSectionUrl = getWebSectionUrl();

  function comprobantesDeFactura(fid: string) {
    return comprobantes.filter((c) => c.factura_id === fid);
  }

  return (
    <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
      {webSectionUrl ? (
        <PortalWebModal visible={portalWebOpen} url={webSectionUrl} onClose={() => setPortalWebOpen(false)} />
      ) : null}

      <Modal visible={editOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.editCard}>
            <Text style={styles.editTitle}>Editar datos</Text>
            <Text style={styles.label}>Razón social</Text>
            <TextInput
              style={styles.input}
              value={editEmpresa}
              onChangeText={setEditEmpresa}
              placeholder="Empresa"
              placeholderTextColor="#6b7280"
            />
            <Text style={styles.label}>Dirección</Text>
            <TextInput
              style={styles.input}
              value={editDir}
              onChangeText={setEditDir}
              placeholder="Dirección"
              placeholderTextColor="#6b7280"
            />
            <Text style={styles.label}>Servicio contratado</Text>
            <TextInput
              style={styles.input}
              value={editServ}
              onChangeText={setEditServ}
              placeholder="Servicio"
              placeholderTextColor="#6b7280"
            />
            {editErr ? <Text style={styles.err}>{editErr}</Text> : null}
            <View style={styles.editActions}>
              <Pressable style={styles.btnGhost} onPress={() => setEditOpen(false)}>
                <Text style={styles.btnGhostText}>Cancelar</Text>
              </Pressable>
              <Pressable style={styles.btnPrimary} onPress={saveEdit} disabled={saving}>
                {saving ? <ActivityIndicator color="#0c0e12" /> : <Text style={styles.btnPrimaryText}>Guardar</Text>}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {webSectionUrl ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Servi-Net</Text>
          <Text style={styles.cardDesc}>
            Tocá la imagen o el botón para abrir el sitio en pantalla completa (la sesión puede diferir de esta app).
          </Text>
          <Pressable
            onPress={openPortalWeb}
            style={({ pressed }) => [styles.webHeroImageWrap, pressed && styles.webHeroImageWrapPressed]}
            accessibilityRole="button"
            accessibilityLabel="Abrir sitio web a pantalla completa"
          >
            <Image source={HERO_WEB} style={styles.webHeroImage} resizeMode="cover" accessibilityIgnoresInvertColors />
          </Pressable>
          <Pressable style={styles.btnPrimary} onPress={openPortalWeb}>
            <Text style={styles.btnPrimaryText}>Abrir sitio web</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={styles.header}>
        <View style={styles.headerText}>
          <Text style={styles.title}>Mi espacio</Text>
          <Text style={styles.sub}>{clienteLocal.empresa || clienteLocal.email || ''}</Text>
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
        <View style={styles.cardTitleRow}>
          <Text style={styles.cardTitle}>Datos del cliente</Text>
          <Pressable style={styles.btnMini} onPress={openEdit}>
            <Text style={styles.btnMiniText}>Editar</Text>
          </Pressable>
        </View>
        <View style={styles.profileRow}>
          <Text style={styles.profileLabel}>Nombre / razón social</Text>
          <Text style={styles.profileValue}>{clienteLocal.empresa?.trim() || '—'}</Text>
        </View>
        <View style={styles.profileRow}>
          <Text style={styles.profileLabel}>Email</Text>
          <Text style={styles.profileValue}>{clienteLocal.email?.trim() || '—'}</Text>
        </View>
        <View style={styles.profileRow}>
          <Text style={styles.profileLabel}>Fecha de alta</Text>
          <Text style={styles.profileValue}>{formatFechaDisplay(clienteLocal.created_at)}</Text>
        </View>
        <View style={styles.profileRow}>
          <Text style={styles.profileLabel}>Dirección</Text>
          <Text style={styles.profileValue}>{clienteLocal.direccion?.trim() || '—'}</Text>
        </View>
        <View style={styles.profileRow}>
          <Text style={styles.profileLabel}>Servicio contratado</Text>
          <Text style={styles.profileValue}>{clienteLocal.servicio_contratado?.trim() || '—'}</Text>
        </View>
        <Text style={styles.profileHint}>El email lo gestiona tu cuenta de acceso. Podés editar razón social, dirección y servicio.</Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Cuenta corriente</Text>
        <Text style={styles.cardDesc}>
          Exportá el mismo resumen unificado (facturas y comprobantes) en CSV para Excel o Drive.
        </Text>
        <Pressable style={styles.btnPrimary} onPress={exportCsv} disabled={loading}>
          <Text style={styles.btnPrimaryText}>Descargar CSV</Text>
        </Pressable>
        {exportMsg ? <Text style={styles.msg}>{exportMsg}</Text> : null}
      </View>

      <View style={styles.rowBetween}>
        <Text style={styles.sectionTitle}>Facturas y comprobantes</Text>
        <Pressable onPress={refresh} disabled={refreshing}>
          <Text style={styles.link}>{refreshing ? '…' : 'Actualizar'}</Text>
        </Pressable>
      </View>
      {loading ? (
        <ActivityIndicator color="#00d4aa" style={styles.loader} />
      ) : facturas.length === 0 ? (
        <Text style={styles.empty}>No hay facturas cargadas.</Text>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator style={styles.tableScroll}>
          <View>
            <View style={styles.tableRow}>
              <Text style={[styles.th, { width: COL_W.nombre }]}>Nombre factura</Text>
              <Text style={[styles.th, { width: COL_W.fecha }]}>Fecha</Text>
              <Text style={[styles.th, { width: COL_W.numero }]}>Nº</Text>
              <Text style={[styles.th, { width: COL_W.importe }]}>Importe</Text>
              <Text style={[styles.th, { width: COL_W.descF }]}>Factura</Text>
              <Text style={[styles.th, { width: COL_W.comp }]}>Comprobante</Text>
            </View>
            {facturas.map((f) => {
              const comps = comprobantesDeFactura(f.id);
              const extF = f.archivo_url.match(/\.([a-zA-Z0-9]+)(\?|$)/)?.[1] || 'pdf';
              return (
                <View key={f.id} style={styles.tableRow}>
                  <Text style={[styles.td, { width: COL_W.nombre }]} numberOfLines={3}>
                    {f.nombre || 'Factura'}
                  </Text>
                  <Text style={[styles.td, { width: COL_W.fecha }]}>
                    {f.fecha ? formatFechaDisplay(f.fecha) : '—'}
                  </Text>
                  <Text style={[styles.td, { width: COL_W.numero }]} numberOfLines={2}>
                    {f.numero_factura != null && String(f.numero_factura).trim() !== ''
                      ? String(f.numero_factura).trim()
                      : '—'}
                  </Text>
                  <Text style={[styles.td, styles.tdNum, { width: COL_W.importe }]}>
                    {f.valor != null && f.valor !== '' ? formatValorCuenta(f.valor) : '—'}
                  </Text>
                  <View style={[styles.tdCell, { width: COL_W.descF }]}>
                    <Pressable style={styles.btnMiniDl} onPress={() => openUrl(f.archivo_url)}>
                      <Text style={styles.btnMiniDlText}>Descargar</Text>
                    </Pressable>
                  </View>
                  <View style={[styles.tdCell, { width: COL_W.comp }]}>
                    {comps.length === 0 ? (
                      <Text style={styles.tdMuted}>—</Text>
                    ) : (
                      comps.map((c) => (
                        <View key={c.id} style={styles.compBlock}>
                          <Text style={styles.compFecha}>{c.fecha ? formatFechaDisplay(c.fecha) : ''}</Text>
                          <Pressable style={styles.btnMiniDl} onPress={() => openUrl(c.archivo_url)}>
                            <Text style={styles.btnMiniDlText}>Descargar</Text>
                          </Pressable>
                        </View>
                      ))
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        </ScrollView>
      )}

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

      <Modal visible={pickOpen} animationType="slide" transparent>
        <Pressable style={styles.modalBackdrop} onPress={() => setPickOpen(false)}>
          <Pressable style={styles.modalCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.modalTitle}>Factura asociada</Text>
            <ScrollView style={styles.modalList}>
              {facturas.map((item) => (
                <Pressable
                  key={item.id}
                  style={styles.modalRow}
                  onPress={() => {
                    setSelectedFacturaId(item.id);
                    setPickOpen(false);
                  }}
                >
                  <Text style={styles.modalRowText}>{item.nombre || 'Factura'}</Text>
                </Pressable>
              ))}
            </ScrollView>
            {facturas.length === 0 ? (
              <Text style={styles.empty}>No hay facturas. No podés subir comprobantes aún.</Text>
            ) : null}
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
  cardTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#e8eaed',
    flex: 1,
  },
  cardDesc: {
    fontSize: 13,
    color: '#9aa0a6',
    marginBottom: 12,
    lineHeight: 18,
  },
  webHeroImageWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#2d3139',
    marginBottom: 12,
    backgroundColor: '#0c0e12',
  },
  webHeroImageWrapPressed: {
    opacity: 0.92,
  },
  webHeroImage: {
    width: '100%',
    height: 200,
    backgroundColor: '#1a1d23',
  },
  btnMini: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#2d3139',
  },
  btnMiniText: {
    color: '#00d4aa',
    fontSize: 13,
    fontWeight: '600',
  },
  profileRow: {
    marginBottom: 12,
  },
  profileLabel: {
    fontSize: 12,
    color: '#9aa0a6',
    marginBottom: 4,
  },
  profileValue: {
    fontSize: 15,
    color: '#e8eaed',
    lineHeight: 22,
  },
  profileHint: {
    marginTop: 8,
    fontSize: 11,
    color: '#6b7280',
    lineHeight: 16,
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
  tableScroll: {
    marginBottom: 16,
    maxHeight: 480,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderBottomWidth: 1,
    borderBottomColor: '#2d3139',
    paddingVertical: 8,
    paddingRight: 8,
  },
  th: {
    fontSize: 10,
    fontWeight: '700',
    color: '#9aa0a6',
    textTransform: 'uppercase',
    paddingRight: 4,
  },
  td: {
    fontSize: 12,
    color: '#e8eaed',
    paddingRight: 4,
  },
  tdNum: {
    textAlign: 'right',
  },
  tdCell: {
    justifyContent: 'center',
  },
  tdMuted: {
    fontSize: 13,
    color: '#6b7280',
  },
  btnMiniDl: {
    backgroundColor: '#2d3139',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  btnMiniDlText: {
    color: '#00d4aa',
    fontSize: 11,
    fontWeight: '600',
  },
  compBlock: {
    marginBottom: 8,
  },
  compFecha: {
    fontSize: 10,
    color: '#9aa0a6',
    marginBottom: 4,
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
  modalList: {
    maxHeight: 280,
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
  editCard: {
    backgroundColor: '#1a1d23',
    borderRadius: 12,
    padding: 20,
    maxWidth: 400,
    width: '100%',
    alignSelf: 'center',
  },
  editTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#e8eaed',
    marginBottom: 16,
  },
  label: {
    fontSize: 13,
    color: '#9aa0a6',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#0c0e12',
    borderWidth: 1,
    borderColor: '#2d3139',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 12 : 8,
    fontSize: 16,
    color: '#e8eaed',
    marginBottom: 12,
  },
  editActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 8,
  },
});
