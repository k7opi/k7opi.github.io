import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import {
  ApiError,
  getErrorField,
  getErrorMessage,
  getMailCode,
  registerPost,
} from '../api/client';
import { Spinner } from '../components/Feedback';
import { useAuth } from '../contexts/AuthContext';
import { navigate } from '../router';
import { parseWaitSeconds } from '../utils/format';

type FieldName = 'username' | 'mail' | 'code' | 'password' | 'confirmPassword';
type FieldErrors = Partial<Record<FieldName, string>>;

const FIELD_ORDER: FieldName[] = ['username', 'mail', 'code', 'password', 'confirmPassword'];

function validateUsername(value: string): string | null {
  const text = value.trim();
  if (!text) return '请输入用户名';
  if (text.length < 5 || text.length > 18) return '用户名长度应为 5-18 个字符';
  if (!/^[A-Za-z0-9_]+$/.test(text)) return '用户名只能包含数字、英文字母和下划线';
  return null;
}

function validateMail(value: string): string | null {
  const text = value.trim();
  if (!text) return '请输入邮箱';
  if (!/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,63}$/.test(text)) return '邮箱格式错误';
  return null;
}

function validateCode(value: string): string | null {
  const text = value.trim();
  if (!text) return '请输入邮箱验证码';
  if (!/^\d{6}$/.test(text)) return '邮箱验证码应为 6 位数字';
  return null;
}

function validatePassword(value: string): string | null {
  if (!value) return '请输入密码';
  if (value.length < 8 || value.length > 64) return '密码长度应为 8-64 位';
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return '密码需同时包含字母和数字';
  return null;
}

function validateConfirmPassword(value: string, password: string): string | null {
  if (!value) return '请再次输入密码';
  if (value !== password) return '两次输入的密码不一致';
  return null;
}

export function RegisterPage() {
  const { openLogin } = useAuth();

  const [username, setUsername] = useState('');
  const [mail, setMail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [submitCooldown, setSubmitCooldown] = useState(0);
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [registeredName, setRegisteredName] = useState<string | null>(null);

  const inputsRef = useRef<Partial<Record<FieldName, HTMLInputElement | null>>>({});
  const sendingRef = useRef(false);
  const submittingRef = useRef(false);

  const focusField = (field: FieldName) => {
    inputsRef.current[field]?.focus();
  };

  const clearFieldError = (field: FieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  useEffect(() => {
    if (submitCooldown <= 0) return;
    const timer = window.setTimeout(
      () => setSubmitCooldown((value) => Math.max(0, value - 1)),
      1000,
    );
    return () => window.clearTimeout(timer);
  }, [submitCooldown]);

  const goLogin = () => {
    navigate('/');
    openLogin();
  };

  const handleSendCode = async () => {
    if (sendingRef.current || cooldown > 0) return;

    const mailError = validateMail(mail);
    if (mailError) {
      setFieldErrors((prev) => ({ ...prev, mail: mailError }));
      focusField('mail');
      return;
    }

    clearFieldError('mail');
    setBanner(null);
    sendingRef.current = true;
    setSending(true);

    try {
      const result = await getMailCode(mail.trim());
      const sentTo = (result.mail || mail).trim().toLowerCase();
      setCodeSentTo(sentTo);
      clearFieldError('code');
      setCooldown(60);
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 4001) {
          const field = getErrorField(error);
          if (field === 'mail') {
            setFieldErrors((prev) => ({ ...prev, mail: error.message }));
            focusField('mail');
          } else {
            setBanner(error.message);
          }
        } else if (error.code === 4090) {
          setFieldErrors((prev) => ({ ...prev, mail: error.message || '该邮箱已注册' }));
          focusField('mail');
        } else {
          setBanner(error.message || '验证码发送失败');
          if (error.code === 4029) {
            const wait = parseWaitSeconds(error.message);
            if (wait > 0) setCooldown(Math.min(wait, 3600));
          }
        }
      } else {
        setBanner(getErrorMessage(error, '验证码发送失败'));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || submitCooldown > 0) return;

    const nextErrors: FieldErrors = {};

    const usernameError = validateUsername(username);
    if (usernameError) nextErrors.username = usernameError;

    const mailError = validateMail(mail);
    if (mailError) {
      nextErrors.mail = mailError;
      const codeError = validateCode(code);
      if (codeError) nextErrors.code = codeError;
    } else if (!codeSentTo) {
      nextErrors.code = '请先获取邮箱验证码';
    } else if (codeSentTo !== mail.trim().toLowerCase()) {
      nextErrors.code = '邮箱已变更，请重新获取验证码';
    } else {
      const codeError = validateCode(code);
      if (codeError) nextErrors.code = codeError;
    }

    const passwordError = validatePassword(password);
    if (passwordError) nextErrors.password = passwordError;

    const confirmError = validateConfirmPassword(confirmPassword, password);
    if (confirmError) nextErrors.confirmPassword = confirmError;

    const firstError = FIELD_ORDER.find((field) => nextErrors[field]);
    if (firstError) {
      setFieldErrors(nextErrors);
      setBanner(null);
      focusField(firstError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFieldErrors({});
    setBanner(null);

    try {
      const result = await registerPost({
        username: username.trim(),
        password,
        mail: mail.trim(),
        code: code.trim(),
      });
      setRegisteredName(result.username || username.trim());
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === 4001) {
          const field = getErrorField(error);
          if (
            field === 'username' ||
            field === 'mail' ||
            field === 'code' ||
            field === 'password'
          ) {
            setFieldErrors({ [field]: error.message });
            focusField(field);
          } else {
            setBanner(error.message);
          }
        } else {
          setBanner(error.message || '注册失败');
          if (error.code === 4029) {
            const wait = parseWaitSeconds(error.message);
            setSubmitCooldown(Math.min(Math.max(wait, 5), 3600));
          }
        }
      } else {
        setBanner(getErrorMessage(error, '注册失败'));
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (registeredName) {
    return (
      <div className="register-page">
        <div className="panel register-card register-card--success">
          <CheckCircle2 size={28} className="register-success__icon" aria-hidden="true" />
          <h1>注册成功</h1>
          <p className="register-success__account">{registeredName}</p>
          <button type="button" className="btn btn--primary btn--lg register-submit" onClick={goLogin}>
            去登录
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="register-page">
      <div className="register-top">
        <h1>注册</h1>
        <button type="button" className="register-switch" onClick={goLogin}>
          已有账号，登录
        </button>
      </div>

      <form className="panel register-card" onSubmit={handleSubmit} noValidate>
        {banner ? (
          <div className="form-banner" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{banner}</span>
          </div>
        ) : null}

        <div className={`field ${fieldErrors.username ? 'has-error' : ''}`.trim()}>
          <label htmlFor="reg-username">用户名</label>
          <div className="field__control">
            <UserRound size={16} aria-hidden="true" />
            <input
              ref={(el) => {
                inputsRef.current.username = el;
              }}
              id="reg-username"
              name="username"
              type="text"
              value={username}
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="5-18 位字母、数字或下划线"
              aria-invalid={!!fieldErrors.username}
              onChange={(event) => {
                setUsername(event.target.value);
                clearFieldError('username');
              }}
            />
          </div>
          {fieldErrors.username ? <p className="field__error">{fieldErrors.username}</p> : null}
        </div>

        <div className={`field ${fieldErrors.mail ? 'has-error' : ''}`.trim()}>
          <label htmlFor="reg-mail">邮箱</label>
          <div className="field__control">
            <Mail size={16} aria-hidden="true" />
            <input
              ref={(el) => {
                inputsRef.current.mail = el;
              }}
              id="reg-mail"
              name="mail"
              type="email"
              value={mail}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="请输入邮箱"
              aria-invalid={!!fieldErrors.mail}
              onChange={(event) => {
                setMail(event.target.value);
                clearFieldError('mail');
              }}
            />
          </div>
          {fieldErrors.mail ? <p className="field__error">{fieldErrors.mail}</p> : null}
        </div>

        <div className={`field ${fieldErrors.code ? 'has-error' : ''}`.trim()}>
          <label htmlFor="reg-code">邮箱验证码</label>
          <div className="captcha-row">
            <div className="field__control">
              <ShieldCheck size={16} aria-hidden="true" />
              <input
                ref={(el) => {
                  inputsRef.current.code = el;
                }}
                id="reg-code"
                name="code"
                type="text"
                inputMode="numeric"
                value={code}
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="6 位数字"
                aria-invalid={!!fieldErrors.code}
                onChange={(event) => {
                  setCode(event.target.value.replace(/\D/g, '').slice(0, 6));
                  clearFieldError('code');
                }}
              />
            </div>
            <button
              type="button"
              className="btn btn--soft register-code-btn"
              onClick={() => void handleSendCode()}
              disabled={sending || cooldown > 0}
            >
              {sending ? (
                <Spinner size={15} />
              ) : cooldown > 0 ? (
                `${cooldown} 秒后重发`
              ) : (
                '获取验证码'
              )}
            </button>
          </div>
          {fieldErrors.code ? <p className="field__error">{fieldErrors.code}</p> : null}
        </div>

        <div className={`field ${fieldErrors.password ? 'has-error' : ''}`.trim()}>
          <label htmlFor="reg-password">密码</label>
          <div className="field__control">
            <LockKeyhole size={16} aria-hidden="true" />
            <input
              ref={(el) => {
                inputsRef.current.password = el;
              }}
              id="reg-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              autoComplete="new-password"
              placeholder="8-64 位，含字母与数字"
              aria-invalid={!!fieldErrors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                clearFieldError('password');
              }}
            />
            <button
              type="button"
              className="field__toggle"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? '隐藏密码' : '显示密码'}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {fieldErrors.password ? <p className="field__error">{fieldErrors.password}</p> : null}
        </div>

        <div className={`field ${fieldErrors.confirmPassword ? 'has-error' : ''}`.trim()}>
          <label htmlFor="reg-confirm">确认密码</label>
          <div className="field__control">
            <LockKeyhole size={16} aria-hidden="true" />
            <input
              ref={(el) => {
                inputsRef.current.confirmPassword = el;
              }}
              id="reg-confirm"
              name="confirmPassword"
              type={showPassword ? 'text' : 'password'}
              value={confirmPassword}
              autoComplete="new-password"
              placeholder="再次输入密码"
              aria-invalid={!!fieldErrors.confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                clearFieldError('confirmPassword');
              }}
            />
          </div>
          {fieldErrors.confirmPassword ? (
            <p className="field__error">{fieldErrors.confirmPassword}</p>
          ) : null}
        </div>

        <button
          type="submit"
          className="btn btn--primary btn--lg register-submit"
          disabled={submitting || submitCooldown > 0}
        >
          {submitting ? (
            <>
              <Spinner size={16} />
              正在注册
            </>
          ) : submitCooldown > 0 ? (
            `请 ${submitCooldown} 秒后重试`
          ) : (
            '注册'
          )}
        </button>
      </form>
    </div>
  );
}
