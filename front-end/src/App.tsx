import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Container,
  Typography,
  Box,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  Paper,
  TextField,
  MenuItem,
  IconButton,
  Tooltip,
  Grid,
  Divider,
  Avatar,
  Fade,
  Autocomplete,
} from "@mui/material";
import EditIcon from "@mui/icons-material/Edit";
import DeleteIcon from "@mui/icons-material/Delete";
import DashboardIcon from "@mui/icons-material/Dashboard";
import AddCircleIcon from "@mui/icons-material/AddCircle";
import SchoolIcon from "@mui/icons-material/School";
import AssessmentIcon from "@mui/icons-material/Assessment";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import HowToRegIcon from "@mui/icons-material/HowToReg";
import SummarizeIcon from "@mui/icons-material/Summarize";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import DownloadIcon from "@mui/icons-material/Download";
import LogoutIcon from "@mui/icons-material/Logout";
import RocketLaunchIcon from "@mui/icons-material/RocketLaunch";
import ChangeHistoryIcon from "@mui/icons-material/ChangeHistory";
import EmojiObjectsIcon from "@mui/icons-material/EmojiObjects";
import ManageAccountsIcon from "@mui/icons-material/ManageAccounts";
import { exportToExcel } from "./exportToExcel";
import Login, {
  TileKey,
  UserRole,
  displayNameFromLoginId,
  isUserRole,
  toTileAccess,
} from "./Login";
import ExecutiveDashboard from "./ExecutiveDashboard";
import CandidateAssessment, { Candidate } from "./CandidateAssessment";
import CandidateSummary from "./CandidateSummary";
import SelectedCandidates from "./SelectedCandidates";
import Prism from "./Prism";
import PrismSummary from "./PrismSummary";
import PrismDashboard from "./PrismDashboard";
import PrismPerformance from "./PrismPerformance";
import PrismGhilly from "./PrismGhilly";
import MockInterview from "./MockInterview";
import MockInterviewSummary from "./MockInterviewSummary";
import MockInterviewDashboard from "./MockInterviewDashboard";
import MockInterviewPerformance from "./MockInterviewPerformance";
import MockInterviewGhilly from "./MockInterviewGhilly";
import { MockInterviewRecord } from "./mockInterviewShared";
import RecordVoiceOverIcon from "@mui/icons-material/RecordVoiceOver";
import LeaderboardIcon from "@mui/icons-material/Leaderboard";
import CloudIcon from "@mui/icons-material/Cloud";
import UserAccess from "./UserAccess";
import LiveUsers from "./LiveUsers";
import PeopleAltIcon from "@mui/icons-material/PeopleAlt";
import {
  HEARTBEAT_INTERVAL_MS,
  authHeaders,
  clearSessionToken,
  endOwnSession,
  sendHeartbeat,
  setSessionEndedHandler,
  setSessionToken,
} from "./session";
import { PrismRecord } from "./prismShared";
import { useElementHeight } from "./useElementHeight";
import "./App.css";

export interface Training {
  _id?: string;
  empId: string;
  employeeName: string;
  course: string;
  startDate: string;
  endDate: string;
  status: string;
  trainerName: string;
  trainingType: string;
  percentCompleted?: number;
  projectName: string;
  createdAt?: string;
  updatedAt?: string;
}

// "Created on" falls back to the Mongo ObjectId timestamp for records saved
// before createdAt/updatedAt were tracked.
const trainingCreatedOn = (t: Training) =>
  t.createdAt ??
  (t._id && /^[0-9a-f]{24}$/i.test(t._id)
    ? new Date(parseInt(t._id.slice(0, 8), 16) * 1000).toISOString()
    : undefined);

const formatDateCell = (value?: string) =>
  value ? new Date(value).toLocaleDateString() : "-";

const statusOptions = ["Completed", "In Progress", "Not Started"];
const trainingTypeOptions = ["Udemy", "Coursera", "Classroom", "Virtual"];
const projectNameOptions = (
  process.env.REACT_APP_PROJECT_NAMES || "ABC,CDE,EFG,HIJ,KLM"
).split(",");
const ROWS_PER_PAGE = 10;
const COMPLETION_ROWS_PER_PAGE = 10;

function App() {
  const [userRole, setUserRole] = useState<UserRole | null>(() => {
    const stored = sessionStorage.getItem("userRole");
    return isUserRole(stored) ? stored : null;
  });
  // A session without a stored role (e.g. from before roles existed) must log in again.
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => sessionStorage.getItem("isAuthenticated") === "true" && userRole !== null
  );
  // "Admin" can open every page.
  // "Manager" can enter data in every form entry page and view (but not edit/delete)
  // the data on every other page except User Access.
  // "User" can only open the form entry pages (Add Training, Candidate Assessment,
  // PRISM Entry) of the tiles granted on the User Access page, plus the PRISM and
  // Agal Ghilly pages limited to the word cloud of their own feedback.
  const isAdmin = userRole === "Admin";
  const isManager = userRole === "Manager";
  const canViewSummaries = isAdmin || isManager;
  // Home-page tiles this user was granted on the User Access page (Admin has all).
  const [tileAccess, setTileAccess] = useState<TileKey[]>(() => {
    try {
      return toTileAccess(JSON.parse(sessionStorage.getItem("tileAccess") || "[]"));
    } catch {
      return [];
    }
  });
  // Name shown next to "Welcome" on the home page (derived from the login email ID).
  const [userName, setUserName] = useState(() => sessionStorage.getItem("userName") || "");
  // Admins open every tile; Managers and Users only the tiles checked on User Access.
  const canAccess = (tile: TileKey) => isAdmin || tileAccess.includes(tile);
  // Bumped to remount the Candidate Assessment form with a blank state.
  const [candidateFormKey, setCandidateFormKey] = useState(0);
  const [trainings, setTrainings] = useState<Training[]>([]);
  const [form, setForm] = useState<Training>({
    empId: "",
    employeeName: "",
    course: "",
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date().toISOString().slice(0, 10),
    status: "Not Started",
    trainerName: "",
    trainingType: "Udemy",
    percentCompleted: 0,
    projectName: projectNameOptions[0],
  });
  const [editId, setEditId] = useState<string | null>(null);
  const [section, setSection] = useState<"home" | "training" | "hiring" | "onboarding" | "prism" | "agal" | "userAccess">(
    "home"
  );
  const [showHome, setShowHome] = useState(true);
  const [showTable, setShowTable] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [showSummary, setShowSummary] = useState(false);
  const [showExecutive, setShowExecutive] = useState(false);
  const [showRecruitment, setShowRecruitment] = useState(false);
  const [showCandidateSummary, setShowCandidateSummary] = useState(false);
  const [showSelectedCandidates, setShowSelectedCandidates] = useState(false);
  const [showOnboarding, setShowOnboarding] = useState(false);
  // Agal tile: Mock Interview Feedback form and summary.
  const [showMockInterview, setShowMockInterview] = useState(false);
  const [showMockInterviewSummary, setShowMockInterviewSummary] = useState(false);
  const [showMockInterviewDashboard, setShowMockInterviewDashboard] = useState(false);
  const [showMockInterviewPerformance, setShowMockInterviewPerformance] = useState(false);
  const [showMockInterviewGhilly, setShowMockInterviewGhilly] = useState(false);
  // Mock interview record being edited in the form (null = creating a new entry).
  const [editingMockInterview, setEditingMockInterview] = useState<MockInterviewRecord | null>(null);
  const [showPrism, setShowPrism] = useState(false);
  const [showPrismSummary, setShowPrismSummary] = useState(false);
  const [showPrismDashboard, setShowPrismDashboard] = useState(false);
  const [showPrismPerformance, setShowPrismPerformance] = useState(false);
  const [showPrismGhilly, setShowPrismGhilly] = useState(false);
  const [showUserAccess, setShowUserAccess] = useState(false);
  const [showLiveUsers, setShowLiveUsers] = useState(false);
  // Message for the login screen, e.g. after an admin ended this session.
  const [loginMessage, setLoginMessage] = useState("");
  // PRISM record being edited in the PRISM form (null = creating a new entry).
  const [editingPrism, setEditingPrism] = useState<PrismRecord | null>(null);

  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [editingCandidate, setEditingCandidate] = useState<Candidate | null>(null);
  // The most recently Saved-but-not-yet-Submitted/Cancelled candidate.
  // Kept here (rather than inside CandidateAssessment) so it survives
  // navigating away from and back to the Candidate Assessment page.
  const [draftCandidate, setDraftCandidate] = useState<Candidate | null>(null);
  // True only while draftCandidate is a record that was freshly created
  // by Save this session and never Submitted (finalized) — never true for
  // a pre-existing candidate opened via "Edit". Used to decide whether the
  // record is safe to delete from the backend if the browser reloads.
  const [isEphemeralDraft, setIsEphemeralDraft] = useState(false);
  const draftCandidateRef = useRef<Candidate | null>(null);
  const isEphemeralDraftRef = useRef(false);
  useEffect(() => {
    draftCandidateRef.current = draftCandidate;
    isEphemeralDraftRef.current = isEphemeralDraft;
  }, [draftCandidate, isEphemeralDraft]);

  // If the browser is reloaded/closed while an unfinalized draft candidate
  // (created via Save, never Submitted) is in play, delete it from the
  // backend too instead of leaving an orphaned record behind.
  useEffect(() => {
    const handleBeforeUnload = () => {
      const draft = draftCandidateRef.current;
      if (draft?._id && isEphemeralDraftRef.current) {
        const url = `${process.env.REACT_APP_API_BASE_URL}/api/candidates/${draft._id}`;
        fetch(url, { method: "DELETE", keepalive: true, headers: authHeaders() }).catch(() => {});
      }
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, []);

  const [trainingLabelRowRef, trainingLabelRowHeight] =
    useElementHeight<HTMLTableRowElement>();

  // Full candidate records are for Admins and Managers with the Hiring tile. The
  // Add Training form only needs employee IDs and names for its EMP ID lookup.
  const canViewCandidates = isAuthenticated && canViewSummaries && canAccess("hiring");
  const canLookUpEmployees = isAuthenticated && canAccess("training");
  const fetchCandidates = useCallback(async () => {
    if (!canViewCandidates && !canLookUpEmployees) {
      setCandidates([]);
      return;
    }
    const path = canViewCandidates ? "/api/candidates" : "/api/candidates/employees";
    const res = await axios.get(`${process.env.REACT_APP_API_BASE_URL}${path}`);
    setCandidates(res.data);
  }, [canViewCandidates, canLookUpEmployees]);

  // Runs again after login and logout, so nothing stays loaded for the next user.
  useEffect(() => {
    fetchCandidates();
  }, [fetchCandidates]);

  const handleCandidateSaved = (candidate: Candidate, isNewRecord: boolean) => {
    setDraftCandidate(candidate);
    if (isNewRecord) {
      setIsEphemeralDraft(true);
    }
  };

  const handleCandidateEdit = (candidate: Candidate) => {
    setEditingCandidate(candidate);
    setDraftCandidate(candidate);
    setIsEphemeralDraft(false);
    setSection("hiring");
    setShowRecruitment(true);
    setShowCandidateSummary(false);
    setShowSelectedCandidates(false);
    setShowExecutive(false);
    setShowSummary(false);
    setShowTable(false);
    setShowForm(false);
  };

  const handleCandidateDelete = async (id: string) => {
    await axios.delete(`${process.env.REACT_APP_API_BASE_URL}/api/candidates/${id}`);
    fetchCandidates();
  };

  const handleCandidateDone = () => {
    fetchCandidates();
    setEditingCandidate(null);
    setDraftCandidate(null);
    setIsEphemeralDraft(false);
    setSection("hiring");
    if (!canViewSummaries) {
      // Users can't open Candidate Summary: start a fresh assessment instead.
      setCandidateFormKey((k) => k + 1);
      setShowRecruitment(true);
      return;
    }
    setShowCandidateSummary(true);
    setShowSelectedCandidates(false);
    setShowRecruitment(false);
    setShowExecutive(false);
    setShowSummary(false);
    setShowTable(false);
    setShowForm(false);
  };

  const [filters, setFilters] = useState({
    empId: "",
    employeeName: "",
    course: "",
    trainerName: "",
    trainingType: "",
    startDate: "",
    endDate: "",
    status: "",
    percentCompleted: "",
    projectName: "",
    createdOn: "",
    updatedOn: "",
  });

  const canViewTrainings = isAuthenticated && canViewSummaries && canAccess("training");
  const fetchTrainings = useCallback(async () => {
    if (!canViewTrainings) {
      setTrainings([]);
      return;
    }
    const res = await axios.get(`${process.env.REACT_APP_API_BASE_URL}/api/trainings`);
    setTrainings(res.data);
  }, [canViewTrainings]);

  useEffect(() => {
    fetchTrainings();
  }, [fetchTrainings]);

  const handleOpen = (training?: Training) => {
    fetchCandidates();
    if (training) {
      setForm({
        ...training,
        startDate: training.startDate.slice(0, 10),
        endDate: training.endDate.slice(0, 10),
      });
      setEditId(training._id!);
    } else {
      setForm({
        empId: "",
        employeeName: "",
        course: "",
        startDate: new Date().toISOString().slice(0, 10),
        endDate: new Date().toISOString().slice(0, 10),
        status: "Not Started",
        trainerName: "",
        trainingType: "Udemy",
        percentCompleted: 0,
        projectName: projectNameOptions[0],
      });
      setEditId(null);
    }
    setShowForm(true);
    setShowTable(false);
  };

  const handleClose = () => {
    if (!canViewSummaries) {
      // Users can't open Training Summary: reset to a blank Add Training form.
      handleOpen();
      return;
    }
    setShowForm(false);
    setShowTable(true);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setForm({
      ...form,
      [name]: name === "projectName" ? value.trim() : value,
    });
  };

  // EMP IDs are looked up from the recruitment records (assigned when a
  // candidate is selected in both L1 and L2).
  const empIdOptions = useMemo(
    () => candidates.filter((c) => !!c.empId),
    [candidates]
  );

  const handleSubmit = async () => {
    if (!form.trainerName.trim()) {
      alert("Trainer Name is required.");
      return;
    }
    if (editId) {
      await axios.put(`${process.env.REACT_APP_API_BASE_URL}/api/trainings/${editId}`, form);
    } else {
      await axios.post(`${process.env.REACT_APP_API_BASE_URL}/api/trainings`, form);
    }
    fetchTrainings();
    handleClose();
  };

  const handleDelete = async (id: string) => {
    await axios.delete(`${process.env.REACT_APP_API_BASE_URL}/api/trainings/${id}`);
    fetchTrainings();
  };

  const filteredTrainings = trainings.filter((t) => {
    return (
      (!filters.empId ||
        t.empId.toLowerCase().includes(filters.empId.toLowerCase())) &&
      (!filters.employeeName ||
        t.employeeName
          .toLowerCase()
          .includes(filters.employeeName.toLowerCase())) &&
      (!filters.course ||
        t.course.toLowerCase().includes(filters.course.toLowerCase())) &&
      (!filters.trainerName ||
        t.trainerName
          .toLowerCase()
          .includes(filters.trainerName.toLowerCase())) &&
      (!filters.trainingType || t.trainingType === filters.trainingType) &&
      (!filters.startDate || t.startDate.slice(0, 10) === filters.startDate) &&
      (!filters.endDate || t.endDate.slice(0, 10) === filters.endDate) &&
      (!filters.status || t.status === filters.status) &&
      (!filters.percentCompleted ||
        String(t.percentCompleted ?? "").includes(filters.percentCompleted)) &&
      (!filters.projectName || t.projectName === filters.projectName) &&
      (!filters.createdOn ||
        (trainingCreatedOn(t) ?? "").slice(0, 10) === filters.createdOn) &&
      (!filters.updatedOn ||
        (t.updatedAt ?? "").slice(0, 10) === filters.updatedOn)
    );
  });

  const [trainingsPage, setTrainingsPage] = useState(0);

  useEffect(() => {
    setTrainingsPage(0);
  }, [filters, trainings]);

  const paginatedTrainings = useMemo(
    () =>
      filteredTrainings.slice(
        trainingsPage * ROWS_PER_PAGE,
        trainingsPage * ROWS_PER_PAGE + ROWS_PER_PAGE
      ),
    [filteredTrainings, trainingsPage]
  );

  // Summary: Project Name + Course -> count of employees who completed it
  const completionSummary = useMemo(() => {
    const map = new Map<
      string,
      { projectName: string; course: string; completedCount: number }
    >();
    trainings.forEach((t) => {
      if (t.status === "Completed") {
        const key = `${t.projectName}|||${t.course}`;
        const existing = map.get(key);
        if (existing) {
          existing.completedCount += 1;
        } else {
          map.set(key, {
            projectName: t.projectName,
            course: t.course,
            completedCount: 1,
          });
        }
      }
    });
    return Array.from(map.values()).sort(
      (a, b) =>
        a.projectName.localeCompare(b.projectName) ||
        a.course.localeCompare(b.course)
    );
  }, [trainings]);

  const [completionPage, setCompletionPage] = useState(0);

  useEffect(() => {
    setCompletionPage(0);
  }, [completionSummary]);

  const paginatedCompletionSummary = useMemo(
    () =>
      completionSummary.slice(
        completionPage * COMPLETION_ROWS_PER_PAGE,
        completionPage * COMPLETION_ROWS_PER_PAGE + COMPLETION_ROWS_PER_PAGE
      ),
    [completionSummary, completionPage]
  );

  const resetViews = () => {
    setShowHome(false);
    setShowForm(false);
    setShowTable(false);
    setShowSummary(false);
    setShowExecutive(false);
    setShowRecruitment(false);
    setShowCandidateSummary(false);
    setShowSelectedCandidates(false);
    setShowOnboarding(false);
    setShowMockInterview(false);
    setShowMockInterviewSummary(false);
    setShowMockInterviewDashboard(false);
    setShowMockInterviewPerformance(false);
    setShowMockInterviewGhilly(false);
    setShowPrism(false);
    setShowPrismSummary(false);
    setShowPrismDashboard(false);
    setShowPrismPerformance(false);
    setShowPrismGhilly(false);
    setShowUserAccess(false);
    setShowLiveUsers(false);
  };

  const handleGoHome = () => {
    resetViews();
    setSection("home");
    setShowHome(true);
  };

  // Clears the local login state. Pass a message when the server already ended
  // the session (it is then shown on the login screen); otherwise the session is
  // ended on the server too.
  const handleLogout = (endedMessage?: unknown) => {
    const message = typeof endedMessage === "string" ? endedMessage : "";
    if (!message) endOwnSession();
    clearSessionToken();
    setLoginMessage(message);
    sessionStorage.removeItem("isAuthenticated");
    sessionStorage.removeItem("userRole");
    sessionStorage.removeItem("tileAccess");
    sessionStorage.removeItem("userName");
    setUserName("");
    setUserRole(null);
    setTileAccess([]);
    setIsAuthenticated(false);
  };

  // While logged in, check in with the server now, every 30 seconds and whenever
  // the tab regains focus. If the session no longer exists (ended from Live
  // Users, or expired), log out.
  const handleLogoutRef = useRef(handleLogout);
  handleLogoutRef.current = handleLogout;
  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    const endSession = () => {
      if (!cancelled) handleLogoutRef.current("Your session has ended. Please log in again.");
    };
    // Any API call answered with 401 also logs out immediately.
    setSessionEndedHandler(endSession);
    const check = async () => {
      if (!(await sendHeartbeat())) endSession();
    };
    check();
    const id = window.setInterval(check, HEARTBEAT_INTERVAL_MS);
    window.addEventListener("focus", check);
    return () => {
      cancelled = true;
      setSessionEndedHandler(null);
      window.clearInterval(id);
      window.removeEventListener("focus", check);
    };
  }, [isAuthenticated]);

  const navItems = [
    {
      key: "form",
      label: "Add Training",
      icon: <AddCircleIcon />,
      active: showForm,
      section: "training" as const,
      onClick: () => {
        resetViews();
        setSection("training");
        setShowForm(true);
        handleOpen();
      },
    },
    {
      key: "table",
      adminOnly: true,
      label: "Training Summary",
      icon: <DashboardIcon />,
      active: showTable,
      section: "training" as const,
      onClick: () => {
        resetViews();
        setSection("training");
        setShowTable(true);
      },
    },
    {
      key: "summary",
      adminOnly: true,
      label: "Completion Summary",
      icon: <AssessmentIcon />,
      active: showSummary,
      section: "training" as const,
      onClick: () => {
        resetViews();
        setSection("training");
        setShowSummary(true);
      },
    },
    {
      key: "executive",
      adminOnly: true,
      label: "Executive Dashboard",
      icon: <TrendingUpIcon />,
      active: showExecutive,
      section: "training" as const,
      onClick: () => {
        resetViews();
        setSection("training");
        setShowExecutive(true);
      },
    },
    {
      key: "recruitment",
      label: "Candidate Assessment",
      icon: <HowToRegIcon />,
      active: showRecruitment,
      section: "hiring" as const,
      onClick: () => {
        setEditingCandidate(draftCandidate);
        resetViews();
        setSection("hiring");
        setShowRecruitment(true);
      },
    },
    {
      key: "candidateSummary",
      adminOnly: true,
      label: "Candidate Summary",
      icon: <SummarizeIcon />,
      active: showCandidateSummary,
      section: "hiring" as const,
      onClick: () => {
        resetViews();
        setSection("hiring");
        setShowCandidateSummary(true);
      },
    },
    {
      key: "selectedCandidates",
      adminOnly: true,
      label: "Selected Candidates",
      icon: <CheckCircleIcon />,
      active: showSelectedCandidates,
      section: "hiring" as const,
      onClick: () => {
        resetViews();
        setSection("hiring");
        setShowSelectedCandidates(true);
      },
    },
    {
      key: "prismEntry",
      label: "PRISM Entry",
      icon: <AddCircleIcon />,
      active: showPrism,
      section: "prism" as const,
      onClick: () => {
        resetViews();
        setEditingPrism(null);
        setSection("prism");
        setShowPrism(true);
      },
    },
    {
      key: "prismSummary",
      adminOnly: true,
      label: "PRISM Summary",
      icon: <SummarizeIcon />,
      active: showPrismSummary,
      section: "prism" as const,
      onClick: () => {
        resetViews();
        setSection("prism");
        setShowPrismSummary(true);
      },
    },
    {
      key: "prismDashboard",
      adminOnly: true,
      label: "Executive Dashboard",
      icon: <TrendingUpIcon />,
      active: showPrismDashboard,
      section: "prism" as const,
      onClick: () => {
        resetViews();
        setSection("prism");
        setShowPrismDashboard(true);
      },
    },
    {
      key: "prismPerformance",
      adminOnly: true,
      label: "PRISM Performance",
      icon: <LeaderboardIcon />,
      active: showPrismPerformance,
      section: "prism" as const,
      onClick: () => {
        resetViews();
        setSection("prism");
        setShowPrismPerformance(true);
      },
    },
    {
      // Open to every role: a "User" sees only their own word cloud there.
      key: "prismGhilly",
      label: "Ghilly",
      icon: <CloudIcon />,
      active: showPrismGhilly,
      section: "prism" as const,
      onClick: () => {
        resetViews();
        setSection("prism");
        setShowPrismGhilly(true);
      },
    },
    {
      key: "mockInterview",
      label: "Mock Interview Feedback",
      icon: <RecordVoiceOverIcon />,
      active: showMockInterview,
      section: "agal" as const,
      onClick: () => {
        resetViews();
        setEditingMockInterview(null);
        setSection("agal");
        setShowMockInterview(true);
      },
    },
    {
      key: "mockInterviewSummary",
      adminOnly: true,
      label: "Mock Interview Summary",
      icon: <SummarizeIcon />,
      active: showMockInterviewSummary,
      section: "agal" as const,
      onClick: () => {
        resetViews();
        setSection("agal");
        setShowMockInterviewSummary(true);
      },
    },
    {
      key: "mockInterviewDashboard",
      adminOnly: true,
      label: "Executive Dashboard",
      icon: <TrendingUpIcon />,
      active: showMockInterviewDashboard,
      section: "agal" as const,
      onClick: () => {
        resetViews();
        setSection("agal");
        setShowMockInterviewDashboard(true);
      },
    },
    {
      key: "mockInterviewPerformance",
      adminOnly: true,
      label: "AGAL Performance",
      icon: <LeaderboardIcon />,
      active: showMockInterviewPerformance,
      section: "agal" as const,
      onClick: () => {
        resetViews();
        setSection("agal");
        setShowMockInterviewPerformance(true);
      },
    },
    {
      // Open to every role: a "User" sees only their own word cloud there.
      key: "mockInterviewGhilly",
      label: "Ghilly",
      icon: <CloudIcon />,
      active: showMockInterviewGhilly,
      section: "agal" as const,
      onClick: () => {
        resetViews();
        setSection("agal");
        setShowMockInterviewGhilly(true);
      },
    },
    {
      key: "userAccess",
      adminOnly: true,
      label: "User Access",
      icon: <ManageAccountsIcon />,
      active: showUserAccess,
      section: "userAccess" as const,
      onClick: () => {
        resetViews();
        setSection("userAccess");
        setShowUserAccess(true);
      },
    },
    {
      key: "liveUsers",
      adminOnly: true,
      label: "Live Users",
      icon: <PeopleAltIcon />,
      active: showLiveUsers,
      section: "userAccess" as const,
      onClick: () => {
        resetViews();
        setSection("userAccess");
        setShowLiveUsers(true);
      },
    },
  ];

  const visibleNavItems = navItems.filter((item) => {
    if (item.section !== section) return false;
    if (isAdmin) return true;
    // The User Access tile (User Access, Live Users) is for Admins only.
    if (item.section === "userAccess") return false;
    if (isManager) return canAccess(item.section as TileKey);
    return !item.adminOnly && canAccess(item.section as TileKey);
  });

  if (!isAuthenticated) {
    return (
      <Login
        initialMessage={loginMessage}
        onLogin={(role, tiles, loginId, sessionToken) => {
          setSessionToken(sessionToken);
          setLoginMessage("");
          const name = displayNameFromLoginId(loginId);
          sessionStorage.setItem("userName", name);
          setUserName(name);
          sessionStorage.setItem("isAuthenticated", "true");
          sessionStorage.setItem("userRole", role);
          sessionStorage.setItem("tileAccess", JSON.stringify(tiles));
          setUserRole(role);
          setTileAccess(tiles);
          setIsAuthenticated(true);
          handleGoHome();
        }}
      />
    );
  }

  return (
    <Fade in timeout={400}>
    <div className="app-flex-root">
      <aside className="side-menu">
        <Tooltip title="Home" placement="right" enterDelay={300}>
          <Box
            component="button"
            type="button"
            aria-label="Home"
            onClick={handleGoHome}
            className="sidebar-brand"
            sx={{
              border: "none",
              background: "transparent",
              cursor: "pointer",
              font: "inherit",
              p: 0,
            }}
          >
            <Avatar className="sidebar-brand-avatar">
              <WorkspacePremiumIcon sx={{ fontSize: 20 }} />
            </Avatar>
          </Box>
        </Tooltip>

        <nav className="sidebar-nav">
          {visibleNavItems.map((item) => (
            <Tooltip key={item.key} title={item.label} placement="right" enterDelay={300}>
              <Box
                component="button"
                type="button"
                aria-label={item.label}
                onClick={item.onClick}
                className={`nav-item${item.active ? " nav-item-active" : ""}`}
              >
                <span className="nav-icon">{item.icon}</span>
              </Box>
            </Tooltip>
          ))}
        </nav>

        <Tooltip title="Logout" placement="right" enterDelay={300}>
          <Box
            component="button"
            type="button"
            aria-label="Logout"
            onClick={handleLogout}
            className="nav-item sidebar-logout"
          >
            <span className="nav-icon">
              <LogoutIcon />
            </span>
          </Box>
        </Tooltip>
      </aside>

      <main className="main-content-flex">
        <Container
          maxWidth={false} // VERY IMPORTANT
          disableGutters
          sx={{
            width: "100%",
            px: "8px", // 2px gap between left and right
          }}
        >
          {showHome && (
            <Box
              sx={{
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                minHeight: "calc(100vh - 80px)",
                width: "100%",
                px: 2,
              }}
            >
              <Box sx={{ width: "100%", maxWidth: 1100 }}>
                <Typography
                  variant="h5"
                  sx={{ color: "#6846C6", fontWeight: 700, mb: 0.5 }}
                >
                  {userName ? `Welcome, ${userName}` : "Welcome"}
                </Typography>
                <Typography variant="body2" sx={{ color: "#6B7280", mb: 2.5 }}>
                  Choose APP to explore
                </Typography>
                <Box
                  sx={{
                    display: "grid",
                    // Three tiles per row on desktop so every tile fits on
                    // screen at 100% zoom; drops to fewer columns when narrow.
                    gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                    gap: "24px",
                  }}
                >
                  {canAccess("hiring") && (
                  <Box
                    onClick={() => {
                      setEditingCandidate(draftCandidate);
                      resetViews();
                      setSection("hiring");
                      setShowRecruitment(true);
                    }}
                    sx={{
                      cursor: "pointer",
                      background: "#ffffff",
                      borderRadius: 4,
                      border: "1px solid #E7E3F1",
                      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
                      p: 3.5,
                      textAlign: "center",
                      animation: "zoomInCard 1s ease-out backwards",
                      transition:
                        "transform 0.15s ease, box-shadow 0.15s ease",
                      "&:hover": {
                        transform: "translateY(-4px) scale(1.05)",
                        boxShadow: "0 8px 28px rgba(104, 70, 198, 0.18)",
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: "#F0EBFB",
                        color: "#6846C6",
                        width: 64,
                        height: 64,
                        mx: "auto",
                        mb: 2,
                      }}
                    >
                      <HowToRegIcon sx={{ fontSize: 31 }} />
                    </Avatar>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 700,
                        color: "#1B1339",
                        fontSize: "1.5rem",
                      }}
                    >
                      Hiring
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: "#6B7280", mt: 0.5, fontSize: "1.05rem" }}
                    >
                      Assess and manage candidates
                    </Typography>
                  </Box>
                  )}
                  {canAccess("training") && (
                  <Box
                    onClick={() => {
                      resetViews();
                      setSection("training");
                      setShowForm(true);
                      handleOpen();
                    }}
                    sx={{
                      cursor: "pointer",
                      background: "#ffffff",
                      borderRadius: 4,
                      border: "1px solid #E7E3F1",
                      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
                      p: 3.5,
                      textAlign: "center",
                      animation:
                        "zoomInCard 1s ease-out 0.15s backwards",
                      transition:
                        "transform 0.15s ease, box-shadow 0.15s ease",
                      "&:hover": {
                        transform: "translateY(-4px) scale(1.05)",
                        boxShadow: "0 8px 28px rgba(104, 70, 198, 0.18)",
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: "#F0EBFB",
                        color: "#6846C6",
                        width: 64,
                        height: 64,
                        mx: "auto",
                        mb: 2,
                      }}
                    >
                      <SchoolIcon sx={{ fontSize: 31 }} />
                    </Avatar>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 700,
                        color: "#1B1339",
                        fontSize: "1.5rem",
                      }}
                    >
                      Training
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: "#6B7280", mt: 0.5, fontSize: "1.05rem" }}
                    >
                      Add and track employee training
                    </Typography>
                  </Box>
                  )}
                  {canAccess("onboarding") && (
                  <Box
                    onClick={() => {
                      resetViews();
                      setSection("onboarding");
                      setShowOnboarding(true);
                    }}
                    sx={{
                      cursor: "pointer",
                      background: "#ffffff",
                      borderRadius: 4,
                      border: "1px solid #E7E3F1",
                      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
                      p: 3.5,
                      textAlign: "center",
                      animation:
                        "zoomInCard 1s ease-out 0.3s backwards",
                      transition:
                        "transform 0.15s ease, box-shadow 0.15s ease",
                      "&:hover": {
                        transform: "translateY(-4px) scale(1.05)",
                        boxShadow: "0 8px 28px rgba(104, 70, 198, 0.18)",
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: "#F0EBFB",
                        color: "#6846C6",
                        width: 64,
                        height: 64,
                        mx: "auto",
                        mb: 2,
                      }}
                    >
                      <RocketLaunchIcon sx={{ fontSize: 31 }} />
                    </Avatar>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 700,
                        color: "#1B1339",
                        fontSize: "1.5rem",
                      }}
                    >
                      ROOTS
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: "#6B7280", mt: 0.5, fontSize: "1.05rem" }}
                    >
                      Onboard people to a project
                    </Typography>
                  </Box>
                  )}
                  {canAccess("prism") && (
                  <Box
                    onClick={() => {
                      resetViews();
                      setEditingPrism(null);
                      setSection("prism");
                      setShowPrism(true);
                    }}
                    sx={{
                      cursor: "pointer",
                      background: "#ffffff",
                      borderRadius: 4,
                      border: "1px solid #E7E3F1",
                      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
                      p: 3.5,
                      textAlign: "center",
                      animation:
                        "zoomInCard 1s ease-out 0.45s backwards",
                      transition:
                        "transform 0.15s ease, box-shadow 0.15s ease",
                      "&:hover": {
                        transform: "translateY(-4px) scale(1.05)",
                        boxShadow: "0 8px 28px rgba(104, 70, 198, 0.18)",
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: "#F0EBFB",
                        color: "#6846C6",
                        width: 64,
                        height: 64,
                        mx: "auto",
                        mb: 2,
                      }}
                    >
                      <ChangeHistoryIcon sx={{ fontSize: 31 }} />
                    </Avatar>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 700,
                        color: "#1B1339",
                        fontSize: "1.5rem",
                      }}
                    >
                      PRISM
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: "#6B7280", mt: 0.5, fontSize: "1.05rem" }}
                    >
                      Capture Presentation Feedback
                    </Typography>
                  </Box>
                  )}
                  {canAccess("agal") && (
                  <Box
                    onClick={() => {
                      resetViews();
                      setSection("agal");
                      setEditingMockInterview(null);
                      setShowMockInterview(true);
                    }}
                    sx={{
                      cursor: "pointer",
                      background: "#ffffff",
                      borderRadius: 4,
                      border: "1px solid #E7E3F1",
                      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
                      p: 3.5,
                      textAlign: "center",
                      animation:
                        "zoomInCard 1s ease-out 0.6s backwards",
                      transition:
                        "transform 0.15s ease, box-shadow 0.15s ease",
                      "&:hover": {
                        transform: "translateY(-4px) scale(1.05)",
                        boxShadow: "0 8px 28px rgba(104, 70, 198, 0.18)",
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: "#F0EBFB",
                        color: "#6846C6",
                        width: 64,
                        height: 64,
                        mx: "auto",
                        mb: 2,
                      }}
                    >
                      <EmojiObjectsIcon sx={{ fontSize: 31 }} />
                    </Avatar>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 700,
                        color: "#1B1339",
                        fontSize: "1.5rem",
                      }}
                    >
                      Agal
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: "#6B7280", mt: 0.5, fontSize: "1.05rem" }}
                    >
                      Record MockInterview Feedback
                    </Typography>
                  </Box>
                  )}
                  {isAdmin && (
                  <Box
                    onClick={() => {
                      resetViews();
                      setSection("userAccess");
                      setShowUserAccess(true);
                    }}
                    sx={{
                      cursor: "pointer",
                      background: "#ffffff",
                      borderRadius: 4,
                      border: "1px solid #E7E3F1",
                      boxShadow: "0 4px 24px rgba(0, 106, 113, 0.08)",
                      p: 3.5,
                      textAlign: "center",
                      animation:
                        "zoomInCard 1s ease-out 0.75s backwards",
                      transition:
                        "transform 0.15s ease, box-shadow 0.15s ease",
                      "&:hover": {
                        transform: "translateY(-4px) scale(1.05)",
                        boxShadow: "0 8px 28px rgba(104, 70, 198, 0.18)",
                      },
                    }}
                  >
                    <Avatar
                      sx={{
                        bgcolor: "#F0EBFB",
                        color: "#6846C6",
                        width: 64,
                        height: 64,
                        mx: "auto",
                        mb: 2,
                      }}
                    >
                      <ManageAccountsIcon sx={{ fontSize: 31 }} />
                    </Avatar>
                    <Typography
                      variant="h6"
                      sx={{
                        fontWeight: 700,
                        color: "#1B1339",
                        fontSize: "1.5rem",
                      }}
                    >
                      User Access
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: "#6B7280", mt: 0.5, fontSize: "1.05rem" }}
                    >
                      View registered users and roles
                    </Typography>
                  </Box>
                  )}
                </Box>
              </Box>
            </Box>
          )}
          {canAccess("prism") && showPrism && (
            <Prism
              editingRecord={editingPrism}
              onEditDone={() => {
                setEditingPrism(null);
                resetViews();
                setShowPrismSummary(true);
              }}
            />
          )}
          {canViewSummaries && canAccess("prism") && showPrismSummary && (
            <PrismSummary
              readOnly={isManager}
              onEdit={(record) => {
                setEditingPrism(record);
                resetViews();
                setShowPrism(true);
              }}
            />
          )}
          {canViewSummaries && canAccess("prism") && showPrismDashboard && <PrismDashboard />}
          {canViewSummaries && canAccess("prism") && showPrismPerformance && <PrismPerformance />}
          {canAccess("prism") && showPrismGhilly && <PrismGhilly ownOnly={!canViewSummaries} />}
          {isAdmin && showUserAccess && <UserAccess />}
          {isAdmin && showLiveUsers && <LiveUsers />}
          {canAccess("onboarding") && showOnboarding && (
            <Typography
              variant="h6"
              sx={{ color: "#6846C6", fontWeight: 700, mt: 2 }}
            >
              ROOTS
            </Typography>
          )}
          {canAccess("agal") && showMockInterview && (
            <MockInterview
              editingRecord={editingMockInterview}
              onEditDone={() => {
                setEditingMockInterview(null);
                resetViews();
                setShowMockInterviewSummary(true);
              }}
            />
          )}
          {canViewSummaries && canAccess("agal") && showMockInterviewSummary && (
            <MockInterviewSummary
              readOnly={isManager}
              onEdit={(record) => {
                setEditingMockInterview(record);
                resetViews();
                setShowMockInterview(true);
              }}
            />
          )}
          {canViewSummaries && canAccess("agal") && showMockInterviewDashboard && (
            <MockInterviewDashboard />
          )}
          {canViewSummaries && canAccess("agal") && showMockInterviewPerformance && (
            <MockInterviewPerformance />
          )}
          {canAccess("agal") && showMockInterviewGhilly && (
            <MockInterviewGhilly ownOnly={!canViewSummaries} />
          )}
          {canViewSummaries && canAccess("training") && showTable && (
            <>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  mt: 2,
                  mb: 2,
                  gap: 2,
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ color: "#6846C6", fontWeight: 700 }}
                >
                  Training Summary
                </Typography>
                <Button
                  variant="contained"
                  disableElevation
                  startIcon={<DownloadIcon />}
                  onClick={() => exportToExcel(trainings)}
                  sx={{
                    marginRight: "4px",
                    backgroundColor: "#F0EBFB",
                    color: "#4E2FA8",
                    "&:hover": { backgroundColor: "#E3D7F8" },
                  }}
                >
                  Export to Excel
                </Button>
              </Box>

              <TableContainer
                component={Paper}
                sx={{
                  maxHeight: 760, // fits 15 rows without an inner scrollbar
                  overflowY: "auto",
                  scrollbarWidth: "thin",
                }}
              >
                <Table stickyHeader>
                  <TableHead>
                    <TableRow
                      ref={trainingLabelRowRef}
                      sx={{
                        "& .MuiTableCell-root": {
                          position: "sticky",
                          top: 0,
                          zIndex: 3,
                        },
                      }}
                    >
                      <TableCell
                        sx={{
                          width: "12.52%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Project Name
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "10%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        EMP ID
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "18.97%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Employee Name
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "18.97%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Course
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "18.97%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Trainer Name
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "18.97%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Training Type
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "12.52%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Start Date
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "12.52%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        End Date
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "10%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Status
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "10%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        % Completed
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "12.52%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Created on
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "12.52%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Updated on
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "5.46%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Actions
                      </TableCell>
                    </TableRow>
                    <TableRow
                      sx={{
                        "& .MuiInputBase-root": {
                          height: 32, // reduce overall height
                          fontSize: "12px", // reduce text size
                        },
                        "& .MuiSelect-select": {
                          padding: "6px 8px", // reduce inner padding
                        },
                        "& .MuiTableCell-root": {
                          position: "sticky",
                          top: trainingLabelRowHeight,
                          zIndex: 2,
                        },
                      }}
                    >
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          select
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.projectName}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              projectName: e.target.value,
                            }))
                          }
                          fullWidth
                          SelectProps={{
                            // display placeholder on the select field
                            displayEmpty: true, // IMPORTANT
                            renderValue: (selected: any) => {
                              if (selected === "") {
                                return (
                                  <MenuItem
                                    sx={{
                                      color: "#999",
                                      fontSize: "12px",
                                      fontStyle: "italic",
                                    }}
                                  >
                                    Filter
                                  </MenuItem>
                                );
                              }
                              return selected;
                            },
                          }}
                        >
                          <MenuItem value="">All</MenuItem>
                          {projectNameOptions.map((option) => (
                            <MenuItem key={option} value={option}>
                              {option}
                            </MenuItem>
                          ))}
                        </TextField>
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.empId}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              empId: e.target.value,
                            }))
                          }
                          fullWidth
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.employeeName}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              employeeName: e.target.value,
                            }))
                          }
                          fullWidth
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.course}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              course: e.target.value,
                            }))
                          }
                          fullWidth
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.trainerName}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              trainerName: e.target.value,
                            }))
                          }
                          fullWidth
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          select
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.trainingType}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              trainingType: e.target.value,
                            }))
                          }
                          fullWidth
                          SelectProps={{
                            displayEmpty: true, // IMPORTANT
                            renderValue: (selected: any) => {
                              if (selected === "") {
                                return (
                                  <MenuItem
                                    sx={{
                                      color: "#999",
                                      fontSize: "12px",
                                      fontStyle: "italic",
                                    }}
                                  >
                                    Filter
                                  </MenuItem>
                                );
                              }
                              return selected;
                            },
                          }}
                        >
                          <MenuItem value="">All</MenuItem>
                          {trainingTypeOptions.map((option) => (
                            <MenuItem key={option} value={option}>
                              {option}
                            </MenuItem>
                          ))}
                        </TextField>
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          type="date"
                          variant="outlined"
                          value={filters.startDate}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              startDate: e.target.value,
                            }))
                          }
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          type="date"
                          variant="outlined"
                          value={filters.endDate}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              endDate: e.target.value,
                            }))
                          }
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          select
                          variant="outlined"
                          value={filters.status}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              status: e.target.value,
                            }))
                          }
                          fullWidth
                          SelectProps={{
                            displayEmpty: true, // IMPORTANT
                            renderValue: (selected: any) => {
                              if (selected === "") {
                                return (
                                  <MenuItem
                                    sx={{
                                      color: "#999",
                                      fontSize: "12px",
                                      fontStyle: "italic",
                                    }}
                                  >
                                    Filter
                                  </MenuItem>
                                );
                              }
                              return selected;
                            },
                          }}
                        >
                          <MenuItem value="">All</MenuItem>
                          {statusOptions.map((option) => (
                            <MenuItem key={option} value={option}>
                              {option}
                            </MenuItem>
                          ))}
                        </TextField>
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          variant="outlined"
                          placeholder="Filter"
                          value={filters.percentCompleted}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              percentCompleted: e.target.value,
                            }))
                          }
                          fullWidth
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          type="date"
                          variant="outlined"
                          value={filters.createdOn}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              createdOn: e.target.value,
                            }))
                          }
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }}>
                        <TextField
                          size="small"
                          type="date"
                          variant="outlined"
                          value={filters.updatedOn}
                          onChange={(e) =>
                            setFilters((f) => ({
                              ...f,
                              updatedOn: e.target.value,
                            }))
                          }
                          fullWidth
                          InputLabelProps={{ shrink: true }}
                        />
                      </TableCell>
                      <TableCell sx={{ backgroundColor: "#FBFAFE" }} />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {paginatedTrainings.map((t) => (
                      <TableRow
                        key={t._id}
                        sx={{
                          height: 44,
                          "&:not(:last-child)": {
                            borderBottom: "1px solid #EFEBF7",
                          },
                          "& > *": { paddingTop: 0, paddingBottom: 0 },
                          backgroundColor: "#FBFAFE",
                        }}
                      >
                        <TableCell sx={{ width: "12.52%", padding: "0 8px" }}>
                          {t.projectName}
                        </TableCell>
                        <TableCell sx={{ width: "10%", padding: "0 8px" }}>
                          {t.empId}
                        </TableCell>
                        <TableCell sx={{ width: "18.97%", padding: "0 8px" }}>
                          {t.employeeName}
                        </TableCell>
                        <TableCell sx={{ width: "18.97%", padding: "0 8px" }}>
                          {t.course}
                        </TableCell>
                        <TableCell sx={{ width: "18.97%", padding: "0 8px" }}>
                          {t.trainerName}
                        </TableCell>
                        <TableCell sx={{ width: "18.97%", padding: "0 8px" }}>
                          {t.trainingType}
                        </TableCell>
                        <TableCell sx={{ width: "12.52%", padding: "0 8px" }}>
                          {new Date(t.startDate).toLocaleDateString()}
                        </TableCell>
                        <TableCell sx={{ width: "12.52%", padding: "0 8px" }}>
                          {new Date(t.endDate).toLocaleDateString()}
                        </TableCell>
                        <TableCell
                          sx={{
                            width: "10%",
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            padding: "0 8px",
                          }}
                        >
                          {t.status}
                        </TableCell>
                        <TableCell sx={{ width: "10%", padding: "0 8px" }}>
                          {typeof t.percentCompleted === "number"
                            ? `${t.percentCompleted}%`
                            : ""}
                        </TableCell>
                        <TableCell sx={{ width: "12.52%", padding: "0 8px" }}>
                          {formatDateCell(trainingCreatedOn(t))}
                        </TableCell>
                        <TableCell sx={{ width: "12.52%", padding: "0 8px" }}>
                          {formatDateCell(t.updatedAt)}
                        </TableCell>
                        <TableCell
                          align="right"
                          sx={{ width: "5.46%", padding: "0 8px" }}
                        >
                          <Box
                            sx={{
                              display: "flex",
                              flexDirection: "row",
                              justifyContent: "flex-end",
                              alignItems: "center",
                            }}
                          >
                            {!isManager && (
                            <>
                            <IconButton
                              aria-label="edit"
                              onClick={() => {
                                setShowForm(true);
                                setShowTable(false);
                                setShowExecutive(false);
                                handleOpen(t);
                              }}
                              size="small"
                              sx={{
                                padding: "2px !important", // reduce clickable area
                              }}
                            >
                              <EditIcon sx={{ fontSize: "14px" }} />
                            </IconButton>
                            <IconButton
                              aria-label="delete"
                              onClick={() => handleDelete(t._id!)}
                              size="small"
                              sx={{
                                padding: "2px !important", // reduce clickable area
                              }}
                            >
                              <DeleteIcon sx={{ fontSize: "14px" }} />
                            </IconButton>
                            </>
                            )}
                          </Box>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={filteredTrainings.length}
                page={trainingsPage}
                onPageChange={(_e, newPage) => setTrainingsPage(newPage)}
                rowsPerPage={ROWS_PER_PAGE}
                rowsPerPageOptions={[ROWS_PER_PAGE]}
              />
            </>
          )}
          {canAccess("training") && showForm && (
            <Box
              sx={{
                mt: 4,
                mx: "auto",
                mb: 4,
                maxWidth: "100%",
              }}
            >
              <Box
                component="form"
                sx={{
                  background: "#ffffff",
                  borderRadius: 3,
                  boxShadow: "0 4px 24px rgba(0, 106, 113, 0.12)",
                  border: "1px solid #E7E3F1",
                  overflow: "hidden",
                  maxHeight: "calc(100vh - 120px)",
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {/* Header */}
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    px: { xs: 2.5, sm: 4 },
                    py: 1.25,
                    background: "#6846C6",
                  }}
                >
                  <Avatar
                    sx={{
                      bgcolor: "rgba(255,255,255,0.18)",
                      color: "#fff",
                      width: 28,
                      height: 28,
                    }}
                  >
                    <SchoolIcon sx={{ fontSize: 16 }} />
                  </Avatar>
                  <Box>
                    <Typography
                      variant="subtitle2"
                      sx={{ color: "#fff", fontWeight: 700, lineHeight: 1.2 }}
                    >
                      {editId ? "Edit Training" : "Add Training"}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: "rgba(255,255,255,0.85)", lineHeight: 1.2 }}
                    >
                      {editId
                        ? "Update the details for this training record"
                        : "Fill in the details to create a new training record"}
                    </Typography>
                  </Box>
                </Box>

                {/* Fields */}
                <Box
                  sx={{
                    px: { xs: 2.5, sm: 4 },
                    py: 3,
                    overflowY: "auto",
                  }}
                >
                  <Grid container spacing={2.5}>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="Project Name"
                        name="projectName"
                        value={form.projectName}
                        onChange={handleChange}
                        required
                      >
                        {projectNameOptions.map((option) => (
                          <MenuItem key={option} value={option}>
                            {option}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <Autocomplete
                        fullWidth
                        options={empIdOptions}
                        value={
                          form.empId
                            ? empIdOptions.find((c) => c.empId === form.empId) ??
                              ({ empId: form.empId, candidateName: form.employeeName } as Candidate)
                            : null
                        }
                        isOptionEqualToValue={(option, value) =>
                          option.empId === value.empId
                        }
                        getOptionLabel={(option) => option.empId ?? ""}
                        filterOptions={(options, { inputValue }) => {
                          const q = inputValue.toLowerCase();
                          return options.filter(
                            (c) =>
                              (c.empId ?? "").toLowerCase().includes(q) ||
                              c.candidateName.toLowerCase().includes(q)
                          );
                        }}
                        renderOption={(props, option) => (
                          <li {...props} key={option.empId}>
                            {option.empId} - {option.candidateName}
                          </li>
                        )}
                        onChange={(_e, option) =>
                          setForm({
                            ...form,
                            empId: option?.empId ?? "",
                            employeeName: option?.candidateName ?? "",
                          })
                        }
                        noOptionsText="No selected candidates found"
                        renderInput={(params) => (
                          <TextField {...params} label="EMP ID" required />
                        )}
                      />
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        label="Employee Name"
                        name="employeeName"
                        value={form.employeeName}
                        onChange={handleChange}
                        required
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        label="Trainer Name"
                        name="trainerName"
                        value={form.trainerName}
                        onChange={handleChange}
                        required
                      />
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        label="Course"
                        name="course"
                        value={form.course}
                        onChange={handleChange}
                        required
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="Training Type"
                        name="trainingType"
                        value={form.trainingType}
                        onChange={handleChange}
                        required
                      >
                        {trainingTypeOptions.map((option) => (
                          <MenuItem key={option} value={option}>
                            {option}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        label="Start Date"
                        name="startDate"
                        type="date"
                        value={form.startDate}
                        onChange={handleChange}
                        InputLabelProps={{ shrink: true }}
                        required
                      />
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        label="End Date"
                        name="endDate"
                        type="date"
                        value={form.endDate}
                        onChange={handleChange}
                        InputLabelProps={{ shrink: true }}
                        required
                      />
                    </Grid>

                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        select
                        fullWidth
                        label="Status"
                        name="status"
                        value={form.status}
                        onChange={handleChange}
                        required
                      >
                        {statusOptions.map((option) => (
                          <MenuItem key={option} value={option}>
                            {option}
                          </MenuItem>
                        ))}
                      </TextField>
                    </Grid>
                    <Grid size={{ xs: 12, sm: 6 }}>
                      <TextField
                        fullWidth
                        label="% Completed"
                        name="percentCompleted"
                        type="number"
                        value={form.percentCompleted ?? ""}
                        onChange={handleChange}
                        inputProps={{ min: 0, max: 100 }}
                        required
                      />
                    </Grid>
                  </Grid>
                </Box>

                <Divider />

                {/* Actions */}
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "flex-end",
                    gap: 1.5,
                    px: { xs: 2.5, sm: 4 },
                    py: 2,
                    background: "#F8FBFB",
                  }}
                >
                  <Button
                    variant="outlined"
                    onClick={() => {
                      setShowForm(false);
                      setShowTable(true);
                      handleClose();
                    }}
                    sx={{
                      textTransform: "none",
                      fontWeight: 600,
                      borderColor: "#D9D2EC",
                      color: "#4A5568",
                      minWidth: 300,
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    onClick={handleSubmit}
                    variant="contained"
                    sx={{
                      textTransform: "none",
                      fontWeight: 600,
                      background: "#6846C6",
                      boxShadow: "none",
                      minWidth: 300,
                      "&:hover": {
                        background: "#4E2FA8",
                        boxShadow: "none",
                      },
                    }}
                  >
                    {editId ? "Update Training" : "Add Training"}
                  </Button>
                </Box>
              </Box>
            </Box>
          )}
          {canViewSummaries && canAccess("training") && showSummary && (
            <>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  width: "100%",
                  mt: 2,
                  mb: 2,
                }}
              >
                <Typography
                  variant="h6"
                  sx={{ color: "#6846C6", fontWeight: 700 }}
                >
                  Course Completion Summary
                </Typography>
              </Box>

              <TableContainer
                component={Paper}
                sx={{
                  maxHeight: 470,
                  overflowY: "auto",
                  scrollbarWidth: "thin",
                }}
              >
                <Table stickyHeader>
                  <TableHead>
                    <TableRow>
                      <TableCell
                        sx={{
                          width: "40%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Project Name
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "40%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        Course
                      </TableCell>
                      <TableCell
                        sx={{
                          width: "20%",
                          backgroundColor: "#6846C6",
                          color: "#fff",
                          fontWeight: "bold",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                        }}
                      >
                        No of Employees Completed
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {completionSummary.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={3}
                          align="center"
                          sx={{ backgroundColor: "#FBFAFE" }}
                        >
                          No completed training records yet.
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedCompletionSummary.map((row) => (
                        <TableRow
                          key={`${row.projectName}-${row.course}`}
                          sx={{
                            height: 44,
                            "&:not(:last-child)": {
                              borderBottom: "1px solid #EFEBF7",
                            },
                            "& > *": { paddingTop: 0, paddingBottom: 0 },
                            backgroundColor: "#FBFAFE",
                          }}
                        >
                          <TableCell sx={{ width: "40%", padding: "0 8px" }}>
                            {row.projectName}
                          </TableCell>
                          <TableCell sx={{ width: "40%", padding: "0 8px" }}>
                            {row.course}
                          </TableCell>
                          <TableCell sx={{ width: "20%", padding: "0 8px" }}>
                            {row.completedCount}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
              <TablePagination
                component="div"
                count={completionSummary.length}
                page={completionPage}
                onPageChange={(_e, newPage) => setCompletionPage(newPage)}
                rowsPerPage={COMPLETION_ROWS_PER_PAGE}
                rowsPerPageOptions={[COMPLETION_ROWS_PER_PAGE]}
              />
            </>
          )}
          {canViewSummaries && canAccess("training") && showExecutive && <ExecutiveDashboard trainings={trainings} />}
          {canAccess("hiring") && showRecruitment && (
            <CandidateAssessment
              key={candidateFormKey}
              editingCandidate={editingCandidate}
              onDone={handleCandidateDone}
              onSaved={handleCandidateSaved}
            />
          )}
          {canViewSummaries && canAccess("hiring") && showCandidateSummary && (
            <CandidateSummary
              readOnly={isManager}
              candidates={candidates}
              onEdit={handleCandidateEdit}
              onDelete={handleCandidateDelete}
            />
          )}
          {canViewSummaries && canAccess("hiring") && showSelectedCandidates && (
            <SelectedCandidates candidates={candidates} />
          )}
        </Container>
      </main>
    </div>
    </Fade>
  );
}

export default App;
