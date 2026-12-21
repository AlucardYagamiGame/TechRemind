export interface ActivityDay {
  date: Date;
  count: number;
}

export interface TopicProgress {
  name: string;
  known: number;
  total: number;
  fadesToday: number;
  fadesNext7: number;
  practisedDaysAgo: number;
}
