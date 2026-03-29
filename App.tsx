import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import type { Session } from '@supabase/supabase-js';
import { PendingApproval } from './src/components/PendingApproval';
import { PortalAuth } from './src/components/PortalAuth';
import { PortalDashboard } from './src/components/PortalDashboard';
import {
  getSupabaseClient,
  getSupabaseEnvStatus,
  isSupabaseConfigured,
  runNetworkDiagnostics,
  type NetDiagResult,
} from './src/lib/supabase';
import { ensureClienteForUser, getCliente, type Cliente } from './src/lib/portalData';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [cliente, setCliente] = useState<Cliente | null>(null);
  const [clienteLoading, setClienteLoading] = useState(false);
  const [clienteError, setClienteError] = useState<string | null>(null);
  const [netDiag, setNetDiag] = useState<'idle' | 'checking' | NetDiagResult>('idle');

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase || !session) {
      setCliente(null);
      setClienteError(null);
      setClienteLoading(false);
      return;
    }

    let cancelled = false;
    setClienteLoading(true);
    setClienteError(null);

    const empresaMeta =
      typeof session.user.user_metadata?.empresa === 'string'
        ? session.user.user_metadata.empresa
        : undefined;

    ensureClienteForUser(supabase, session.user.id, session.user.email ?? undefined, empresaMeta).then(
      ({ cliente: c, error }) => {
        if (cancelled) return;
        setClienteLoading(false);
        if (!c) {
          setClienteError(error || 'No se pudo cargar tu perfil de cliente.');
          setCliente(null);
          return;
        }
        setCliente(c);
      }
    );

    return () => {
      cancelled = true;
    };
  }, [session]);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let alive = true;
    setNetDiag('checking');
    runNetworkDiagnostics().then((r) => {
      if (alive) setNetDiag(r);
    });
    return () => {
      alive = false;
    };
  }, []);

  const configured = isSupabaseConfigured();
  const envStatus = getSupabaseEnvStatus();
  const supabase = getSupabaseClient();

  const refreshCliente = useCallback(async () => {
    const sb = getSupabaseClient();
    if (!sb || !session) return;
    const c = await getCliente(sb, session.user.id, session.user.email ?? undefined);
    if (c) setCliente(c);
  }, [session]);

  async function handleSignOut() {
    const sb = getSupabaseClient();
    if (!sb) return;
    setClienteError(null);
    await sb.auth.signOut();
  }

  function renderSessionContent() {
    if (!supabase) return null;
    if (clienteLoading) {
      return <ActivityIndicator size="large" style={styles.loader} color="#00d4aa" />;
    }
    if (clienteError) {
      return (
        <View style={styles.card}>
          <Text style={styles.error}>{clienteError}</Text>
          <Text style={styles.hintMuted}>Si el problema continúa, pedí al administrador que revise la tabla clientes.</Text>
          <Pressable style={styles.btnSecondaryWrap} onPress={handleSignOut}>
            <Text style={styles.btnSecondaryText}>Cerrar sesión</Text>
          </Pressable>
        </View>
      );
    }
    if (!cliente) return null;
    if (cliente.estado === 'pendiente') {
      return <PendingApproval empresa={cliente.empresa} onSignOut={handleSignOut} />;
    }
    return (
      <PortalDashboard
        supabase={supabase}
        cliente={cliente}
        onSignOut={handleSignOut}
        onClienteUpdated={refreshCliente}
      />
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {envStatus === 'placeholder' ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Servi-Net</Text>
          <Text style={styles.hint}>
            EXPO_PUBLIC_SUPABASE_URL sigue con el ejemplo «TU_PROYECTO»: reemplazalo por la URL de tu proyecto. Guardá
            mobile/.env y reiniciá con npx expo start -c.
          </Text>
          <StatusBar style="light" />
        </ScrollView>
      ) : envStatus === 'missing' ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Servi-Net</Text>
          <Text style={styles.hint}>
            Copiá `.env.example` a `.env` y definí EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY.
          </Text>
          <StatusBar style="light" />
        </ScrollView>
      ) : !authReady ? (
        <View style={[styles.flex, styles.center]}>
          <ActivityIndicator size="large" color="#00d4aa" />
          <StatusBar style="light" />
        </View>
      ) : !session ? (
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Servi-Net</Text>
          <Text style={styles.sub}>Portal de clientes</Text>

          {configured && netDiag !== 'idle' && netDiag !== 'checking' ? (
            <Text style={netDiag.supabase.ok ? styles.netOk : styles.netBad} selectable>
              {`Host: ${netDiag.supabaseHost}\n`}
              {`Internet (HTTPS): ${netDiag.internet.ok ? 'OK' : 'falló'} — ${netDiag.internet.detail}\n`}
              {`Supabase: ${netDiag.supabase.ok ? 'OK' : 'falló'} — ${netDiag.supabase.detail}`}
            </Text>
          ) : null}
          {configured && netDiag === 'checking' ? (
            <Text style={styles.netPending}>Comprobando Internet y Supabase…</Text>
          ) : null}

          {supabase ? <PortalAuth supabase={supabase} /> : null}
          <StatusBar style="light" />
        </ScrollView>
      ) : (
        <View style={styles.sessionWrap}>
          {renderSessionContent()}
          <StatusBar style="light" />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: '#0c0e12',
  },
  center: {
    justifyContent: 'center',
  },
  sessionWrap: {
    flex: 1,
    paddingHorizontal: 20,
    paddingTop: Platform.OS === 'ios' ? 56 : 40,
    paddingBottom: 16,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingVertical: 48,
    justifyContent: 'center',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#e8eaed',
    marginBottom: 8,
    textAlign: 'center',
  },
  sub: {
    fontSize: 15,
    color: '#9aa0a6',
    marginBottom: 16,
    textAlign: 'center',
  },
  netOk: {
    fontSize: 12,
    color: '#34d399',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 18,
  },
  netBad: {
    fontSize: 12,
    color: '#fbbf24',
    textAlign: 'center',
    marginBottom: 16,
    lineHeight: 18,
  },
  netPending: {
    fontSize: 12,
    color: '#9aa0a6',
    textAlign: 'center',
    marginBottom: 16,
  },
  hint: {
    fontSize: 14,
    color: '#f59e0b',
    textAlign: 'center',
    lineHeight: 22,
  },
  hintMuted: {
    fontSize: 13,
    color: '#9aa0a6',
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 20,
  },
  loader: {
    marginTop: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  error: {
    color: '#f87171',
    fontSize: 15,
    textAlign: 'center',
    marginBottom: 8,
  },
  btnSecondaryWrap: {
    marginTop: 20,
    paddingVertical: 12,
    alignItems: 'center',
  },
  btnSecondaryText: {
    color: '#9aa0a6',
    fontSize: 15,
  },
});
