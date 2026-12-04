import { useEffect, useState } from 'react';
import { acknowledge, getSnapshot, subscribe } from '../services/stationAlarmStore';

export function useStationAlarm(stationName) {
  const [snap, setSnap] = useState(() => getSnapshot(stationName));

  useEffect(() => subscribe(stationName, setSnap), [stationName]);

  return {
    ...snap,
    acknowledge: (id) => acknowledge(stationName, id),
  };
}