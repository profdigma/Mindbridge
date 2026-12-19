import * as Notifications from "expo-notifications";

export type CrisisLevel = 1 | 2 | 3 | 4;

export interface CrisisAssessment {
  level: CrisisLevel;
  triggers: string[];
  recommendedAction: string;
}

export const assessCrisisLevel = (
  cssrsResponse: string,
  moodScore: number,
  passiveSignals: PassiveSignals,
  recentCheckins: DailyCheckin[],
): CrisisAssessment => {
  const triggers: string[] = [];
  let level: CrisisLevel = 1;

  // CSSRS positive response
  if (cssrsResponse.includes("ideation")) {
    triggers.push("Reported suicidal ideation");
    level = Math.max(level, 2) as CrisisLevel;
  }
  if (cssrsResponse.includes("plan") || cssrsResponse.includes("intent")) {
    triggers.push("Reported plan or intent");
    level = 3;
  }

  // Severe mood score
  if (moodScore <= 2) {
    triggers.push("Severe low mood");
    level = Math.max(level, 2) as CrisisLevel;
  }

  // Prodromal pattern: 3+ nights < 5 hrs sleep
  const recentSleep = recentCheckins.slice(-3).map((c) => c.sleep);
  if (recentSleep.every((s) => s < 5)) {
    triggers.push("Severely disrupted sleep pattern (3+ nights)");
    level = Math.max(level, 2) as CrisisLevel;
  }

  // Stopped app engagement (potential withdrawal)
  if (passiveSignals.daysSinceLastCheckin > 3) {
    triggers.push("Disengaged from app 3+ days");
    level = Math.max(level, 1) as CrisisLevel;
  }

  const actions = {
    1: "Offer in-app coping tools, suggest clinician contact",
    2: "Alert caregiver, send secure message to care team, provide crisis lines",
    3: "Immediate caregiver alert, clinical team call, display 988 prominently",
    4: "Display emergency services, notify all contacts, log for review",
  };

  return { level, triggers, recommendedAction: actions[level] };
};

export const sendCrisisAlert = async (
  patientId: string,
  level: CrisisLevel,
  caregiverPushToken: string,
): Promise<void> => {
  if (level >= 2) {
    await Notifications.scheduleNotificationAsync({
      content: {
        title: "⚠️ MindBridge Care Alert",
        body: `Your care circle member may need support. Please check in with them.`,
        data: { patientId, level, type: "crisis_alert" },
      },
      trigger: null, // immediate
    });
  }
  // Also send to backend → care team dashboard in real-time
};
