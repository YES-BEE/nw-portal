import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import {
  createStorageUnit,
  getStorageUnit,
  getStorageTags,
  storageFailure,
  updateStorageUnit,
} from './storagesApi';
import { StorageFailureAlert } from './StorageFailureAlert';
import type {
  StorageUnitResponse,
  StorageFailure,
  StorageTagOptionResponse,
} from './types';

export function StorageForm({
  storageId,
  onClose,
  onSaved,
  onReload,
}: {
  storageId?: string;
  onClose: () => void;
  onSaved: () => void;
  onReload: () => void;
}) {
  const { t } = useTranslation('translation');
  const [source, setSource] = useState<StorageUnitResponse | null>(null);
  const [tags, setTags] = useState<StorageTagOptionResponse[]>([]);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [failure, setFailure] = useState<StorageFailure | null>(null);
  const [attempt, setAttempt] = useState(0);
  const pending = useRef<AbortController | null>(null);
  const container = useRef<HTMLElement | null>(null);
  useEffect(() => {
    container.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
    const controller = new AbortController();
    void Promise.all([
      storageId
        ? getStorageUnit(storageId, controller.signal)
        : Promise.resolve(null),
      getStorageTags(controller.signal),
    ]).then(
      ([record, tagOptions]) => {
        if (controller.signal.aborted) return;
        setSource(record);
        setTags(tagOptions);
        setCode(record?.code ?? '');
        setName(record?.name ?? '');
        setSelectedTags(record?.tag_id ? [record.tag_id] : []);
        setLoaded(true);
        setLoading(false);
      },
      (error) => {
        if (!controller.signal.aborted) {
          setFailure(storageFailure(error));
          setLoading(false);
        }
      },
    );
    return () => controller.abort();
  }, [storageId, attempt]);
  useEffect(() => () => pending.current?.abort(), []);
  const available = tags.filter(
    (tag) =>
      tag.status === 'ACTIVE' && (!tag.assigned || tag.id === source?.tag_id),
  );
  const codeError =
    failure?.fieldErrors?.code ||
    (submitted && !code.trim()
      ? t('storages.errors.numberRequired')
      : undefined);
  const nameError =
    failure?.fieldErrors?.name ||
    (submitted && !name.trim() ? t('storages.errors.nameRequired') : undefined);
  function edited() {
    setFailure(null);
  }
  async function save() {
    if (pending.current || !loaded) return;
    setSubmitted(true);
    if (!code.trim() || !name.trim() || selectedTags.length !== 1) return;
    const controller = new AbortController();
    pending.current = controller;
    setSaving(true);
    setFailure(null);
    try {
      const body = {
        code: code.trim(),
        name: name.trim(),
        tagId: selectedTags[0],
      };
      if (storageId)
        await updateStorageUnit(storageId, body, controller.signal);
      else await createStorageUnit(body, controller.signal);
      if (!controller.signal.aborted) onSaved();
    } catch (error: unknown) {
      if (!controller.signal.aborted) setFailure(storageFailure(error));
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }
  return (
    <Paper
      component="section"
      ref={container}
      variant="outlined"
      aria-labelledby="storage-form-heading"
      sx={{ borderRadius: 2, overflow: 'hidden', scrollMarginTop: '84px' }}
    >
      <Stack
        direction="row"
        sx={{
          justifyContent: 'space-between',
          alignItems: 'center',
          px: 3,
          py: 2.5,
          borderBottom: 1,
          borderColor: 'divider',
        }}
      >
        <Box>
          <Typography
            component="h2"
            id="storage-form-heading"
            sx={{ fontSize: 17, fontWeight: 600 }}
          >
            {t(storageId ? 'storages.edit' : 'storages.add')}
          </Typography>
          <Typography color="text.secondary" sx={{ fontSize: 13, mt: 0.5 }}>
            {t(
              storageId
                ? 'storages.editDescription'
                : 'storages.formDescription',
            )}
          </Typography>
        </Box>
        <IconButton
          disabled={saving}
          onClick={onClose}
          aria-label={t('storages.close')}
        >
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>
      <Box
        component="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <Box sx={{ p: { xs: 2, sm: 3 } }}>
          {failure && (
            <StorageFailureAlert
              failure={failure}
              onReload={onReload}
              onRetry={
                !loaded
                  ? () => {
                      setFailure(null);
                      setLoading(true);
                      setAttempt((value) => value + 1);
                    }
                  : undefined
              }
            />
          )}
          {loading && (
            <CircularProgress size={28} aria-label={t('common.loading')} />
          )}
          {loaded && (
            <>
              <Box
                sx={{
                  display: 'grid',
                  gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                  gap: 2.5,
                }}
              >
                <TextField
                  required
                  autoFocus
                  label={t('storages.number')}
                  placeholder={t('storages.numberPlaceholder')}
                  value={code}
                  disabled={saving}
                  error={!!codeError}
                  helperText={codeError}
                  slotProps={{ htmlInput: { maxLength: 80 } }}
                  onChange={(event) => {
                    setCode(event.target.value);
                    edited();
                  }}
                />
                <TextField
                  required
                  label={t('storages.name')}
                  value={name}
                  disabled={saving}
                  error={!!nameError}
                  helperText={nameError}
                  slotProps={{ htmlInput: { maxLength: 150 } }}
                  onChange={(event) => {
                    setName(event.target.value);
                    edited();
                  }}
                />
                <TextField
                  select
                  required
                  fullWidth
                  label={t('storages.tag')}
                  value={selectedTags[0] ?? ''}
                  disabled={saving || !!source?.occupied || !available.length}
                  error={
                    !!failure?.fieldErrors?.tagId ||
                    (submitted && selectedTags.length !== 1)
                  }
                  helperText={
                    failure?.fieldErrors?.tagId ||
                    failure?.fieldErrors?.nfcUid ||
                    (submitted && selectedTags.length !== 1
                      ? t('storages.errors.tagRequired')
                      : t(
                          source?.occupied
                            ? 'storages.occupiedTagLocked'
                            : 'storages.tagRequired',
                        ))
                  }
                  slotProps={{
                    inputLabel: { shrink: true },
                    select: { displayEmpty: true },
                  }}
                  onChange={(event) => {
                    setSelectedTags(
                      event.target.value ? [event.target.value] : [],
                    );
                    edited();
                  }}
                >
                  <MenuItem value="">{t('storages.selectTag')}</MenuItem>
                  {available.map((tag) => (
                    <MenuItem key={tag.id} value={tag.id}>
                      {tag.name}
                    </MenuItem>
                  ))}
                </TextField>
                {!available.length && (
                  <Alert severity="info">{t('storages.noTags')}</Alert>
                )}
              </Box>
            </>
          )}
        </Box>
        <Stack
          direction="row"
          sx={{
            justifyContent: 'flex-end',
            gap: 1.5,
            px: 3,
            py: 2,
            borderTop: 1,
            borderColor: 'divider',
          }}
        >
          <Button variant="outlined" disabled={saving} onClick={onClose}>
            {t('storages.cancel')}
          </Button>
          <Button
            variant="contained"
            type="submit"
            disabled={
              loading ||
              !loaded ||
              saving ||
              !available.length ||
              failure?.action === 'signIn' ||
              failure?.action === 'reload' ||
              failure?.kind === 'access'
            }
          >
            {t(saving ? 'storages.saving' : 'storages.save')}
          </Button>
        </Stack>
      </Box>
    </Paper>
  );
}
