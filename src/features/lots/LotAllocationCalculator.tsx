import { useDeferredValue, useState } from 'react';
import DeleteOutlinedIcon from '@mui/icons-material/DeleteOutlined';
import {
  Alert,
  Box,
  Button,
  IconButton,
  LinearProgress,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  TextField,
  Typography,
  Tooltip,
} from '@mui/material';
import {
  allocationPreview,
  emptyAllocation,
  type AllocationDraft,
  type AllocationMode,
  type QuantityUnit,
} from './lotAllocation';

export function LotAllocationCalculator({
  value,
  onChange,
  optional = false,
  lockedUnit = false,
  disabled = false,
}: {
  value: AllocationDraft;
  onChange: (value: AllocationDraft) => void;
  optional?: boolean;
  lockedUnit?: boolean;
  disabled?: boolean;
}) {
  const deferredMode = useDeferredValue(value.mode);
  const preparing = deferredMode !== value.mode;
  const busy = disabled || preparing;
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const preview = allocationPreview(value);
  const entries =
    value.mode === 'MANUAL' ? value.quantities : preview.quantities;
  const currentPage = Math.min(
    page,
    Math.max(0, Math.ceil(entries.length / rowsPerPage) - 1),
  );
  const rowStart = currentPage * rowsPerPage;
  const active = !!value.total.trim();
  const unit =
    value.quantityUnit === 'KG'
      ? 'kg'
      : value.quantityUnit === 'PIECES'
        ? 'pieces'
        : '';
  const modeNames: Record<AllocationMode, string> = {
    FULL_REMAINDER: 'Full lots + remainder',
    EQUAL: 'Equal distribution',
    REDISTRIBUTE: 'Fewer, larger lots',
    MANUAL: 'Manual edit',
  };
  const patch = (change: Partial<AllocationDraft>) => {
    if (
      'mode' in change ||
      'quantityUnit' in change ||
      'total' in change ||
      'target' in change
    )
      setPage(0);
    onChange({ ...value, ...change });
  };
  return (
    <Box
      component="section"
      aria-label="Lot allocation calculator"
      sx={{ my: 3 }}
    >
      <Typography component="h3" variant="subtitle1" sx={{ fontWeight: 700 }}>
        Lot allocation calculator
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {optional
          ? 'Leave incoming quantity empty to save the style without a new lot allocation. '
          : ''}
        The unit is fixed once set for the style. Target size is a calculation
        input, not a capacity limit.
      </Typography>
      <Box
        sx={{
          display: 'grid',
          gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
          gap: 2,
        }}
      >
        <TextField
          select
          label="Quantity unit"
          value={value.quantityUnit}
          disabled={busy || lockedUnit}
          onChange={(event) =>
            patch({
              quantityUnit: event.target.value as QuantityUnit,
              quantities: [],
            })
          }
          slotProps={{ select: { displayEmpty: true } }}
        >
          <MenuItem value="" disabled>
            Choose unit
          </MenuItem>
          <MenuItem value="KG">kg</MenuItem>
          <MenuItem value="PIECES">Pieces</MenuItem>
        </TextField>
        <TextField
          label="Total incoming quantity"
          type="number"
          value={value.total}
          disabled={busy}
          onChange={(event) => patch({ total: event.target.value })}
          slotProps={{
            htmlInput: {
              min: value.quantityUnit === 'KG' ? 0.01 : 1,
              step: value.quantityUnit === 'KG' ? 0.01 : 1,
            },
          }}
        />
        <TextField
          label="Target lot size"
          autoComplete="off"
          type="number"
          value={value.target}
          disabled={busy}
          onChange={(event) => patch({ target: event.target.value })}
          slotProps={{
            htmlInput: {
              min: value.quantityUnit === 'KG' ? 0.01 : 1,
              step: value.quantityUnit === 'KG' ? 0.01 : 1,
            },
          }}
        />
        <TextField
          select
          label="Allocation mode"
          value={value.mode}
          disabled={busy}
          onChange={(event) =>
            patch({
              mode: event.target.value as AllocationMode,
              ...(event.target.value === 'MANUAL'
                ? { quantities: preview.quantities.map(String) }
                : {}),
            })
          }
        >
          {Object.entries(modeNames).map(([key, label]) => (
            <MenuItem key={key} value={key}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </Box>
      {active && (
        <Paper
          component="section"
          variant="outlined"
          aria-label="Lot allocation preview"
          aria-busy={preparing}
          sx={{ mt: 3, borderRadius: 2, overflow: 'hidden' }}
        >
          <Box
            sx={{
              px: 2.5,
              py: 2,
              bgcolor: 'grey.50',
              borderBottom: 1,
              borderColor: 'divider',
            }}
          >
            <Typography
              component="h4"
              variant="subtitle2"
              sx={{ fontWeight: 700 }}
            >
              Lot allocation preview
            </Typography>
            <Typography
              variant="body2"
              color="text.secondary"
              sx={{ mt: 0.75 }}
            >
              Lots: {entries.length} · Total: {value.total} {unit} · Allocated:{' '}
              {preview.allocated} {unit} · Unallocated: {preview.unallocated}{' '}
              {unit}
            </Typography>
          </Box>
          {preview.error && (
            <Alert severity="warning" sx={{ m: 2 }}>
              {preview.error}
            </Alert>
          )}
          {preparing ? (
            <Box sx={{ p: 2.5 }} role="status" aria-live="polite">
              <LinearProgress
                aria-label="Preparing lot entries"
                sx={{ mb: 1.5 }}
              />
              <Typography variant="body2" color="text.secondary">
                {value.mode === 'MANUAL'
                  ? 'Preparing manual edit…'
                  : 'Updating lot preview…'}
              </Typography>
            </Box>
          ) : (
            <>
              <TableContainer
                sx={{
                  maxHeight: 320,
                  '& .MuiTableCell-head': {
                    bgcolor: 'grey.50',
                    color: '#000000',
                    fontWeight: 700,
                    borderBottom: '1px solid',
                    borderColor: 'grey.300',
                    py: 1.5,
                  },
                  '& .MuiTableCell-body': {
                    verticalAlign: 'middle',
                    py: 0.75,
                    borderBottom: '1px solid',
                    borderColor: 'grey.300',
                  },
                  '& tbody tr:last-child td': { borderBottom: 0 },
                }}
              >
                <Table
                  size="small"
                  stickyHeader
                  aria-label="Allocated lot quantities"
                >
                  <TableHead>
                    <TableRow>
                      <TableCell sx={{ width: 64 }}>Lot</TableCell>
                      <TableCell align="right">
                        Quantity {unit && `(${unit})`}
                      </TableCell>
                      {value.mode === 'MANUAL' && (
                        <TableCell align="center" sx={{ width: 80 }}>
                          Actions
                        </TableCell>
                      )}
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {entries
                      .slice(rowStart, rowStart + rowsPerPage)
                      .map((quantity, offset) => {
                        const index = rowStart + offset;
                        return (
                          <TableRow key={index}>
                            <TableCell>{index + 1}</TableCell>
                            <TableCell align="right">
                              {value.mode === 'MANUAL' ? (
                                <TextField
                                  size="small"
                                  type="number"
                                  hiddenLabel
                                  sx={{
                                    width: 160,
                                    maxWidth: '100%',
                                    verticalAlign: 'middle',
                                    '& .MuiOutlinedInput-root.MuiInputBase-sizeSmall':
                                      {
                                        height: 32,
                                      },
                                    '& .MuiOutlinedInput-input': {
                                      py: 0.75,
                                      px: 1.25,
                                      textAlign: 'right',
                                    },
                                  }}
                                  value={quantity}
                                  disabled={busy}
                                  onChange={(event) =>
                                    patch({
                                      quantities: value.quantities.map(
                                        (entry, i) =>
                                          i === index
                                            ? event.target.value
                                            : entry,
                                      ),
                                    })
                                  }
                                  slotProps={{
                                    htmlInput: {
                                      'aria-label': `Lot ${index + 1} quantity`,
                                      min:
                                        value.quantityUnit === 'KG' ? 0.01 : 1,
                                      step:
                                        value.quantityUnit === 'KG' ? 0.01 : 1,
                                    },
                                  }}
                                />
                              ) : (
                                quantity
                              )}
                            </TableCell>
                            {value.mode === 'MANUAL' && (
                              <TableCell align="center">
                                <Tooltip title={`Remove lot ${index + 1}`}>
                                  <Box
                                    component="span"
                                    sx={{
                                      display: 'inline-flex',
                                      verticalAlign: 'middle',
                                    }}
                                  >
                                    <IconButton
                                      size="small"
                                      color="error"
                                      sx={{ width: 32, height: 32 }}
                                      disabled={busy}
                                      onClick={() =>
                                        patch({
                                          quantities: value.quantities.filter(
                                            (_, i) => i !== index,
                                          ),
                                        })
                                      }
                                      aria-label={`Remove lot ${index + 1}`}
                                    >
                                      <DeleteOutlinedIcon fontSize="small" />
                                    </IconButton>
                                  </Box>
                                </Tooltip>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </TableContainer>
              {entries.length > 25 && (
                <TablePagination
                  component="div"
                  count={entries.length}
                  page={currentPage}
                  rowsPerPage={rowsPerPage}
                  rowsPerPageOptions={[25, 50, 100]}
                  onPageChange={(_, next) => setPage(next)}
                  onRowsPerPageChange={(event) => {
                    setRowsPerPage(Number(event.target.value));
                    setPage(0);
                  }}
                  sx={{ borderTop: 1, borderColor: 'divider' }}
                />
              )}
              {value.mode === 'MANUAL' && (
                <Box
                  sx={{ px: 2, py: 1.5, borderTop: 1, borderColor: 'divider' }}
                >
                  <Button
                    disabled={busy || value.quantities.length >= 1000}
                    onClick={() => {
                      patch({ quantities: [...value.quantities, ''] });
                      setPage(
                        Math.floor(value.quantities.length / rowsPerPage),
                      );
                    }}
                  >
                    Add lot row
                  </Button>
                </Box>
              )}
            </>
          )}
        </Paper>
      )}
      {optional && active && (
        <Stack direction="row" sx={{ mt: 1 }}>
          <Button
            disabled={busy}
            onClick={() => {
              setPage(0);
              onChange(emptyAllocation(value.quantityUnit));
            }}
          >
            Clear lot allocation
          </Button>
        </Stack>
      )}
    </Box>
  );
}
