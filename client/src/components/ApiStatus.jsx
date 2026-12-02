// Small footer indicator so everyone can see at a glance whether the backend is running.
import { useEffect, useState } from 'react';
import { Chip } from '@mui/material';
import api from '../api/client';

const STATES = {
  checking: { label: 'Checking the API…', color: 'default' },
  ok: { label: 'API and database connected', color: 'success' },
  noDb: { label: 'API running, database not connected', color: 'warning' },
  down: { label: 'API not reachable. Start it with npm run dev in /server', color: 'error' },
};

export default function ApiStatus() {
  const [state, setState] = useState('checking');

  useEffect(() => {
    let cancelled = false;
    api
      .get('/health')
      .then((res) => !cancelled && setState(res.data.db === 'connected' ? 'ok' : 'noDb'))
      .catch(() => !cancelled && setState('down'));
    return () => {
      cancelled = true;
    };
  }, []);

  const { label, color } = STATES[state];
  return <Chip size="small" variant="outlined" color={color} label={label} />;
}
