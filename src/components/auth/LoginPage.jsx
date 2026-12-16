import { Lock, LogIn, Mail, KeyRound } from "lucide-react";
import { useEffect, useState } from "react";
import { AuthLayout } from "@/components/auth/AuthLayout";
import { AuthError, SubmitButton } from "@/components/auth/parts";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginWithMfa, changePassword, getSetupStatus, createInitialAdmin } from "@/lib/authMfa";
import { safeReturnTo } from "@/lib/authReturnTo";

export function LoginPage() {
  const returnTo = safeReturnTo();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mustChange, setMustChange] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [setupRequired, setSetupRequired] = useState(false);
  const [setupLoading, setSetupLoading] = useState(true);
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminConfirm, setAdminConfirm] = useState("");

  useEffect(() => {
    let active = true;
    getSetupStatus()
      .then(result => {
        if (active) setSetupRequired(Boolean(result.setup_required));
      })
      .catch(err => {
        if (active) setError(err.message || "Unable to connect to the local server.");
      })
      .finally(() => {
        if (active) setSetupLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function setupAdmin(event) {
    event.preventDefault();
    setError("");

    if (adminPassword.length < 12) {
      setError("Password must contain at least 12 characters.");
      return;
    }
    if (adminPassword !== adminConfirm) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    try {
      await createInitialAdmin(adminName, adminEmail, adminPassword);
      await loginWithMfa(adminEmail, adminPassword);
      window.location.assign(returnTo);
    } catch (err) {
      setError(err.message || "Unable to complete initial setup.");
      setBusy(false);
    }
  }

  const passwordChecks = [
    newPassword.length >= 12,
    /[a-z]/.test(newPassword) && /[A-Z]/.test(newPassword),
    /[0-9]/.test(newPassword),
    /[^A-Za-z0-9]/.test(newPassword),
  ];
  const strengthScore = passwordChecks.filter(Boolean).length;
  const strengthLabels = ["", "Weak", "Fair", "Good", "Strong"];
  const strengthColors = [
    "bg-muted",
    "bg-red-500",
    "bg-orange-500",
    "bg-yellow-500",
    "bg-green-500",
  ];
  const strengthTextColors = [
    "text-muted-foreground",
    "text-red-500",
    "text-orange-500",
    "text-yellow-600",
    "text-green-600",
  ];


  async function submit(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const result = await loginWithMfa(email, password);
      if (result.user?.must_change_password) {
        setMustChange(true);
      } else {
        window.location.assign(returnTo);
      }
    } catch (err) {
      setError(err.message || "Invalid email or password.");
    } finally {
      setBusy(false);
    }
  }

  async function updatePassword(event) {
    event.preventDefault();
    setError("");
    if (newPassword.length < 12) {
      setError("Your new password must contain at least 12 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("The new passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await changePassword(password, newPassword);
      window.location.assign(returnTo);
    } catch (err) {
      setError(err.message || "Unable to change password.");
      setBusy(false);
    }
  }

  return (
    <AuthLayout
      icon={mustChange ? KeyRound : setupRequired ? LogIn : LogIn}
      title={setupLoading ? "Starting AASU" : mustChange ? "Set your new password" : setupRequired ? "Set up your HR workspace" : "Welcome back"}
      subtitle={setupLoading ? "Checking installation..." : mustChange ? "Choose a private password before continuing." : setupRequired ? "Create the administrator account for this installation." : "Log in to your AASU HRMS account"}
    >
      <AuthError>{error}</AuthError>
      {setupLoading ? (
        <p className="py-4 text-center text-sm text-muted-foreground">Connecting to your local HR workspace...</p>
      ) : setupRequired ? (
        <form onSubmit={setupAdmin} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="admin-name">Administrator name</Label>
            <Input id="admin-name" autoComplete="name" value={adminName} onChange={e => setAdminName(e.target.value)} className="h-12" placeholder="Your full name" minLength={2} maxLength={120} required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-email">Administrator email</Label>
            <Input id="admin-email" type="email" autoComplete="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} className="h-12" placeholder="you@company.com" required />
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-password">Create password</Label>
            <Input id="admin-password" type="password" autoComplete="new-password" value={adminPassword} onChange={e => setAdminPassword(e.target.value)} className="h-12" minLength={12} required />
            <p className="text-xs text-muted-foreground">Use at least 12 characters. Keep this password safe.</p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="admin-confirm">Confirm password</Label>
            <Input id="admin-confirm" type="password" autoComplete="new-password" value={adminConfirm} onChange={e => setAdminConfirm(e.target.value)} className="h-12" minLength={12} required />
          </div>
          <SubmitButton busy={busy} busyLabel="Creating workspace...">Create administrator account</SubmitButton>
        </form>
      ) : !mustChange ? (
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="login-email">Email</Label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="login-email" type="email" autoComplete="username" placeholder="you@aasu.local" value={email} onChange={e => setEmail(e.target.value)} className="h-12 pl-10" required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="login-password">Password</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <Input id="login-password" type="password" autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e => setPassword(e.target.value)} className="h-12 pl-10" required />
            </div>
          </div>
          <SubmitButton busy={busy} busyLabel="Logging in...">Log in</SubmitButton>
        </form>
      ) : (
        <form onSubmit={updatePassword} className="space-y-4">
          <p className="text-sm text-muted-foreground">Your initial password must be replaced with a new password of at least 12 characters.</p>
          <div className="space-y-2">
            <Label htmlFor="new-password">New password</Label>
            <Input id="new-password" type="password" autoComplete="new-password" value={newPassword} onChange={e => setNewPassword(e.target.value)} className="h-12" minLength={12} required />
          </div>
          {newPassword.length > 0 && (
            <div className="space-y-2" aria-live="polite">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">Password strength</span>
                <span className={`font-semibold ${strengthTextColors[strengthScore]}`}>
                  {strengthLabels[strengthScore]}
                </span>
              </div>
              <div className="flex gap-1.5" role="progressbar"
                aria-valuemin={0} aria-valuemax={4} aria-valuenow={strengthScore}
                aria-label={`Password strength: ${strengthLabels[strengthScore]}`}>
                {[1, 2, 3, 4].map((level) => (
                  <div key={level}
                    className={`h-1.5 flex-1 rounded-full ${
                      strengthScore >= level ? strengthColors[strengthScore] : "bg-muted"
                    }`}
                  />
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                Use 12+ characters, uppercase and lowercase letters, a number, and a symbol.
              </p>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="confirm-password">Confirm new password</Label>
            <Input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} className="h-12" minLength={12} required />
          </div>
          <SubmitButton busy={busy} busyLabel="Updating password...">Save password</SubmitButton>
        </form>
      )}
    </AuthLayout>
  );
}
