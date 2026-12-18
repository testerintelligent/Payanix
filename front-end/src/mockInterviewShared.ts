// Definitions shared by the Mock Interview Feedback form and its summary page (Agal tile).

export const MOCK_INTERVIEW_API_URL = `${process.env.REACT_APP_API_BASE_URL}/api/mock-interviews`;

export const interviewStreams = [
  "Functional",
  "Guidewire",
  "Test Automation",
  "Performance Testing",
  "Data Migration",
  "ETL DEV",
  "Agile",
];

export const subStreamOptions = [
  "GW - PC",
  "GW - BC",
  "GW - CC",
  "GW - Digital",
  "GW - Integration",
  "Selenium",
  "Java",
  "TestCafe",
  "Playwright-TypeScript",
  "Playwright-C#",
  "Testing",
  "API",
];

export const assessmentOptions = ["Good", "Needs Improvement"];

export const assessmentFields = [
  { key: "communicationSkills", label: "Communication Skills" },
  { key: "confidenceLevel", label: "Confidence Level" },
  { key: "overallStatus", label: "Overall Interview Status" },
] as const;

export type AssessmentKey = (typeof assessmentFields)[number]["key"];

export const DETAILED_FEEDBACK_MAX = 4000;

export interface MockInterviewRecord {
  _id?: string;
  interviewDate: string;
  forProject: string;
  interviewerName: string;
  candidateName: string;
  interviewStream: string;
  subStreams: string[];
  communicationSkills: string;
  confidenceLevel: string;
  overallStatus: string;
  detailedFeedback: string;
}

// Dates are stored as midnight UTC, so format them in UTC to avoid
// showing the previous day in time zones behind UTC.
export const formatInterviewDate = (value: string) =>
  new Date(value).toLocaleDateString(undefined, { timeZone: "UTC" });
