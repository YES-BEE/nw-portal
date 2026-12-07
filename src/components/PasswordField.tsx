import { useState } from 'react';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useTranslation } from 'react-i18next';
import type { CredentialRules } from '../features/auth/credentialPolicy';

export function PasswordField({
  id,
  name,
  label,
  placeholder,
  value,
  onChange,
  disabled = false,
  autoFocus = false,
  autoComplete,
  error = false,
  helperText,
  showLabel,
  hideLabel,
  showVisibilityToggle = true,
  sx,
  rules = { minLength: 4, maxLength: 4, digitsOnly: true },
}: {
  id?: string;
  name?: string;
  label?: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  autoFocus?: boolean;
  autoComplete: 'current-password' | 'new-password';
  error?: boolean;
  helperText?: string;
  showLabel?: string;
  hideLabel?: string;
  showVisibilityToggle?: boolean;
  sx?: SxProps<Theme>;
  rules?: CredentialRules;
}) {
  const [visible, setVisible] = useState(false);
  const { t } = useTranslation('translation');
  return (
    <TextField
      id={id}
      name={name}
      label={label}
      placeholder={placeholder}
      fullWidth
      required
      disabled={disabled}
      autoFocus={autoFocus}
      autoComplete={autoComplete}
      type={visible ? 'text' : 'password'}
      value={value}
      error={error}
      helperText={helperText}
      sx={sx}
      onChange={(event) => {
        const next = event.target.value;
        // Text credentials are preserved exactly; validate code points on submit.
        if (
          !rules.digitsOnly ||
          (/^[0-9]*$/.test(next) && next.length <= rules.maxLength)
        )
          onChange(next);
      }}
      slotProps={{
        htmlInput: {
          inputMode: rules.digitsOnly ? 'numeric' : 'text',
          pattern: rules.digitsOnly
            ? `[0-9]{${rules.minLength},${rules.maxLength}}`
            : undefined,
          maxLength: rules.digitsOnly ? rules.maxLength : undefined,
        },
        input: showVisibilityToggle
          ? {
              endAdornment: (
                <InputAdornment position="end">
                  <IconButton
                    type="button"
                    disabled={disabled}
                    edge="end"
                    size="small"
                    aria-label={
                      visible
                        ? (hideLabel ??
                          t(
                            rules.digitsOnly
                              ? 'pin.hide'
                              : 'login.hidePassword',
                          ))
                        : (showLabel ??
                          t(
                            rules.digitsOnly
                              ? 'pin.show'
                              : 'login.showPassword',
                          ))
                    }
                    aria-pressed={visible}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => setVisible((current) => !current)}
                  >
                    {visible ? (
                      <VisibilityOffOutlinedIcon fontSize="small" />
                    ) : (
                      <VisibilityOutlinedIcon fontSize="small" />
                    )}
                  </IconButton>
                </InputAdornment>
              ),
            }
          : undefined,
      }}
    />
  );
}
