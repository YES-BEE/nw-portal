import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import { Navigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  FormLabel,
  InputAdornment,
  MenuItem,
  Paper,
  Select,
  TextField,
  Typography,
} from '@mui/material';
import logo from '../../assets/logo.png';
import LanguageIcon from '@mui/icons-material/Language';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import PersonOutlineIcon from '@mui/icons-material/PersonOutlined';
import { ProductionChart } from './ProductionChart';
import { getLandingPath, signIn, SESSION_NOTICE_KEY } from './session';
import type { SignInError } from './session';
import { useSession } from './useSession';
import { isValidCredential } from '../auth/credentialPolicy';
import { useCredentialPolicy } from '../auth/useCredentialPolicy';
import { CredentialPolicyNotice } from '../auth/CredentialPolicyNotice';
import { PasswordField } from '../../components/PasswordField';
import './login.css';

export function LoginPage() {
  const credential = useCredentialPolicy();
  const { policy } = credential;
  const { t, i18n } = useTranslation('translation');
  const session = useSession();
  const [notice] = useState(() => {
    try {
      const value = sessionStorage.getItem(SESSION_NOTICE_KEY);
      sessionStorage.removeItem(SESSION_NOTICE_KEY);
      return value;
    } catch {
      return null;
    }
  });
  const [signInError, setSignInError] = useState<SignInError | null>(null);
  const [credentials, setCredentials] = useState({
    username: '',
    password: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const loginRequest = useRef<AbortController | null>(null);
  useEffect(() => () => loginRequest.current?.abort(), []);
  const backendError = typeof signInError === 'object' ? signInError : null;
  const fieldErrors = backendError?.fieldErrors;
  const usernameRequired = submitted && !credentials.username.trim();
  const usernameError = usernameRequired;
  const passwordRequired = submitted && !credentials.password.trim();
  const passwordError =
    submitted &&
    !isValidCredential(credentials.password, policy?.existingCredential);
  const formError = signInError
    ? typeof signInError === 'string'
      ? t(`auth.errors.${signInError}`)
      : signInError.status === 401 && signInError.messageSource === 'http'
        ? t('auth.errors.credentials')
        : signInError.message
    : null;

  useEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage ?? 'en';
    document.title = t('login.pageTitle');
    document
      .querySelector('meta[name="description"]')
      ?.setAttribute('content', t('login.pageDescription'));
  }, [i18n.resolvedLanguage, t]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loginRequest.current) return;
    const data = new FormData(event.currentTarget);
    const username = String(data.get('username') ?? '').trim();
    const password = String(data.get('password') ?? '');
    setCredentials({ username, password });
    setSubmitted(true);
    setSignInError(null);
    if (!username || !isValidCredential(password, policy?.existingCredential)) {
      event.currentTarget
        .querySelector<HTMLInputElement>(!username ? '#username' : '#password')
        ?.focus();
      return;
    }
    const controller = new AbortController();
    loginRequest.current = controller;
    setSigningIn(true);
    try {
      const error = await signIn(username, password, controller.signal);
      if (!controller.signal.aborted) setSignInError(error);
    } finally {
      loginRequest.current = null;
      if (!controller.signal.aborted) setSigningIn(false);
    }
  }

  if (session) return <Navigate to={getLandingPath(session)} replace />;

  return (
    <Box component="main" className="auth-page">
      <Box
        component="section"
        className="auth-brand"
        aria-labelledby="welcome-heading"
      >
        <Box
          component="img"
          className="auth-logo"
          src={logo}
          alt={t('common.logoAlt')}
          width="112"
          height="105"
        />
        <Box className="auth-welcome">
          <Typography component="p" className="auth-eyebrow">
            {t('login.welcome')}
          </Typography>
          <Typography component="h1" id="welcome-heading">
            <Trans
              ns="translation"
              i18nKey="login.productName"
              components={{ highlight: <Box component="span" /> }}
            />
          </Typography>
          <Box className="auth-rule" aria-hidden="true" />
          <Typography component="p" className="auth-description">
            {t('login.description')}
          </Typography>
        </Box>
        <ProductionChart />
      </Box>
      <Box
        component="section"
        className="auth-form-section"
        aria-labelledby="sign-in-heading"
      >
        <Box className="auth-language">
          <Select
            value="en"
            onChange={(event) => {
              void i18n.changeLanguage(event.target.value);
            }}
            size="small"
            inputProps={{ 'aria-label': t('common.language') }}
            startAdornment={
              <InputAdornment position="start" sx={{ color: 'inherit' }}>
                <LanguageIcon fontSize="small" />
              </InputAdornment>
            }
            sx={{
              color: '#e3eaf8',
              '& .MuiSelect-icon': { color: 'inherit' },
              '& .MuiOutlinedInput-notchedOutline': {
                borderColor: 'rgba(227,234,248,0.4)',
              },
              '&:hover .MuiOutlinedInput-notchedOutline': {
                borderColor: '#e3eaf8',
              },
            }}
          >
            <MenuItem value="en">{t('common.english')}</MenuItem>
          </Select>
        </Box>
        <Paper
          component="form"
          className="auth-card"
          onSubmit={handleSubmit}
          noValidate
          aria-busy={signingIn}
          elevation={0}
        >
          <Box className="auth-lock">
            <LockOutlinedIcon fontSize="inherit" />
          </Box>
          <Typography component="h2" id="sign-in-heading">
            {t('login.signIn')}
          </Typography>
          {!policy && (
            <CredentialPolicyNotice
              failed={credential.failed}
              retry={credential.retry}
            />
          )}
          {notice === 'ACCESS_CHANGED' && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {t('uatRoles.accessChanged')}
            </Alert>
          )}
          {notice === 'ACCOUNT_DEACTIVATED' && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              {t('uatUsers.accountDeactivated')}
            </Alert>
          )}
          {formError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {formError}
              {fieldErrors?.username && (
                <Box>
                  {t('login.username')}: {fieldErrors.username}
                </Box>
              )}
              {fieldErrors?.password && (
                <Box>
                  {t('login.password')}: {fieldErrors.password}
                </Box>
              )}
              {fieldErrors?.clientType && (
                <Box>
                  {t('auth.channelError', { message: fieldErrors.clientType })}
                </Box>
              )}
            </Alert>
          )}
          <Box className="auth-field">
            <FormLabel
              htmlFor="username"
              error={usernameError}
              sx={{ color: usernameError ? 'error.main' : 'text.primary' }}
            >
              {t('login.username')}
            </FormLabel>
            <TextField
              id="username"
              disabled={signingIn}
              name="username"
              value={credentials.username}
              onChange={(event) => {
                setCredentials({
                  ...credentials,
                  username: event.target.value,
                });
                setSignInError(null);
              }}
              error={usernameError}
              helperText={
                usernameRequired
                  ? t('login.errors.usernameRequired')
                  : undefined
              }
              placeholder={t('login.usernamePlaceholder')}
              autoComplete="username"
              required
              fullWidth
              slotProps={{
                input: {
                  startAdornment: (
                    <InputAdornment position="start">
                      <PersonOutlineIcon fontSize="small" />
                    </InputAdornment>
                  ),
                },
              }}
            />
          </Box>
          <Box className="auth-field auth-password-field">
            <FormLabel
              htmlFor="password"
              error={passwordError}
              sx={{ color: passwordError ? 'error.main' : 'text.primary' }}
            >
              {t('login.password')}
            </FormLabel>
            <PasswordField
              rules={policy?.existingCredential}
              id="password"
              name="password"
              placeholder={credential.existingPlaceholder}
              value={credentials.password}
              onChange={(password) => {
                setCredentials((current) => ({ ...current, password }));
                setSignInError(null);
              }}
              disabled={signingIn}
              autoComplete="current-password"
              error={passwordError}
              helperText={
                passwordRequired
                  ? t('login.errors.passwordRequired')
                  : passwordError
                    ? credential.invalid
                    : undefined
              }
            />
          </Box>
          <Button
            type="submit"
            variant="contained"
            fullWidth
            disabled={signingIn || !policy}
          >
            {t('login.signIn')}
          </Button>
          <Box component="footer" className="auth-footer">
            {t('common.copyright', { year: new Date().getFullYear() })}
          </Box>
        </Paper>
      </Box>
    </Box>
  );
}
