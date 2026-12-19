
// services/notifications.ts
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';

export const scheduleMedReminder = async (med: Medication): Promise<void> => {
  for (const timeStr of med.times) {
    const [hours, minutes] = timeStr.split(':').map(Number);

    await Notifications.scheduleNotificationAsync({
      content: {
        title: `💊 Time for ${med.name}`,
        body: `${med.dose} · Tap to log in MindBridge`,
        data: { medicationId: med.id, action: 'take_med' },
        categoryIdentifier: 'MEDICATION',
      },
      trigger: {
        hour: hours,
        minute: minutes,
        repeats: true,
      },
    });
  }
};

// Set up notification categories with actions
export const setupNotificationCategories = async (): Promise<void> => {
  await Notifications.setNotificationCategoryAsync('MEDICATION', [
    { identifier: 'TAKEN', buttonTitle: '✓ Taken', options: { isDestructive: false } },
    { identifier: 'SNOOZE', buttonTitle: '⏰ Remind in 30 min', options: {} },
    { identifier: 'SKIP', buttonTitle: 'Skip this dose', options: { isDestructive: true } },
  ]);
};
```

---