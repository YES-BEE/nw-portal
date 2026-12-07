import { Alert, Button } from '@mui/material';
import { useTranslation } from 'react-i18next';

export function CredentialPolicyNotice({
  failed,
  retry,
}: {
  failed: boolean;
  retry: () => void;
}) {
  const { t } = useTranslation('translation');
  return (
    <Alert
      role={failed ? 'alert' : 'status'}
      severity={failed ? 'error' : 'info'}
      sx={{ my: 2 }}
      action={
        failed ? (
          <Button color="inherit" onClick={retry}>
            {t('credentialPolicy.retry')}
          </Button>
        ) : undefined
      }
    >
      {t(failed ? 'credentialPolicy.failed' : 'credentialPolicy.loading')}
    </Alert>
  );
}
