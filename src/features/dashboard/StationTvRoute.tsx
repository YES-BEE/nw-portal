import { Alert, Button, Stack } from '@mui/material';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isUuid } from './displayContract';
import { StationTvView } from './StationTvView';

export function StationTvRoute() {
  const { stationId } = useParams();
  const [query] = useSearchParams();
  const styleId = query.get('styleId') ?? undefined;
  const navigate = useNavigate();
  const exit = () => navigate('/dashboard', { replace: true });
  if (!isUuid(stationId) || (styleId !== undefined && !isUuid(styleId)))
    return (
      <Stack spacing={2}>
        <Alert severity="error">The station display link is invalid.</Alert>
        <Button onClick={exit}>Back to dashboard</Button>
      </Stack>
    );
  return (
    <StationTvView
      key={`${stationId}:${styleId ?? ''}`}
      stationId={stationId}
      styleId={styleId}
      onExit={exit}
    />
  );
}
