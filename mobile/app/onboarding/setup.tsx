import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Button from '../../components/Button';
import { Colors, Radius, Spacing, Typography } from '../../constants/theme';
import { usePatient } from '../../hooks/usePatient';

const DOB_RE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const EMAIL_RE = /^[^@ ]+@[^@ ]+[.][^@ ]+$/;

export default function Setup() {
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const router = useRouter();
  const { signIn, register } = usePatient();
  const [isLogin, setIsLogin] = useState(mode === 'login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [dob, setDob] = useState('');
  const [password, setPassword] = useState('');
  const [adult, setAdult] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const validate = (): string | null => {
    if (!EMAIL_RE.test(email.trim())) return 'Please enter a valid email address.';
    if (isLogin) return password ? null : 'Please enter your password.';
    if (!name.trim()) return 'Please enter your name.';
    if (!DOB_RE.test(dob.trim())) return 'Enter your date of birth as YYYY-MM-DD.';
    if (password.length < 10) return 'Your password needs at least 10 characters.';
    if (!adult) return 'You must confirm that you are 18 or older to create an account.';
    return null;
  };

  const submit = async () => {
    const problem = validate();
    if (problem) {
      setError(problem);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const patient = isLogin
        ? await signIn(email.trim(), password)
        : await register({ name: name.trim(), email: email.trim(), password, dateOfBirth: dob.trim() });
      if (!patient) {
        setError('Could not load your account. Please try again.');
        return;
      }
      router.replace(patient.onboardingComplete ? '/(tabs)' : '/onboarding/consent');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{isLogin ? 'Welcome back' : 'Create your account'}</Text>

          {!isLogin && (
            <>
              <Text style={styles.label}>Name</Text>
              <TextInput style={styles.input} value={name} onChangeText={setName} autoComplete="name" placeholder="Your name" />
            </>
          )}
          <Text style={styles.label}>Email</Text>
          <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@example.com" />
          {!isLogin && (
            <>
              <Text style={styles.label}>Date of birth</Text>
              <TextInput style={styles.input} value={dob} onChangeText={setDob} keyboardType="numbers-and-punctuation" placeholder="YYYY-MM-DD" />
            </>
          )}
          <Text style={styles.label}>Password</Text>
          <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry autoComplete={isLogin ? 'current-password' : 'new-password'} placeholder={isLogin ? 'Your password' : 'At least 10 characters'} />

          {!isLogin && (
            <View style={styles.row}>
              <Switch value={adult} onValueChange={setAdult} trackColor={{ true: Colors.primary }} />
              <Text style={styles.rowText}>I am 18 or older</Text>
            </View>
          )}

          {error ? <Text style={styles.error} accessibilityRole="alert">{error}</Text> : null}
          <Button title={isLogin ? 'Sign in' : 'Create account'} onPress={() => void submit()} loading={busy} />
          <View style={{ height: Spacing.md }} />
          <Button title={isLogin ? 'I need a new account' : 'I already have an account'} variant="secondary" onPress={() => { setIsLogin(!isLogin); setError(null); }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.xl },
  title: { ...Typography.h1, color: Colors.text, marginBottom: Spacing.lg },
  label: { ...Typography.h3, color: Colors.text, marginTop: Spacing.md, marginBottom: Spacing.xs },
  input: { backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.border, borderRadius: Radius.md, padding: Spacing.md, fontSize: 16, color: Colors.text },
  row: { flexDirection: 'row', alignItems: 'center', marginVertical: Spacing.lg, gap: Spacing.md },
  rowText: { ...Typography.body, fontSize: 15, color: Colors.text },
  error: { color: Colors.danger, marginVertical: Spacing.md, fontSize: 14 },
});
