import { Pressable, StyleSheet, Text, View } from 'react-native';

type Props = {
  empresa?: string | null;
  onSignOut: () => void;
};

export function PendingApproval({ empresa, onSignOut }: Props) {
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Cuenta pendiente de aprobación</Text>
      <Text style={styles.body}>
        Tu registro fue recibido{empresa ? ` (${empresa})` : ''}. Un administrador revisará tu solicitud y te notificará por
        email cuando tu acceso esté autorizado.
      </Text>
      <Pressable style={styles.btn} onPress={onSignOut}>
        <Text style={styles.btnText}>Cerrar sesión</Text>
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
  title: {
    fontSize: 18,
    fontWeight: '600',
    color: '#fbbf24',
    marginBottom: 12,
    textAlign: 'center',
  },
  body: {
    fontSize: 15,
    color: '#e8eaed',
    lineHeight: 22,
    marginBottom: 20,
    textAlign: 'center',
  },
  btn: {
    backgroundColor: '#2d3139',
    borderRadius: 10,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnText: {
    fontSize: 16,
    color: '#e8eaed',
  },
});
