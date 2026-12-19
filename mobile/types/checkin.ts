export interface DailyCheckin {
  date: string;
  mood: number; // 1-10
  sleep: number; // hours
  energy: number; // 1-10
  stress: number; // 1-10
  symptoms: string[];
  notes?: string;
  phq9Score?: number;
  ymrsScore?: number;
  cssrsResponse?: string;
  completedAt: Date;
}
