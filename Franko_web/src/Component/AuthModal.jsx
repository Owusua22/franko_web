import { useState, useEffect, useCallback, useRef } from "react";
import { useDispatch } from "react-redux";
import {
  createCustomer,
  loginCustomer,
  logoutCustomer,
  setCurrentCustomer,
  updateCustomerPassword,
  getCustomerById,
  sendCustomerPasswordResetOtp,
  verifyCustomerPasswordResetOtp,
  resetPassword,
} from "../Redux/Slice/customerSlice";
import { v4 as uuidv4 } from "uuid";
import logo from "../assets/frankoIcon.png";
import {
  XMarkIcon,
  UserIcon,
  LockClosedIcon,
  PhoneIcon,
  EnvelopeIcon,
  HomeIcon,
  EyeIcon,
  EyeSlashIcon,
  ArrowRightIcon,
  ArrowPathIcon,
  ShieldCheckIcon,
  CheckCircleIcon,
  ExclamationTriangleIcon,
} from "@heroicons/react/24/outline";
import { User, UserPlus } from "lucide-react";

const MODES = ["login", "signup"];
const resolveInitialMode = (mode) => (MODES.includes(mode) ? mode : "login");

const PASSWORD_RULES = [
  { id: "length", label: "8+ characters", test: (p) => p.length >= 8 },
  { id: "upper", label: "Uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { id: "lower", label: "Lowercase letter", test: (p) => /[a-z]/.test(p) },
  { id: "number", label: "Number", test: (p) => /\d/.test(p) },
  { id: "symbol", label: "Special character", test: (p) => /[^A-Za-z0-9]/.test(p) },
];
const isStrongPassword = (password = "") => PASSWORD_RULES.every((rule) => rule.test(password));
const isReservedName = (value) => /^\s*(guest|n\/?a|test|customer)\s*$/i.test(String(value || ""));
const normalizePhone = (value = "") => value.replace(/\D/g, "");
const normalizeGhanaMsisdn = (rawPhone = "") => {
  let digits = normalizePhone(String(rawPhone));
  if (digits.startsWith("2330") && digits.length === 13) digits = `233${digits.slice(4)}`;
  else if (digits.startsWith("0") && digits.length === 10) digits = `233${digits.slice(1)}`;
  else if (digits.length === 9) digits = `233${digits}`;
  return /^233[25]\d{8}$/.test(digits) ? digits : "";
};

const getStrength = (password) => {
  const score = PASSWORD_RULES.filter((rule) => rule.test(password)).length;
  if (score <= 1) return { score, label: "Very weak", color: "#D6263B" };
  if (score === 2) return { score, label: "Weak", color: "#f97316" };
  if (score === 3) return { score, label: "Fair", color: "#eab308" };
  if (score === 4) return { score, label: "Strong", color: "#00A057" };
  return { score, label: "Very strong", color: "#00874B" };
};

const Notification = ({ message, type, isVisible, onClose }) => {
  const timerRef = useRef(null);
  useEffect(() => {
    clearTimeout(timerRef.current);
    if (isVisible && message) timerRef.current = setTimeout(onClose, 4500);
    return () => clearTimeout(timerRef.current);
  }, [isVisible, message, onClose]);
  if (!isVisible || !message) return null;
  const Icon = type === "success" ? CheckCircleIcon : ExclamationTriangleIcon;
  return (
    <div className="am-toast-wrap" role="status" aria-live="polite">
      <div className={`am-toast ${type === "success" ? "am-toast--ok" : "am-toast--err"}`}>
        <Icon className="am-toast__svg" />
        <span className="am-toast__msg">{message}</span>
        <button type="button" onClick={onClose} className="am-toast__close" aria-label="Close notification"><XMarkIcon /></button>
      </div>
    </div>
  );
};

const Field = ({
  icon: Icon, label, type = "text", placeholder, name, value, onChange,
  isPassword = false, onKeyDown, autoComplete, inputMode, maxLength,
}) => {
  const [show, setShow] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <div className={`am-field ${focused ? "am-field--focused" : ""} ${value ? "am-field--filled" : ""}`}>
      <label className="am-field__label" htmlFor={`am-${name}`}>{label || placeholder}</label>
      <div className="am-field__inner">
        <span className="am-field__icon"><Icon /></span>
        <input
          id={`am-${name}`} type={isPassword ? (show ? "text" : "password") : type}
          name={name} placeholder={placeholder} value={value} onChange={onChange}
          onKeyDown={onKeyDown} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          className="am-field__input" inputMode={inputMode} maxLength={maxLength}
          autoComplete={autoComplete || (isPassword ? "current-password" : "off")}
        />
        {isPassword && <button type="button" onClick={() => setShow((visible) => !visible)} className="am-field__toggle" aria-label={show ? "Hide password" : "Show password"}>
          {show ? <EyeSlashIcon /> : <EyeIcon />}
        </button>}
      </div>
    </div>
  );
};

const StrengthMeter = ({ password }) => {
  if (!password) return null;
  const { score, label, color } = getStrength(password);
  return (
    <div className="am-strength">
      <div className="am-strength__header">
        <div className="am-strength__bars">{Array.from({ length: 5 }, (_, i) => <div key={i} className="am-strength__bar" style={{ background: i < score ? color : "#e5e7eb" }} />)}</div>
        <span className="am-strength__label" style={{ color }}>{label}</span>
      </div>
      <div className="am-strength__rules">{PASSWORD_RULES.map((rule) => {
        const ok = rule.test(password);
        return <span key={rule.id} className={`am-strength__rule ${ok ? "am-strength__rule--ok" : ""}`}>
          <span className="am-strength__check" style={{ borderColor: ok ? color : "#d1d5db", background: ok ? color : "transparent" }}>{ok && "✓"}</span>{rule.label}
        </span>;
      })}</div>
    </div>
  );
};

const SuccessRedirectBanner = ({ title, message, isVisible }) => !isVisible ? null : (
  <div className="am-banner am-banner--success"><CheckCircleIcon className="am-banner__icon" /><div className="am-banner__text"><p className="am-banner__title">{title}</p><p className="am-banner__sub">{message}</p></div><ArrowPathIcon className="am-spin am-banner__spin" /></div>
);

const ForceChangePasswordModal = ({ customer, onSuccess }) => {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const handle = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const submit = async () => {
    setError("");
    if (!form.oldPassword) return setError("Please enter your current password.");
    if (!isStrongPassword(form.newPassword)) return setError("New password does not meet strength requirements.");
    if (form.newPassword !== form.confirmPassword) return setError("Passwords do not match.");
    if (form.oldPassword === form.newPassword) return setError("New password must differ from current password.");
    setLoading(true);
    try {
      await dispatch(updateCustomerPassword({ contactNumber: customer.contactNumber, oldPassword: form.oldPassword, newPassword: form.newPassword })).unwrap();
      const profile = await dispatch(getCustomerById({ contactNumber: customer.contactNumber, accessToken: customer.accessToken })).unwrap();
      const updated = { ...profile, accessToken: customer.accessToken, refreshToken: customer.refreshToken, contactNumber: customer.contactNumber, loginStatus: true, isAuthenticated: true };
      dispatch(setCurrentCustomer(updated));
      setDone(true);
      setTimeout(() => onSuccess(updated), 1200);
    } catch (err) {
      setError(typeof err === "object" ? err?.message || "Password update failed." : err || "Password update failed.");
    } finally { setLoading(false); }
  };

  return <div className="am-force-overlay"><div className="am-force-backdrop" /><section className="am-force-card" role="dialog" aria-modal="true">
    <div className="am-force-strip" /><header className="am-force-header"><div className="am-force-shield"><ShieldCheckIcon /></div><h3 className="am-force-title">Password Reset Required</h3><p className="am-force-desc">Your account requires a password update before you can continue.</p></header>
    {done ? <div className="am-force-done"><CheckCircleIcon className="am-force-done__icon" /><p>Password updated successfully!</p></div> : <div className="am-force-body">
      {error && <div className="am-force-error">{error}</div>}
      <Field icon={LockClosedIcon} label="Current Password" placeholder="Enter current password" name="oldPassword" value={form.oldPassword} onChange={handle} isPassword />
      <Field icon={LockClosedIcon} label="New Password" placeholder="Enter new password" name="newPassword" value={form.newPassword} onChange={handle} isPassword autoComplete="new-password" />
      <StrengthMeter password={form.newPassword} />
      <Field icon={LockClosedIcon} label="Confirm Password" placeholder="Confirm new password" name="confirmPassword" value={form.confirmPassword} onChange={handle} isPassword autoComplete="new-password" />
      <button className="am-btn am-btn--primary" onClick={submit} disabled={loading}>{loading ? <><ArrowPathIcon className="am-spin" /> Updating…</> : <>Update Password <ArrowRightIcon /></>}</button>
    </div>}
  </section></div>;
};

const ChangePasswordPanel = ({ customer, showNotification, onClose }) => {
  const dispatch = useDispatch();
  const [form, setForm] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [loading, setLoading] = useState(false);
  const handle = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  const submit = async () => {
    if (!form.oldPassword) return showNotification("Enter your current password.", "error");
    if (!isStrongPassword(form.newPassword)) return showNotification("New password doesn't meet requirements.", "error");
    if (form.newPassword !== form.confirmPassword) return showNotification("Passwords do not match.", "error");
    if (form.oldPassword === form.newPassword) return showNotification("New password must differ from current.", "error");
    setLoading(true);
    try {
      await dispatch(updateCustomerPassword({ contactNumber: customer?.contactNumber, oldPassword: form.oldPassword, newPassword: form.newPassword })).unwrap();
      showNotification("Password changed successfully!", "success");
      setTimeout(onClose, 1000);
    } catch (err) {
      showNotification(typeof err === "object" ? err?.message || "Failed to change password." : err || "Failed to change password.", "error");
    } finally { setLoading(false); }
  };
  return <div className="am-cp"><div className="am-cp__header"><div className="am-cp__icon-wrap"><ShieldCheckIcon /></div><div><p className="am-cp__title">Change Password</p><p className="am-cp__sub">Update your account password</p></div></div>
    <div className="am-form-fields">
      <Field icon={LockClosedIcon} label="Current Password" placeholder="Current password" name="oldPassword" value={form.oldPassword} onChange={handle} isPassword />
      <Field icon={LockClosedIcon} label="New Password" placeholder="New password" name="newPassword" value={form.newPassword} onChange={handle} isPassword autoComplete="new-password" />
      <StrengthMeter password={form.newPassword} />
      <Field icon={LockClosedIcon} label="Confirm Password" placeholder="Confirm new password" name="confirmPassword" value={form.confirmPassword} onChange={handle} isPassword autoComplete="new-password" />
      <button className="am-btn am-btn--primary" onClick={submit} disabled={loading}>{loading ? <><ArrowPathIcon className="am-spin" /> Updating…</> : <>Update Password <ArrowRightIcon /></>}</button>
    </div>
  </div>;
};

/**
 * The Redux thunks call the Lambda routes through the configured axiosInstance:
 *   /Payment/Send-MoMo-OTP  body: { msisdn }
 *   /Payment/Verify-MoMo-OTP body: { msisdn, code, otpToken }
 * Password saving is a separate backend operation.
 */
const ForgotPasswordFlow = ({
  initialContactNumber,
  sendPasswordResetOtp,
  verifyPasswordResetOtp,
  resetCustomerPassword,
  showNotification,
  onBack,
  onComplete,
}) => {
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState(initialContactNumber || "");
  const [otp, setOtp] = useState("");
  const [otpToken, setOtpToken] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendSeconds, setResendSeconds] = useState(0);
  const normalized = normalizePhone(phone);
  const msisdn = normalizeGhanaMsisdn(phone);
  const localContactNumber = msisdn ? `0${msisdn.slice(3)}` : normalized;
  const messageOf = (err, fallback) => typeof err === "object" ? err?.message || err?.ResponseMessage || fallback : err || fallback;

  useEffect(() => {
    if (resendSeconds <= 0) return undefined;
    const timer = setTimeout(() => setResendSeconds((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  const sendCode = async () => {
    if (!msisdn) return showNotification("Enter a valid Ghana mobile number.", "error");
    setLoading(true);
    try {
      const result = await sendPasswordResetOtp({ contactNumber: localContactNumber, msisdn });
      const token = result?.otpToken || result?.data?.otpToken;
      if (!token) throw new Error("OTP send response did not include otpToken.");
      setOtpToken(token);
      setStep("otp");
      setResendSeconds(Number(result?.resendCooldownSeconds) || 45);
      showNotification(result?.message || "Verification code sent. Check your phone.", "success");
    } catch (err) { showNotification(messageOf(err, "Could not send the verification code."), "error"); }
    finally { setLoading(false); }
  };

  const verifyCode = async () => {
    if (!/^\d{6}$/.test(otp.trim())) return showNotification("Enter the 6-digit verification code.", "error");
    if (!otpToken) return showNotification("Request a new verification code first.", "error");
    setLoading(true);
    try {
      const result = await verifyPasswordResetOtp({ contactNumber: localContactNumber, msisdn, otp: otp.trim(), code: otp.trim(), otpToken });
      if (result?.verified !== true && result?.data?.verified !== true) {
        throw new Error(result?.message || "The code was not verified.");
      }
      // This Lambda returns { verified: true }, not a password-reset token.
      // The final password-reset endpoint must validate otpToken + otp server-side,
      // or the auth Lambda must be extended to issue a dedicated short-lived reset token.
      setResetToken(result?.resetToken || result?.data?.resetToken || "");
      setStep("password");
    } catch (err) { showNotification(messageOf(err, "The code is invalid or expired."), "error"); }
    finally { setLoading(false); }
  };

  const savePassword = async () => {
    if (!isStrongPassword(password)) return showNotification("Password doesn't meet requirements.", "error");
    if (password !== confirmPassword) return showNotification("Passwords do not match.", "error");
    if (typeof resetCustomerPassword !== "function") return showNotification("Password reset still needs a backend action. Do not use updateCustomerPassword here; it requires the current password.", "error");
    setLoading(true);
    try {
      await resetCustomerPassword({
        contactNumber: localContactNumber,
        msisdn,
        resetToken,
        otpToken,
        otp: otp.trim(),
        newPassword: password,
      });
      onComplete(localContactNumber);
    } catch (err) { showNotification(messageOf(err, "Could not reset the password."), "error"); }
    finally { setLoading(false); }
  };

  return <div className="am-form-fields">
    <button type="button" className="am-back" onClick={onBack}>← Back to Sign In</button>
    {step === "phone" && <>
      <p className="am-reset-copy">Enter the contact number linked to your account to receive a verification code.</p>
      <Field icon={PhoneIcon} label="Phone Number" placeholder="Enter 10-digit number" name="resetPhone" inputMode="numeric" maxLength={15} autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <button type="button" className="am-btn am-btn--primary" onClick={sendCode} disabled={loading}>{loading ? <><ArrowPathIcon className="am-spin" /> Sending…</> : <>Send verification code <ArrowRightIcon /></>}</button>
    </>}
    {step === "otp" && <>
      <p className="am-reset-copy">Enter the verification code sent to {phone}.</p>
      <Field icon={ShieldCheckIcon} label="Verification Code" placeholder="Enter code" name="resetOtp" inputMode="numeric" maxLength={8} autoComplete="one-time-code" value={otp} onChange={(e) => setOtp(e.target.value)} />
      <button type="button" className="am-btn am-btn--primary" onClick={verifyCode} disabled={loading}>{loading ? <><ArrowPathIcon className="am-spin" /> Verifying…</> : <>Verify code <ArrowRightIcon /></>}</button>
      <div className="am-footer-links"><span>Didn’t receive a code?</span><button type="button" className="am-link" onClick={sendCode} disabled={loading || resendSeconds > 0}>{resendSeconds ? `Resend in ${resendSeconds}s` : "Resend code"}</button></div>
    </>}
    {step === "password" && <>
      <p className="am-reset-copy">Create a new password for your account.</p>
      <Field icon={LockClosedIcon} label="New Password" placeholder="Create a strong password" name="resetPassword" value={password} onChange={(e) => setPassword(e.target.value)} isPassword autoComplete="new-password" />
      <StrengthMeter password={password} />
      <Field icon={LockClosedIcon} label="Confirm New Password" placeholder="Confirm new password" name="confirmResetPassword" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} isPassword autoComplete="new-password" />
      <button type="button" className="am-btn am-btn--primary" onClick={savePassword} disabled={loading}>{loading ? <><ArrowPathIcon className="am-spin" /> Updating…</> : <>Reset password <ArrowRightIcon /></>}</button>
    </>}
  </div>;
};

const AuthModal = ({
  open, onClose, onSuccess, currentCustomer, initialMode = "login", allowGuest,
  autoLoginAfterSignup = false, notice = "",
  sendPasswordResetOtp, verifyPasswordResetOtp, resetCustomerPassword,
}) => {
  const dispatch = useDispatch();
  // Kept for backwards compatibility with callers; guest checkout is not controlled by this prop.
  void allowGuest;
  const [authMode, setAuthMode] = useState(() => resolveInitialMode(initialMode));
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showForgotPassword, setShowForgotPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [forcePasswordChange, setForcePasswordChange] = useState(false);
  const [pendingCustomer, setPendingCustomer] = useState(null);
  const [redirecting, setRedirecting] = useState(false);
  const [successRedirect, setSuccessRedirect] = useState({ show: false, title: "", message: "" });
  const [notification, setNotification] = useState({ message: "", type: "success", isVisible: false });
  const [guestRegistration, setGuestRegistration] = useState(false);
  const [signupData, setSignupData] = useState({ customerAccountNumber: "", firstName: "", lastName: "", contactNumber: "", address: "", password: "", accountType: "customer", email: "", accountStatus: "1" });
  const [loginData, setLoginData] = useState({ contactNumber: "", password: "" });
  /* Registration phone verification: a first-time customer must prove the
     contact number is real (a valid Ghana mobile number) by entering an OTP
     sent to it BEFORE the account is created. */
  const [signupStep, setSignupStep] = useState("details"); // "details" | "otp"
  const [signupOtp, setSignupOtp] = useState("");
  const [signupOtpToken, setSignupOtpToken] = useState("");
  const [otpResendSeconds, setOtpResendSeconds] = useState(0);
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);

  const hideNotif = useCallback(() => setNotification((prev) => ({ ...prev, isVisible: false })), []);
  const showNotif = useCallback((message, type = "success") => {
    setNotification({ message: "", type, isVisible: false });
    requestAnimationFrame(() => setNotification({ message, type, isVisible: true }));
  }, []);

  useEffect(() => {
    if (open && authMode === "signup") setSignupData((prev) => ({ ...prev, customerAccountNumber: prev.customerAccountNumber || uuidv4() }));
  }, [open, authMode]);

  // Resend cooldown for the registration OTP.
  useEffect(() => {
    if (otpResendSeconds <= 0) return undefined;
    const timer = setTimeout(() => setOtpResendSeconds((n) => Math.max(0, n - 1)), 1000);
    return () => clearTimeout(timer);
  }, [otpResendSeconds]);
  useEffect(() => {
    const handler = (e) => { if (e.key === "Escape" && open) onClose?.(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [open, onClose]);
  useEffect(() => {
    document.body.style.overflow = open ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [open]);
  useEffect(() => {
    if (open) return;
    hideNotif(); setAuthMode(resolveInitialMode(initialMode)); setShowChangePassword(false); setShowForgotPassword(false);
    setLoading(false); setForcePasswordChange(false); setPendingCustomer(null); setRedirecting(false);
    setSuccessRedirect({ show: false, title: "", message: "" }); setGuestRegistration(false);
    setSignupData({ customerAccountNumber: "", firstName: "", lastName: "", contactNumber: "", address: "", password: "", accountType: "customer", email: "", accountStatus: "1" });
    setLoginData({ contactNumber: "", password: "" });
    setSignupStep("details"); setSignupOtp(""); setSignupOtpToken("");
    setOtpResendSeconds(0); setOtpSending(false); setOtpVerifying(false);
  }, [open, hideNotif, initialMode]);
  useEffect(() => { if (open) setAuthMode(resolveInitialMode(initialMode)); }, [open, initialMode]);
  useEffect(() => { if (!MODES.includes(authMode)) setAuthMode("login"); }, [authMode]);
  useEffect(() => {
    hideNotif(); setShowChangePassword(false); setShowForgotPassword(false); setRedirecting(false);
    setSuccessRedirect({ show: false, title: "", message: "" });
    setSignupStep("details"); setSignupOtp(""); setSignupOtpToken(""); setOtpResendSeconds(0);
  }, [authMode, hideNotif]);

  const validateSignup = () => {
    const { firstName, lastName, contactNumber, password } = signupData;
    const phone = normalizePhone(contactNumber);
    if (!guestRegistration && !firstName.trim()) return showNotif("First name is required.", "error"), false;
    if (!guestRegistration && (isReservedName(firstName) || isReservedName(lastName))) return showNotif("Please enter your real name — placeholder names are not accepted.", "error"), false;
    if (!guestRegistration && !lastName.trim()) return showNotif("Last name is required.", "error"), false;
    if (!phone) return showNotif("Contact number is required.", "error"), false;
    // A first-time registration must carry a CORRECT Ghana mobile number —
    // it is the number the verification OTP is sent to.
    if (!normalizeGhanaMsisdn(contactNumber)) {
      return showNotif("Enter a valid Ghana mobile number, e.g. 024 123 4567.", "error"), false;
    }
    if (!isStrongPassword(password)) return showNotif("Password doesn't meet requirements.", "error"), false;
    return true;
  };

  /** Local (0…) form of the signup number — what the backend stores. */
  const signupLocalNumber = (() => {
    const msisdn = normalizeGhanaMsisdn(signupData.contactNumber);
    return msisdn ? `0${msisdn.slice(3)}` : normalizePhone(signupData.contactNumber);
  })();

  const messageOf = (err, fallback) =>
    typeof err === "object" ? err?.message || err?.ResponseMessage || fallback : err || fallback;

  /**
   * STEP 1 of registration: validate the details, then send an OTP to the
   * contact number. No account is created until the number is verified.
   */
  const sendRegistrationOtp = async () => {
    if (!validateSignup()) return;
    const msisdn = normalizeGhanaMsisdn(signupData.contactNumber);
    if (!msisdn) return showNotif("Enter a valid Ghana mobile number, e.g. 024 123 4567.", "error");
    setOtpSending(true);
    try {
      const send =
        sendPasswordResetOtp ||
        ((payload) => dispatch(sendCustomerPasswordResetOtp({ msisdn: payload.msisdn })).unwrap());
      const result = await send({ contactNumber: signupLocalNumber, msisdn });
      const token = result?.otpToken || result?.data?.otpToken;
      if (!token) throw new Error("OTP send response did not include otpToken.");
      setSignupOtpToken(token);
      setSignupOtp("");
      setSignupStep("otp");
      setOtpResendSeconds(Number(result?.resendCooldownSeconds) || 45);
      showNotif(
        result?.message || `Verification code sent to ${signupLocalNumber}. Check your phone.`,
        "success"
      );
    } catch (err) {
      showNotif(messageOf(err, "Could not send the verification code."), "error");
    } finally {
      setOtpSending(false);
    }
  };

  const validateLogin = () => {
    const phone = normalizePhone(loginData.contactNumber);
    if (!phone) return showNotif("Contact number is required.", "error"), false;
    if (phone.length !== 10) return showNotif("Contact number must be 10 digits.", "error"), false;
    if (!loginData.password) return showNotif("Password is required.", "error"), false;
    return true;
  };

  /** STEP 3 (after verify): create the account — unchanged backend flow. */
  const performRegistration = async () => {
    setLoading(true);
    try {
      dispatch(logoutCustomer());
      const payload = {
        ...signupData,
        customerAccountNumber: signupData.customerAccountNumber || uuidv4(),
        firstName: guestRegistration ? "Guest" : signupData.firstName.trim(),
        lastName: guestRegistration ? signupLocalNumber.slice(-4) : signupData.lastName.trim(),
        address: guestRegistration ? "N/A" : signupData.address.trim(),
        email: signupData.email.trim(),
        // The verified local-format number is what the backend stores.
        contactNumber: signupLocalNumber,
      };
      const result = await dispatch(createCustomer(payload)).unwrap();
      if (result?.ResponseCode === "2") {
        showNotif(`${result.ResponseMessage || "Account already exists."} Please sign in.`, "error");
        setLoginData((prev) => ({ ...prev, contactNumber: payload.contactNumber }));
        setTimeout(() => setAuthMode("login"), 1500);
        return;
      }
      if (result?.ResponseCode && result.ResponseCode !== "1") throw new Error(result.ResponseMessage || "Registration failed.");
      if (autoLoginAfterSignup) {
        try {
          const loginResult = await dispatch(loginCustomer({ contactNumber: payload.contactNumber, password: payload.password })).unwrap();
          if (loginResult?.requiresPasswordChange || loginResult?.loginStatus === false) { setPendingCustomer(loginResult); setForcePasswordChange(true); return; }
          if (!loginResult?.accessToken || !loginResult?.contactNumber) throw new Error("Login session is incomplete.");
          dispatch(setCurrentCustomer(loginResult));
          showNotif("Account created. Continuing…", "success");
          setTimeout(() => onSuccess ? onSuccess(loginResult) : onClose?.(), 700);
          return;
        } catch {
          setLoginData({ contactNumber: payload.contactNumber, password: payload.password });
          setAuthMode("login"); showNotif("Account created. Please sign in to continue.", "success"); return;
        }
      }
      setLoginData({ contactNumber: payload.contactNumber, password: payload.password });
      setSuccessRedirect({ show: true, title: "Account created!", message: "Redirecting to sign in…" });
      setTimeout(() => { setSuccessRedirect({ show: false, title: "", message: "" }); setAuthMode("login"); showNotif("Registration complete. Please sign in.", "success"); }, 1800);
    } catch (err) { showNotif(typeof err === "object" ? err?.message || "Registration failed." : err || "Registration failed.", "error"); }
    finally { setLoading(false); }
  };

  /**
   * STEP 2: verify the OTP sent to the contact number; only a verified
   * number may proceed to account creation.
   */
  const verifyRegistrationOtp = async () => {
    const msisdn = normalizeGhanaMsisdn(signupData.contactNumber);
    if (!msisdn) return showNotif("Enter a valid Ghana mobile number, e.g. 024 123 4567.", "error");
    if (!/^\d{6}$/.test(signupOtp.trim())) return showNotif("Enter the 6-digit verification code.", "error");
    if (!signupOtpToken) return showNotif("Request a new verification code first.", "error");
    setOtpVerifying(true);
    try {
      const verify =
        verifyPasswordResetOtp ||
        ((payload) =>
          dispatch(
            verifyCustomerPasswordResetOtp({
              msisdn: payload.msisdn,
              code: payload.code,
              otpToken: payload.otpToken,
            })
          ).unwrap());
      const result = await verify({
        msisdn,
        code: signupOtp.trim(),
        otp: signupOtp.trim(),
        otpToken: signupOtpToken,
      });
      if (result?.verified !== true && result?.data?.verified !== true) {
        throw new Error(result?.message || "The code was not verified.");
      }
      await performRegistration();
    } catch (err) {
      showNotif(messageOf(err, "The code is invalid or expired."), "error");
    } finally {
      setOtpVerifying(false);
    }
  };

  const handleLogin = async () => {
    if (!validateLogin()) return;
    setLoading(true);
    try {
      const result = await dispatch(loginCustomer({ contactNumber: normalizePhone(loginData.contactNumber), password: loginData.password })).unwrap();
      if (result?.requiresPasswordChange || result?.loginStatus === false) { setPendingCustomer(result); setForcePasswordChange(true); return; }
      if (!result?.accessToken || !result?.contactNumber) return showNotif("Login succeeded but customer session is incomplete.", "error");
      dispatch(setCurrentCustomer(result)); showNotif("Welcome back!", "success");
      setTimeout(() => onSuccess ? onSuccess(result) : onClose?.(), 800);
    } catch (err) {
      const message = typeof err === "object" ? err?.message || "Login failed." : err || "Login failed.";
      if (typeof err === "object" && err?.isAccountNotFound === true) {
        setRedirecting(true); showNotif("No account found. Redirecting to register…", "error");
        setSignupData((prev) => ({ ...prev, contactNumber: loginData.contactNumber, customerAccountNumber: uuidv4() }));
        setTimeout(() => { setRedirecting(false); setAuthMode("signup"); }, 1500); return;
      }
      showNotif(message, "error");
    } finally { setLoading(false); }
  };

  const handleKey = (e) => {
    if (e.key !== "Enter" || loading || showForgotPassword || showChangePassword) return;
    if (authMode === "login") handleLogin();
    else if (authMode === "signup") {
      if (signupStep === "otp") verifyRegistrationOtp();
      else sendRegistrationOtp();
    }
  };
  if (!open) return null;

  const tabs = [{ key: "login", label: "Sign In", Icon: User }, { key: "signup", label: "Register", Icon: UserPlus }];
  const headings = {
    login: { title: showForgotPassword ? "Reset your password" : "Welcome back", sub: showForgotPassword ? "Verify your contact number to continue" : "Sign in to continue shopping" },
    signup: { title: "Create your account", sub: notice ? "Register before placing your order" : "Join Franko Trading today" },
  };
  const activeIndex = authMode === "signup" ? 1 : 0;

  return <>
    <style>{STYLES}</style>
    <Notification {...notification} onClose={hideNotif} />
    {forcePasswordChange && pendingCustomer && <ForceChangePasswordModal customer={pendingCustomer} onSuccess={(updated) => {
      setForcePasswordChange(false); setPendingCustomer(null); showNotif("Password updated! You're now signed in.", "success");
      setTimeout(() => onSuccess ? onSuccess(updated || pendingCustomer) : onClose?.(), 900);
    }} />}
    <div className="am-overlay" onClick={onClose}>
      <div className="am-backdrop" />
      <div className="am-modal" role="dialog" aria-modal="true" aria-label={headings[authMode].title} onClick={(e) => e.stopPropagation()} onKeyDown={handleKey}>
        <div className="am-drag-handle"><span /></div>
        <button className="am-close" onClick={onClose} aria-label="Close"><XMarkIcon /></button>
        <header className="am-header"><img loading="lazy" decoding="async" src={logo} alt="Franko" width={220} height={153} className="am-logo" /><h2 className="am-heading">{headings[authMode].title}</h2><p className="am-subheading">{headings[authMode].sub}</p></header>
        {notice && <div className="am-notice">{notice}</div>}
        <nav className="am-tabs" role="tablist" aria-label="Authentication mode">
          <span className="am-tabs__indicator" style={{ transform: `translateX(${activeIndex * 100}%)` }} aria-hidden="true" />
          {tabs.map(({ key, label, Icon }) => <button key={key} type="button" role="tab" aria-selected={authMode === key} onClick={() => setAuthMode(key)} className={`am-tab ${authMode === key ? "am-tab--active" : ""}`}><Icon className="am-tab__icon" /><span className="am-tab__label">{label}</span></button>)}
        </nav>
        <div className="am-content"><div className="am-content__inner">
          <SuccessRedirectBanner {...successRedirect} isVisible={successRedirect.show} />
          {redirecting && <div className="am-banner am-banner--warning"><ExclamationTriangleIcon className="am-banner__icon" /><div className="am-banner__text"><p className="am-banner__title">Account not found</p><p className="am-banner__sub">Redirecting to register…</p></div><ArrowPathIcon className="am-spin am-banner__spin" /></div>}
          {showChangePassword ? <><button className="am-back" onClick={() => setShowChangePassword(false)}>← Back to Sign In</button><ChangePasswordPanel customer={currentCustomer} showNotification={showNotif} onClose={() => { setShowChangePassword(false); onClose?.(); }} /></> : authMode === "login" ? (showForgotPassword ? <ForgotPasswordFlow
            initialContactNumber={loginData.contactNumber}
            sendPasswordResetOtp={sendPasswordResetOtp || ((payload) => dispatch(sendCustomerPasswordResetOtp({ msisdn: payload.msisdn })).unwrap())}
            verifyPasswordResetOtp={verifyPasswordResetOtp || ((payload) => dispatch(verifyCustomerPasswordResetOtp({ msisdn: payload.msisdn, code: payload.code, otpToken: payload.otpToken })).unwrap())}
            resetCustomerPassword={resetCustomerPassword || ((payload) => dispatch(resetPassword({
              contactNumber: payload.contactNumber,
              newPassword: payload.newPassword,
            })).unwrap())}
            showNotification={showNotif} onBack={() => setShowForgotPassword(false)}
            onComplete={(contactNumber) => { setLoginData({ contactNumber, password: "" }); setShowForgotPassword(false); showNotif("Password reset successfully. Please sign in.", "success"); }}
          /> : <div className="am-form-fields">
            <Field icon={PhoneIcon} label="Phone Number" placeholder="Enter 10-digit number" name="contactNumber" inputMode="numeric" maxLength={15} autoComplete="tel" value={loginData.contactNumber} onChange={(e) => setLoginData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} />
            <Field icon={LockClosedIcon} label="Password" placeholder="Enter your password" name="password" value={loginData.password} autoComplete="current-password" onChange={(e) => setLoginData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} isPassword />
            <div className="am-forgot-row"><button type="button" className="am-link" onClick={() => setShowForgotPassword(true)}>Forgot password?</button></div>
            <button className="am-btn am-btn--primary" onClick={handleLogin} disabled={loading || redirecting}>{loading ? <><ArrowPathIcon className="am-spin" /> Signing in…</> : <>Sign In <ArrowRightIcon /></>}</button>
            <div className="am-footer-links"><span>Don't have an account?</span><button className="am-link" onClick={() => setAuthMode("signup")}>Register</button></div>
            {currentCustomer && <><div className="am-divider"><span /><span className="am-divider__text">Settings</span><span /></div><button className="am-link-btn" onClick={() => setShowChangePassword(true)}><ShieldCheckIcon /> Change Password</button></>}
          </div>) : signupStep === "otp" ? (
            <div className="am-form-fields">
              <button type="button" className="am-back" onClick={() => { setSignupStep("details"); setSignupOtp(""); }}>← Back to details</button>
              <p className="am-reset-copy">
                Enter the 6-digit verification code sent to <strong>{signupLocalNumber}</strong> to
                verify your contact number before your account is created.
              </p>
              <Field
                icon={ShieldCheckIcon}
                label="Verification Code"
                placeholder="Enter 6-digit code"
                name="signupOtp"
                inputMode="numeric"
                maxLength={6}
                autoComplete="one-time-code"
                value={signupOtp}
                onChange={(e) => setSignupOtp(e.target.value.replace(/\D/g, ""))}
              />
              <button
                type="button"
                className="am-btn am-btn--primary"
                onClick={verifyRegistrationOtp}
                disabled={otpVerifying || loading}
              >
                {otpVerifying || loading ? (
                  <><ArrowPathIcon className="am-spin" /> Verifying…</>
                ) : (
                  <>Verify &amp; Create Account <ArrowRightIcon /></>
                )}
              </button>
              <div className="am-footer-links">
                <span>Didn’t receive a code?</span>
                <button
                  type="button"
                  className="am-link"
                  onClick={sendRegistrationOtp}
                  disabled={otpSending || otpResendSeconds > 0}
                >
                  {otpSending ? "Sending…" : otpResendSeconds ? `Resend in ${otpResendSeconds}s` : "Resend code"}
                </button>
              </div>
            </div>
          ) : <div className="am-form-fields">
            <label className="am-guest-toggle"><input type="checkbox" checked={guestRegistration} onChange={(e) => setGuestRegistration(e.target.checked)} /> Register as guest (phone and password only)</label>
            {!guestRegistration && <div className="am-field-row"><Field icon={UserIcon} label="First Name" placeholder="First name" name="firstName" autoComplete="given-name" value={signupData.firstName} onChange={(e) => setSignupData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} /><Field icon={UserIcon} label="Last Name" placeholder="Last name" name="lastName" autoComplete="family-name" value={signupData.lastName} onChange={(e) => setSignupData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} /></div>}
            <Field icon={PhoneIcon} label="Phone Number" placeholder="10-digit number" name="contactNumber" inputMode="numeric" maxLength={15} autoComplete="tel" value={signupData.contactNumber} onChange={(e) => setSignupData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} />
            {!guestRegistration && <><Field icon={EnvelopeIcon} type="email" label="Email (optional)" placeholder="your@email.com" name="email" autoComplete="email" value={signupData.email} onChange={(e) => setSignupData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} /><Field icon={HomeIcon} label="Address" placeholder="Your address" name="address" autoComplete="street-address" value={signupData.address} onChange={(e) => setSignupData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} /></>}
            <Field icon={LockClosedIcon} label="Password" placeholder="Create a strong password" name="password" autoComplete="new-password" value={signupData.password} onChange={(e) => setSignupData((prev) => ({ ...prev, [e.target.name]: e.target.value }))} isPassword />
            <StrengthMeter password={signupData.password} />
            <button className="am-btn am-btn--primary" onClick={sendRegistrationOtp} disabled={loading || otpSending || successRedirect.show}>{otpSending ? <><ArrowPathIcon className="am-spin" /> Sending code…</> : <>Create Account <ArrowRightIcon /></>}</button>
            
            <div className="am-footer-links"><span>Already have an account?</span><button className="am-link" onClick={() => setAuthMode("login")}>Sign in</button></div>
          </div>}
        </div></div>
      </div>
    </div>
  </>;
};

export default AuthModal;

const STYLES = `
:root{--am-primary:#006738;--am-primary-hover:#007A41;--am-accent:#00A057;--am-accent-light:#DAFEEE;--am-danger:#BF1E30;--am-text:#111827;--am-text-secondary:#6b7280;--am-text-tertiary:#9ca3af;--am-bg:#fff;--am-bg-secondary:#f9fafb;--am-border:#e5e7eb;--am-radius:4px;--am-radius-sm:4px;--am-font:'Plus Jakarta Sans',sans-serif;--am-transition:200ms cubic-bezier(.4,0,.2,1)}
.am-overlay{position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:20px;font-family:var(--am-font)}.am-backdrop{position:absolute;inset:0;background:#0008;backdrop-filter:blur(8px)}.am-modal{position:relative;z-index:1;background:#fff;border-radius:4px;width:100%;max-width:510px;max-height:92vh;overflow:auto;box-shadow:0 20px 60px #0003;animation:amUp .25s ease}.am-modal::-webkit-scrollbar{width:3px}.am-modal::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:9px}@keyframes amUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:none}}.am-drag-handle{display:none;justify-content:center;padding:10px}.am-drag-handle span{width:36px;height:4px;background:#d1d5db;border-radius:9px}.am-close{position:absolute;right:16px;top:16px;z-index:2;width:34px;height:34px;display:grid;place-items:center;border:1px solid var(--am-border);border-radius:4px;background:#fff;color:var(--am-text-secondary);cursor:pointer}.am-close svg{width:17px}.am-header{text-align:center;padding:28px 28px 0}.am-logo{height:36px;object-fit:contain;margin-bottom:14px}.am-heading{font-size:22px;font-weight:800;margin:0 0 4px;color:var(--am-text)}.am-subheading{font-size:14px;color:var(--am-text-secondary);margin:0;line-height:1.45}.am-notice{margin:16px 28px 0;padding:10px 12px;background:#EFFEF7;border:1px solid #B8FADC;border-radius:4px;color:#006738;font-size:12px}.am-tabs{position:relative;display:grid;grid-template-columns:1fr 1fr;margin:20px 28px 0;padding:4px;gap:2px;background:var(--am-bg-secondary);border:1px solid var(--am-border);border-radius:4px;isolation:isolate}.am-tabs__indicator{position:absolute;top:4px;bottom:4px;left:4px;width:calc(50% - 4px);background:white;border-radius:4px;box-shadow:0 1px 4px #0002;transition:transform .25s;z-index:-1}.am-tab{display:flex;align-items:center;justify-content:center;gap:7px;padding:11px 8px;border:0;background:transparent;border-radius:4px;color:var(--am-text-tertiary);font-weight:700;cursor:pointer}.am-tab--active{color:var(--am-primary)}.am-tab__icon{width:16px;height:16px}.am-content{padding:20px 28px 28px}.am-content__inner{animation:amIn .2s ease}@keyframes amIn{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}.am-form-fields{display:flex;flex-direction:column;gap:14px}.am-field-row{display:grid;grid-template-columns:1fr 1fr;gap:12px}.am-field{display:flex;flex-direction:column;gap:5px}.am-field__label{font-size:12px;font-weight:600;color:var(--am-text-secondary);padding-left:2px}.am-field__inner{height:48px;display:flex;align-items:center;border:1.5px solid var(--am-border);border-radius:4px;overflow:hidden;background:white;transition: color var(--am-transition), background-color var(--am-transition), border-color var(--am-transition), box-shadow var(--am-transition), opacity var(--am-transition), transform var(--am-transition)}.am-field--focused .am-field__inner{border-color:var(--am-accent);box-shadow:0 0 0 3px #00A0571a}.am-field__icon{width:44px;min-width:44px;display:grid;place-items:center;color:var(--am-text-tertiary)}.am-field__icon svg,.am-field__toggle svg{width:18px;height:18px}.am-field__input{height:100%;min-width:0;flex:1;border:0;outline:0;background:transparent;color:var(--am-text);font:14px var(--am-font);padding-right:12px}.am-field__input::placeholder{color:var(--am-text-tertiary)}.am-field__toggle{height:100%;width:42px;display:grid;place-items:center;border:0;background:none;color:var(--am-text-tertiary);cursor:pointer}.am-strength{padding:2px 0 4px}.am-strength__header{display:flex;align-items:center;gap:10px;margin-bottom:8px}.am-strength__bars{display:flex;gap:3px;flex:1}.am-strength__bar{height:4px;flex:1;border-radius:9px}.am-strength__label{font-size:11px;font-weight:700}.am-strength__rules{display:flex;flex-wrap:wrap;gap:6px 12px}.am-strength__rule{display:flex;align-items:center;gap:5px;font-size:11px;color:var(--am-text-tertiary)}.am-strength__rule--ok{color:var(--am-text)}.am-strength__check{width:14px;height:14px;border:1px solid #d1d5db;border-radius:50%;display:grid;place-items:center;font-size:10px;color:white}.am-btn{width:100%;height:48px;display:flex;align-items:center;justify-content:center;gap:8px;border:0;border-radius:4px;font:700 14px var(--am-font);cursor:pointer;margin-top:2px;transition: color var(--am-transition), background-color var(--am-transition), border-color var(--am-transition), box-shadow var(--am-transition), opacity var(--am-transition), transform var(--am-transition)}.am-btn svg{width:18px;height:18px}.am-btn--primary{color:white;background:linear-gradient(135deg,#006738,#007A41);box-shadow:0 2px 8px #0067384d}.am-btn--primary:hover:not(:disabled){transform:translateY(-1px);box-shadow:0 4px 14px #00673866}.am-btn--primary:disabled{opacity:.6;cursor:not-allowed}.am-footer-links{display:flex;align-items:center;justify-content:center;gap:6px;flex-wrap:wrap;font-size:13px;color:var(--am-text-secondary)}.am-link{padding:0;border:0;background:none;color:var(--am-primary);font:700 13px var(--am-font);cursor:pointer}.am-link:hover{text-decoration:underline}.am-link:disabled{opacity:.55;cursor:not-allowed}.am-forgot-row{display:flex;justify-content:flex-end;margin-top:-7px}.am-reset-copy{margin:0;color:var(--am-text-secondary);font-size:13px;line-height:1.5}.am-back{align-self:flex-start;padding:0;margin:0 0 2px;border:0;background:none;color:var(--am-text-secondary);font:500 13px var(--am-font);cursor:pointer}.am-back:hover{color:var(--am-primary)}.am-guest-toggle{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--am-text-secondary)}.am-link-btn{width:100%;display:flex;align-items:center;justify-content:center;gap:7px;padding:10px;border:1px dashed var(--am-border);border-radius:4px;background:none;color:var(--am-text-secondary);cursor:pointer}.am-link-btn svg{width:16px}.am-divider{display:flex;align-items:center;gap:12px;margin:4px 0}.am-divider>span:first-child,.am-divider>span:last-child{height:1px;flex:1;background:var(--am-border)}.am-divider__text{font-size:10px;color:var(--am-text-tertiary);text-transform:uppercase}.am-cp{display:flex;flex-direction:column;gap:16px}.am-cp__header{display:flex;align-items:center;gap:14px;padding:14px;background:var(--am-accent-light);border:1px solid #B8FADC;border-radius:4px}.am-cp__icon-wrap{width:40px;height:40px;display:grid;place-items:center;border-radius:4px;background:white}.am-cp__icon-wrap svg{width:20px;color:var(--am-primary)}.am-cp__title,.am-cp__sub{margin:0}.am-cp__title{font-weight:700;color:var(--am-primary)}.am-cp__sub{font-size:12px;color:#007A41}.am-banner{display:flex;align-items:center;gap:12px;padding:14px;margin-bottom:8px;border-radius:4px}.am-banner--success{background:var(--am-accent-light);border:1px solid #B8FADC;color:var(--am-primary)}.am-banner--warning{background:#fffbeb;border:1px solid #fde68a;color:#92400e}.am-banner__icon{width:22px}.am-banner__text{flex:1}.am-banner__title,.am-banner__sub{margin:0}.am-banner__title{font-weight:700;font-size:13px}.am-banner__sub{font-size:12px}.am-spin{width:18px;height:18px;animation:amSpin .7s linear infinite}@keyframes amSpin{to{transform:rotate(360deg)}}.am-toast-wrap{position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:10080;width:calc(100% - 32px);max-width:420px}.am-toast{display:flex;align-items:center;gap:10px;padding:14px 16px;border-radius:4px;box-shadow:0 12px 40px #0003;color:white;font-family:var(--am-font)}.am-toast--ok{background:linear-gradient(135deg,#006738,#007A41)}.am-toast--err{background:linear-gradient(135deg,#BF1E30,#A51A28)}.am-toast__svg{width:20px;height:20px}.am-toast__msg{flex:1;font-size:13px;line-height:1.4}.am-toast__close{width:26px;height:26px;display:grid;place-items:center;border:0;border-radius:4px;background:#ffffff26;color:white;cursor:pointer}.am-toast__close svg{width:15px}.am-force-overlay{position:fixed;inset:0;z-index:10070;display:flex;align-items:center;justify-content:center;padding:20px}.am-force-backdrop{position:absolute;inset:0;background:#0009;backdrop-filter:blur(8px)}.am-force-card{position:relative;z-index:1;width:100%;max-width:420px;max-height:92vh;overflow:auto;background:white;border-radius:4px;box-shadow:0 40px 100px #0005;font-family:var(--am-font)}.am-force-strip{height:4px;background:linear-gradient(90deg,#006738,#00A057,#006738)}.am-force-header{text-align:center;padding:24px 24px 16px}.am-force-shield{width:54px;height:54px;margin:0 auto 14px;display:grid;place-items:center;border:1px solid #B8FADC;border-radius:4px;background:#DAFEEE}.am-force-shield svg{width:28px;color:#006738}.am-force-title{margin:0 0 6px;font-size:20px}.am-force-desc{margin:0;color:var(--am-text-secondary);font-size:13px}.am-force-body{display:flex;flex-direction:column;gap:14px;padding:0 24px 24px}.am-force-error{padding:12px;border:1px solid #FFC9CF;border-radius:4px;background:#FEF2F3;color:#BF1E30;font-size:13px}.am-force-done{display:flex;flex-direction:column;align-items:center;gap:12px;padding:30px}.am-force-done__icon{width:54px;color:#00A057}.am-force-done p{font-weight:700}
@media(max-width:640px){.am-overlay{align-items:flex-end;padding:0}.am-modal{max-width:100%;max-height:96vh;border-radius:20px 20px 0 0}.am-drag-handle{display:flex}.am-header{padding:8px 20px 0}.am-logo{height:32px}.am-tabs{margin:16px 20px 0}.am-content{padding:16px 20px 30px}.am-field-row{grid-template-columns:1fr}.am-toast-wrap{top:auto;bottom:18px}.am-force-overlay{align-items:flex-end;padding:0}.am-force-card{max-width:100%;max-height:96vh;border-radius:20px 20px 0 0}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
`;
