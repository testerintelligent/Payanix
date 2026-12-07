import React, { useEffect, useState } from "react";
import axios from "axios";
import {
  Box,
  Paper,
  TextField,
  Button,
  Typography,
  InputAdornment,
  IconButton,
  CircularProgress,
  Fade,
  Grow,
  Avatar,
} from "@mui/material";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import Visibility from "@mui/icons-material/Visibility";
import VisibilityOff from "@mui/icons-material/VisibilityOff";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";

export type UserRole = "Admin" | "Manager" | "User";
export const USER_ROLES: UserRole[] = ["Admin", "Manager", "User"];
export const isUserRole = (value: unknown): value is UserRole =>
  USER_ROLES.includes(value as UserRole);

// Home-page tiles that an admin can grant per user on the User Access page.
export type TileKey = "hiring" | "training" | "onboarding" | "prism" | "agal";
export const TILES: { key: TileKey; label: string }[] = [
  { key: "hiring", label: "Hiring" },
  { key: "training", label: "Training" },
  { key: "onboarding", label: "Project On Boarding" },
  { key: "prism", label: "PRISM" },
  { key: "agal", label: "Agal" },
];
export const TILE_KEYS: TileKey[] = TILES.map((t) => t.key);

// Keeps only known tile keys (drops anything unexpected from storage or the API).
export const toTileAccess = (value: unknown): TileKey[] =>
  Array.isArray(value) ? TILE_KEYS.filter((k) => value.includes(k)) : [];

// Display name from a login ID: the text before the first "." (and before "@"),
// with its first letter in upper case, e.g. "john.smith@x.com" -> "John".
export const displayNameFromLoginId = (loginId: string): string => {
  const name = loginId.trim().split("@")[0].split(".")[0];
  return name ? name.charAt(0).toUpperCase() + name.slice(1).toLowerCase() : "";
};

interface LoginProps {
  onLogin: (role: UserRole, tileAccess: TileKey[], loginId: string, sessionToken: string) => void;
  // Shown on the sign-in form when opened, e.g. after an admin ended the session.
  initialMessage?: string;
}

function Login({ onLogin, initialMessage = "" }: LoginProps) {
  const [loginId, setLoginId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(initialMessage);
  // Success message shown on the sign-in form (e.g. right after sign-up).
  const [notice, setNotice] = useState("");
  const [mounted, setMounted] = useState(false);

  // Sign-up form state
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [signupLoading, setSignupLoading] = useState(false);
  const [signupError, setSignupError] = useState("");
  const [signupSuccess, setSignupSuccess] = useState("");

  const openSignup = () => {
    setSignupEmail("");
    setSignupPassword("");
    setSignupError("");
    setSignupSuccess("");
    setShowSignupPassword(false);
    setNotice("");
    setMode("signup");
  };

  const handleSignupCancel = () => {
    setSignupEmail("");
    setSignupPassword("");
    setSignupError("");
    setMode("login");
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSignupError("");
    setSignupSuccess("");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(signupEmail.trim())) {
      setSignupError("Please enter a valid email ID.");
      return;
    }
    if (signupPassword.length < 6) {
      setSignupError("Password must be at least 6 characters.");
      return;
    }
    setSignupLoading(true);
    try {
      const email = signupEmail.trim();
      await axios.post(`${process.env.REACT_APP_API_BASE_URL}/api/register`, {
        email,
        password: signupPassword,
      });
      // Go straight to the sign-in form with the new email ID filled in.
      setSignupEmail("");
      setSignupPassword("");
      setShowSignupPassword(false);
      setLoginId(email);
      setPassword("");
      setShowPassword(false);
      setError("");
      setNotice("Account created successfully. Please sign in.");
      setMode("login");
    } catch (err) {
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { error?: string } | undefined)?.error
        : undefined;
      setSignupError(message || "Sign up failed. Please try again.");
    } finally {
      setSignupLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleReset = () => {
    setLoginId("");
    setPassword("");
    setError("");
    setNotice("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    setLoading(true);
    try {
      const res = await axios.post(`${process.env.REACT_APP_API_BASE_URL}/api/login`, {
        loginId,
        password,
      });
      const role: UserRole = isUserRole(res.data?.role) ? res.data.role : "User";
      onLogin(
        role,
        role === "Admin" ? TILE_KEYS : toTileAccess(res.data?.tileAccess),
        loginId.trim(),
        String(res.data?.sessionToken || "")
      );
    } catch (err) {
      setLoading(false);
      setError("Invalid login ID or password.");
    }
  };

  return (
    <Box
      sx={{
        minHeight: "100vh",
        width: "100vw",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        position: "relative",
        overflow: "hidden",
        background:
          "linear-gradient(135deg, #1B1339 0%, #6846C6 50%, #4E2FA8 100%)",
        backgroundSize: "200% 200%",
        animation: "gradientShift 12s ease infinite",
        "@keyframes gradientShift": {
          "0%": { backgroundPosition: "0% 50%" },
          "50%": { backgroundPosition: "100% 50%" },
          "100%": { backgroundPosition: "0% 50%" },
        },
      }}
    >
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          top: "-10%",
          left: "-8%",
          width: 320,
          height: 320,
          borderRadius: "50%",
          background: "rgba(255,255,255,0.08)",
          filter: "blur(20px)",
          animation: "float1 9s ease-in-out infinite",
          "@keyframes float1": {
            "0%, 100%": { transform: "translateY(0px) translateX(0px)" },
            "50%": { transform: "translateY(30px) translateX(20px)" },
          },
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          bottom: "-12%",
          right: "-6%",
          width: 380,
          height: 380,
          borderRadius: "50%",
          background: "rgba(179,157,219,0.18)",
          filter: "blur(20px)",
          animation: "float2 11s ease-in-out infinite",
          "@keyframes float2": {
            "0%, 100%": { transform: "translateY(0px) translateX(0px)" },
            "50%": { transform: "translateY(-25px) translateX(-25px)" },
          },
        }}
      />

      <Grow in={mounted} timeout={500}>
        <Paper
          elevation={0}
          sx={{
            width: "100%",
            maxWidth: 400,
            mx: 2,
            p: { xs: 3.5, sm: 5 },
            borderRadius: 4,
            background: "rgba(255,255,255,0.97)",
            boxShadow: "0 20px 60px rgba(15, 10, 40, 0.35)",
            backdropFilter: "blur(6px)",
            position: "relative",
            zIndex: 1,
            transition: "transform 0.2s ease",
          }}
        >
          <Box
            sx={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              mb: 3,
            }}
          >
            <Avatar
              sx={{
                bgcolor: "#F0EBFB",
                color: "#6846C6",
                width: 56,
                height: 56,
                mb: 1.5,
              }}
            >
              <WorkspacePremiumIcon sx={{ fontSize: 28 }} />
            </Avatar>
            <Typography variant="h5" sx={{ fontWeight: 700, color: "#1B1339" }}>
              Welcome Expleon
            </Typography>
            <Typography variant="body2" sx={{ color: "#6B7280", mt: 0.5 }}>
              {mode === "login" ? "Sign in to continue" : "Create a new account"}
            </Typography>
          </Box>

          {mode === "signup" ? (
          <Box component="form" onSubmit={handleSignupSubmit} noValidate>
            <TextField
              fullWidth
              label="Email ID"
              type="email"
              value={signupEmail}
              onChange={(e) => setSignupEmail(e.target.value)}
              margin="normal"
              autoFocus
              disabled={signupLoading}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <EmailOutlinedIcon sx={{ color: "#9B8FC7" }} />
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              fullWidth
              label="Password"
              type={showSignupPassword ? "text" : "password"}
              value={signupPassword}
              onChange={(e) => setSignupPassword(e.target.value)}
              margin="normal"
              disabled={signupLoading}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <LockOutlinedIcon sx={{ color: "#9B8FC7" }} />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={showSignupPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowSignupPassword((s) => !s)}
                      edge="end"
                      size="small"
                    >
                      {showSignupPassword ? (
                        <VisibilityOff fontSize="small" />
                      ) : (
                        <Visibility fontSize="small" />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Typography
              variant="body2"
              sx={{
                color: signupError ? "#D32F2F" : "#2E7D32",
                mt: 1,
                minHeight: 20,
                textAlign: "center",
              }}
            >
              {signupError || signupSuccess}
            </Typography>

            <Box sx={{ display: "flex", gap: 1.5, mt: 1 }}>
              <Button
                type="button"
                fullWidth
                variant="outlined"
                disabled={signupLoading}
                onClick={handleSignupCancel}
                sx={{ borderColor: "#D9D2EC", color: "#4A5568", py: 1.2 }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                fullWidth
                variant="contained"
                disabled={signupLoading || !signupEmail || !signupPassword}
                sx={{
                  background: "#6846C6",
                  py: 1.2,
                  minHeight: 44,
                  "&:hover": { background: "#4E2FA8" },
                }}
              >
                {signupLoading ? (
                  <CircularProgress size={22} sx={{ color: "#fff" }} />
                ) : (
                  "Submit"
                )}
              </Button>
            </Box>
          </Box>
          ) : (
          <Box component="form" onSubmit={handleSubmit} noValidate>
            <TextField
              fullWidth
              label="Login ID / Email ID"
              value={loginId}
              onChange={(e) => setLoginId(e.target.value)}
              margin="normal"
              autoFocus
              disabled={loading}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <PersonOutlineIcon sx={{ color: "#9B8FC7" }} />
                  </InputAdornment>
                ),
              }}
            />
            <TextField
              fullWidth
              label="Password"
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              margin="normal"
              disabled={loading}
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    <LockOutlinedIcon sx={{ color: "#9B8FC7" }} />
                  </InputAdornment>
                ),
                endAdornment: (
                  <InputAdornment position="end">
                    <IconButton
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      onClick={() => setShowPassword((s) => !s)}
                      edge="end"
                      size="small"
                    >
                      {showPassword ? (
                        <VisibilityOff fontSize="small" />
                      ) : (
                        <Visibility fontSize="small" />
                      )}
                    </IconButton>
                  </InputAdornment>
                ),
              }}
            />

            <Fade in={!!(error || notice)}>
              <Typography
                variant="body2"
                sx={{
                  color: error ? "#D32F2F" : "#2E7D32",
                  mt: 1,
                  minHeight: 20,
                  textAlign: "center",
                }}
              >
                {error || notice}
              </Typography>
            </Fade>

            <Box sx={{ display: "flex", gap: 1.5, mt: error || notice ? 1 : 3 }}>
              <Button
                type="button"
                fullWidth
                variant="outlined"
                disabled={loading}
                onClick={handleReset}
                sx={{
                  borderColor: "#D9D2EC",
                  color: "#4A5568",
                  py: 1.2,
                  transition: "all 0.2s ease",
                }}
              >
                Reset
              </Button>
              <Button
                type="submit"
                fullWidth
                variant="contained"
                disabled={loading || !loginId || !password}
                sx={{
                  background: "#6846C6",
                  py: 1.2,
                  minHeight: 44,
                  transition: "all 0.2s ease",
                  "&:hover": { background: "#4E2FA8" },
                }}
              >
                {loading ? (
                  <CircularProgress size={22} sx={{ color: "#fff" }} />
                ) : (
                  "Submit"
                )}
              </Button>
            </Box>

            <Typography
              variant="body2"
              sx={{ color: "#6B7280", mt: 2.5, textAlign: "center" }}
            >
              Don't have an account?{" "}
              <Button
                variant="text"
                size="small"
                onClick={openSignup}
                disabled={loading}
                sx={{ color: "#6846C6", fontWeight: 600, textTransform: "none", p: 0, minWidth: 0 }}
              >
                Sign up
              </Button>
            </Typography>
          </Box>
          )}
        </Paper>
      </Grow>
    </Box>
  );
}

export default Login;
