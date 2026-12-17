import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  Eye,
  EyeOff,
  LockKeyhole,
  RefreshCw,
  ShieldCheck,
  UserRound,
  X,
} from 'lucide-react';
import {
  ApiError,
  fetchCaptchaImage,
  getCaptchaToken,
  getErrorField,
  getErrorMessage,
  loginPost,
} from '../api/client';
import { useAuth } from '../contexts/AuthContext';
import { navigate } from '../router';
import { parseWaitSeconds } from '../utils/format';
import { Spinner } from './Feedback';

type FieldName = 'username' | 'password' | 'captcha';
type FieldErrors = Partial<Record<FieldName, string>>;

export function LoginModal() {
  const { closeLogin, completeLogin } = useAuth();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [captcha, setCaptcha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [banner, setBanner] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [captchaLoading, setCaptchaLoading] = useState(true);
  const [captchaImage, setCaptchaImage] = useState<string | null>(null);
  const [captchaError, setCaptchaError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  const captchaTokenRef = useRef('');
  const captchaImageRef = useRef<string | null>(null);
  const captchaReqRef = useRef(0);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);
  const usernameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const captchaRef = useRef<HTMLInputElement>(null);

  const focusField = useCallback((field: FieldName) => {
    if (field === 'username') usernameRef.current?.focus();
    if (field === 'password') passwordRef.current?.focus();
    if (field === 'captcha') captchaRef.current?.focus();
  }, []);

  const releaseCaptchaImage = useCallback(() => {
    if (captchaImageRef.current) {
      URL.revokeObjectURL(captchaImageRef.current);
      captchaImageRef.current = null;
    }
  }, []);

  const loadCaptcha = useCallback(async () => {
    const reqId = ++captchaReqRef.current;
    releaseCaptchaImage();
    setCaptchaImage(null);
    setCaptcha('');
    setCaptchaError(null);
    setCaptchaLoading(true);
    captchaTokenRef.current = '';

    try {
      const issued = await getCaptchaToken();
      if (reqId !== captchaReqRef.current) return;
      const result = await fetchCaptchaImage(issued.token);
      if (reqId !== captchaReqRef.current) {
        URL.revokeObjectURL(result.imageUrl);
        return;
      }
      captchaTokenRef.current = result.token;
      captchaImageRef.current = result.imageUrl;
      setCaptchaImage(result.imageUrl);
    } catch (error) {
      if (reqId !== captchaReqRef.current) return;
      captchaTokenRef.current = '';
      setCaptchaError(getErrorMessage(error, '验证码加载失败'));
      if (error instanceof ApiError && error.code === 4029) {
        const wait = parseWaitSeconds(error.message);
        if (wait > 0) setCooldown(Math.min(wait, 3600));
      }
    } finally {
      if (reqId === captchaReqRef.current) setCaptchaLoading(false);
    }
  }, [releaseCaptchaImage]);

  useEffect(() => {
    mountedRef.current = true;
    void loadCaptcha();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = window.setTimeout(() => usernameRef.current?.focus(), 80);

    return () => {
      mountedRef.current = false;
      captchaReqRef.current += 1;
      window.clearTimeout(focusTimer);
      releaseCaptchaImage();
      document.body.style.overflow = previousOverflow;
    };
  }, [loadCaptcha, releaseCaptchaImage]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const requestClose = useCallback(() => {
    if (submittingRef.current) return;
    closeLogin();
  }, [closeLogin]);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [requestClose]);

  const clearFieldError = (field: FieldName) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submittingRef.current || cooldown > 0) return;

    const nextErrors: FieldErrors = {};
    if (!username.trim()) nextErrors.username = '请输入用户名或邮箱';
    if (!password) nextErrors.password = '请输入密码';
    if (!captcha.trim()) nextErrors.captcha = '请输入验证码';

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setBanner(null);
      const first = (['username', 'password', 'captcha'] as FieldName[]).find((field) => nextErrors[field]);
      if (first) focusField(first);
      return;
    }

    if (!captchaImage || !captchaTokenRef.current) {
      setBanner(captchaError || '验证码尚未加载，请刷新验证码');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setFieldErrors({});
    setBanner(null);

    try {
      const result = await loginPost({
        username: username.trim(),
        password,
        captcha: captcha.trim(),
        token: captchaTokenRef.current,
      });
      void completeLogin(result);
    } catch (error) {
      if (!mountedRef.current) return;

      if (error instanceof ApiError) {
        if (error.code === 4001) {
          const field = getErrorField(error);
          if (field === 'username' || field === 'password' || field === 'captcha') {
            setFieldErrors({ [field]: error.message });
            focusField(field);
          } else {
            setBanner(error.message);
          }
          setCaptcha('');
          void loadCaptcha();
        } else if (error.code === 4029) {
          setBanner(error.message);
          const wait = parseWaitSeconds(error.message);
          if (wait > 0) setCooldown(Math.min(wait, 3600));
        } else {
          setBanner(error.message || '登录失败');
          setCaptcha('');
          void loadCaptcha();
        }
      } else {
        setBanner(getErrorMessage(error, '登录失败'));
        setCaptcha('');
        void loadCaptcha();
      }
    } finally {
      submittingRef.current = false;
      if (mountedRef.current) setSubmitting(false);
    }
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) requestClose();
      }}
    >
      <div
        className="login-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="login-title"
      >
        <button
          type="button"
          className="icon-btn login-modal__close"
          onClick={requestClose}
          disabled={submitting}
          aria-label="关闭"
        >
          <X size={18} />
        </button>

        <h2 id="login-title">登录 Musify</h2>

        {banner ? (
          <div className="form-banner" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            <span>{banner}</span>
          </div>
        ) : null}

        <form className="login-form" onSubmit={handleSubmit} noValidate>
          <div className={`field ${fieldErrors.username ? 'has-error' : ''}`.trim()}>
            <label htmlFor="login-username">用户名或邮箱</label>
            <div className="field__control">
              <UserRound size={16} aria-hidden="true" />
              <input
                ref={usernameRef}
                id="login-username"
                name="username"
                type="text"
                value={username}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                placeholder="用户名或邮箱"
                aria-invalid={!!fieldErrors.username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  clearFieldError('username');
                }}
              />
            </div>
            {fieldErrors.username ? <p className="field__error">{fieldErrors.username}</p> : null}
          </div>

          <div className={`field ${fieldErrors.password ? 'has-error' : ''}`.trim()}>
            <label htmlFor="login-password">密码</label>
            <div className="field__control">
              <LockKeyhole size={16} aria-hidden="true" />
              <input
                ref={passwordRef}
                id="login-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                autoComplete="current-password"
                placeholder="密码"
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

          <div className={`field ${fieldErrors.captcha ? 'has-error' : ''}`.trim()}>
            <label htmlFor="login-captcha">验证码</label>
            <div className="captcha-row">
              <div className="field__control">
                <ShieldCheck size={16} aria-hidden="true" />
                <input
                  ref={captchaRef}
                  id="login-captcha"
                  name="captcha"
                  type="text"
                  value={captcha}
                  autoComplete="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={8}
                  placeholder="验证码"
                  aria-invalid={!!fieldErrors.captcha}
                  onChange={(event) => {
                    setCaptcha(event.target.value);
                    clearFieldError('captcha');
                  }}
                />
              </div>
              <button
                type="button"
                className={`captcha-box ${captchaError ? 'has-error' : ''}`.trim()}
                onClick={() => void loadCaptcha()}
                disabled={captchaLoading || submitting}
                aria-label="刷新验证码"
              >
                {captchaImage ? (
                  <img src={captchaImage} alt="验证码" draggable={false} />
                ) : captchaLoading ? (
                  <Spinner size={17} />
                ) : (
                  <span className="captcha-box__retry">
                    <RefreshCw size={14} aria-hidden="true" />
                    刷新
                  </span>
                )}
              </button>
            </div>
            {fieldErrors.captcha ? (
              <p className="field__error">{fieldErrors.captcha}</p>
            ) : captchaError && !captchaImage ? (
              <p className="field__error">{captchaError}</p>
            ) : null}
          </div>

          <button
            type="submit"
            className="btn btn--primary btn--lg login-submit"
            disabled={submitting || cooldown > 0}
          >
            {submitting ? (
              <>
                <Spinner size={16} />
                正在登录
              </>
            ) : cooldown > 0 ? (
              `请 ${cooldown} 秒后重试`
            ) : (
              '登录'
            )}
          </button>
        </form>

        <div className="login-modal__switch">
          <button
            type="button"
            className="register-switch"
            onClick={() => {
              closeLogin();
              navigate('/register');
            }}
          >
            注册新账号
          </button>
        </div>
      </div>
    </div>
  );
}
