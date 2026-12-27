import { useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StyleSheet, Text, View } from 'react-native';
import Button from '../../components/Button';
import { Colors, Spacing, Typography } from '../../constants/theme';

export default function Welcome() {
  const router = useRouter();
  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.top}>
        <Text style={styles.logo}>MindBridge</Text>
        <Text style={styles.tagline}>A calm daily check-in that connects you with your care team.</Text>
        <View style={styles.points}>
          <Text style={styles.point}>Track your mood, sleep and medication in about two minutes a day.</Text>
          <Text style={styles.point}>Chat with an AI companion any time you want to talk something through.</Text>
          <Text style={styles.point}>You choose what is shared, and you can change it whenever you like.</Text>
        </View>
      </View>
      <View>
        <Text style={styles.disclaimer}>
          MindBridge is a support tool. It is not an emergency service and does not replace your doctor. If you are in danger, call 911 or 988.
        </Text>
        <Button title="Get started" onPress={() => router.push({ pathname: '/onboarding/setup', params: { mode: 'register' } })} />
        <View style={{ height: Spacing.md }} />
        <Button title="I already have an account" variant="secondary" onPress={() => router.push({ pathname: '/onboarding/setup', params: { mode: 'login' } })} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.background, padding: Spacing.xl, justifyContent: 'space-between' },
  top: { marginTop: Spacing.xxl },
  logo: { ...Typography.h1, fontSize: 34, color: Colors.primaryDark },
  tagline: { ...Typography.h2, color: Colors.text, marginTop: Spacing.md, lineHeight: 28 },
  points: { marginTop: Spacing.xl, gap: Spacing.md },
  point: { ...Typography.body, fontSize: 16, color: Colors.textSecondary, lineHeight: 23 },
  disclaimer: { ...Typography.caption, color: Colors.textMuted, textAlign: 'center', marginBottom: Spacing.lg, lineHeight: 17 },
});
