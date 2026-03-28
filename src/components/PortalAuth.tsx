import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import type { SupabaseClient } from '@supabase/supabase-js';

type Tab = 'login' | 'registro';

type Props = {
  supabase: SupabaseClient;
};

export function PortalAuth({ supabase }: Props) {
  const [tab, setTab] = useState<Tab>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [empresa, setEmpresa] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleLogin() {
    setError('');
    setSuccess('');
    const e = email.trim();
    if (!e || !password) {
      setError('Completá email y contraseña.');
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: e, password });
    setBusy(false);
    if (err) setError(err.message);
    else setPassword('');
  }

  async function handleRegistro() {
    setError('');
    setSuccess('');
    const e = email.trim();
    const emp = empresa.trim();
    if (!emp || !e || !password) {
      setError('Completá empresa, email y contraseña.');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }
    setBusy(true);
    const { error: err } = await supabase.auth.signUp({
      email: e,
      password,
      options: { data: { empresa: emp } },
    });
    setBusy(false);
    if (err) {
      setError(err.message);
      return;
    }
    setSuccess('Registro enviado. Revisá tu email para confirmar. Luego podés iniciar sesión.');
    setPassword('');
    setEmpresa('');
  }

  return (
    <View style={styles.card}>
      <View style={styles.tabs}>
        <Pressable
          style={[styles.tab, tab === 'login' && styles.tabActive]}
          onPress={() => {
            setTab('login');
            setError('');
            setSuccess('');
          }}
        >
          <Text style={[styles.tabText, tab === 'login' && styles.tabTextActive]}>Iniciar sesión</Text>
        </Pressable>
        <Pressable
          style={[styles.tab, tab === 'registro' && styles.tabActive]}
          onPress={() => {
            setTab('registro');
            setError('');
            setSuccess('');
          }}
        >
          <Text style={[styles.tabText, tab === 'registro' && styles.tabTextActive]}>Registrarse</Text>
        </Pressable>
      </View>

      {tab === 'registro' ? (
        <Text style={styles.info}>
          Al registrarte, tu cuenta puede quedar en estado <Text style={styles.infoStrong}>pendiente de aprobación</Text>. Te
          notificaremos por email cuando un administrador autorice tu acceso.
        </Text>
      ) : null}

      {tab === 'registro' ? (
        <>
          <Text style={styles.label}>Empresa / Razón social</Text>
          <TextInput
            style={styles.input}
            value={empresa}
            onChangeText={setEmpresa}
            placeholder="Nombre de tu empresa"
            placeholderTextColor="#6b7280"
            autoCapitalize="words"
          />
        </>
      ) : null}

      <Text style={styles.label}>Email</Text>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="tu@email.com"
        placeholderTextColor="#6b7280"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
      />

      <Text style={styles.label}>Contraseña</Text>
      <TextInput
        style={styles.input}
        value={password}
        onChangeText={setPassword}
        placeholder="••••••••"
        placeholderTextColor="#6b7280"
        secureTextEntry
        textContentType="password"
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}
      {success ? <Text style={styles.success}>{success}</Text> : null}

      <Pressable
        style={[styles.btn, busy && styles.btnDisabled]}
        onPress={tab === 'login' ? handleLogin : handleRegistro}
        disabled={busy}
      >
        {busy ? (
          <ActivityIndicator color="#0c0e12" />
        ) : (
          <Text style={styles.btnText}>{tab === 'login' ? 'Entrar' : 'Solicitar registro'}</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
  },
  tabs: {
    flexDirection: 'row',
    marginBottom: 16,
    borderRadius: 10,
    overflow: 'hidden',
    backgroundColor: '#1a1d23',
  },
  tab: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
  },
  tabActive: {
    backgroundColor: '#2d3139',
  },
  tabText: {
    fontSize: 15,
    color: '#9aa0a6',
  },
  tabTextActive: {
    color: '#e8eaed',
    fontWeight: '600',
  },
  info: {
    fontSize: 13,
    color: '#9aa0a6',
    lineHeight: 20,
    marginBottom: 16,
  },
  infoStrong: {
    color: '#fbbf24',
    fontWeight: '600',
  },
  label: {
    fontSize: 13,
    color: '#9aa0a6',
    marginBottom: 6,
  },
  input: {
    backgroundColor: '#1a1d23',
    borderWidth: 1,
    borderColor: '#2d3139',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: Platform.OS === 'ios' ? 14 : 10,
    fontSize: 16,
    color: '#e8eaed',
    marginBottom: 16,
  },
  error: {
    color: '#f87171',
    fontSize: 14,
    marginBottom: 12,
  },
  success: {
    color: '#34d399',
    fontSize: 14,
    marginBottom: 12,
    lineHeight: 20,
  },
  btn: {
    backgroundColor: '#00d4aa',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  btnDisabled: {
    opacity: 0.7,
  },
  btnText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#0c0e12',
  },
});
