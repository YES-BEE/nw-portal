import { useState } from 'react';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import type { SxProps, Theme } from '@mui/material';
import VisibilityOutlinedIcon from '@mui/icons-material/VisibilityOutlined';
import VisibilityOffOutlinedIcon from '@mui/icons-material/VisibilityOffOutlined';
import { useTranslation } from 'react-i18next';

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
        if (/^[0-9]{0,4}$/.test(next)) onChange(next);
      }}
      slotProps={{
        htmlInput: {
          inputMode: 'numeric',
          pattern: '[0-9]{4}',
          minLength: 4,
          maxLength: 4,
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
                        ? (hideLabel ?? t('pin.hide'))
                        : (showLabel ?? t('pin.show'))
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
