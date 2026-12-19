import React, { useState } from "react";
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import Slider from "@react-native-community/slider";
import { Colors, Spacing, Radius } from "../../constants/theme";
import { SYMPTOMS_LIST } from "../../constants/symptoms";
import { PHQ9_QUESTIONS, CSSRS_BRIEF } from "../../constants/clinicalScales";
import { useCheckin } from "../../hooks/useCheckin";

export default function TodayScreen() {
  const [step, setStep] = useState(0); // Multi-step check-in
  const [mood, setMood] = useState(5);
  const [sleep, setSleep] = useState(7);
  const [energy, setEnergy] = useState(5);
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const { saveCheckin } = useCheckin();

  const MOOD_LABELS = ["Very low", "Low", "Neutral", "Good", "Elevated"];

  const handleComplete = async () => {
    await saveCheckin({
      mood,
      sleep,
      energy,
      symptoms,
      date: new Date().toISOString(),
    });
    setStep(4); // completion screen
  };

  // Step 0: Mood
  // Step 1: Sleep & Energy
  // Step 2: Symptoms
  // Step 3: Medications + Brief Safety screen (C-SSRS item)
  // Step 4: Complete

  return (
    <ScrollView style={styles.container}>
      {/* Implement multi-step check-in here */}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    padding: Spacing.lg,
  },
});
