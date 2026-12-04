const STORAGE_PREFIX = 'pos-ack-';

const TONES = {
  beep: [{ f: 880, t: 0.12 }, { f: 660, t: 0.12 }],
  alert: Array.from({ length: 6 }, (_, i) => ({ f: 1000 + i * 80, t: 0.12 })),
  siren: Array.from({ length: 20 }, (_, i) => ({
    f: 600 + Math.sin((i / 20) * Math.PI * 4) * 400,
    t: 0.06,
  })),
  chime: [{ f: 523, t: 0.25 }, { f: 659, t: 0.25 }, { f: 784, t: 0.35 }],
};

const DEFAULT_TONE = 'beep';

function createStation(name) {
  return {
    name,
    version: 0,
    items: new Map(),
    acknowledged: new Set(loadAck(name)),
    listeners: new Set(),
    timer: null,
    audioCtx: null,
    config: {
      enabled: true,
      volume: 1,
      tone: DEFAULT_TONE,
      pendingMinutes: 10,
      processingMinutes: 10,
    },
  };
}

function loadAck(name) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${name}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistAck(station) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${station.name}`, JSON.stringify([...station.acknowledged]));
  } catch {
    /* ignore */
  }
}

function getPending(station) {
  return [...station.items.values()].filter((item) => !station.acknowledged.has(item.id));
}

function snapshot(station) {
  return {
    version: station.version,
    items: [...station.items.values()],
    pending: getPending(station),
    acknowledged: [...station.acknowledged],
    audioUnlocked: station.audioCtx?.state === 'running',
    config: station.config,
  };
}

function emit(station) {
  const snap = snapshot(station);
  station.listeners.forEach((listener) => listener(snap));
}

function getAudioContext(station) {
  if (!station.audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    station.audioCtx = new Ctx();
  }
  return station.audioCtx;
}

export function unlockAudio() {
  Object.values(stations).forEach((station) => {
    const ctx = getAudioContext(station);
    if (ctx && ctx.state === 'suspended') ctx.resume();
  });
}

export function setStationConfig(stationName, config) {
  const station = stations[stationName];
  if (!station) return;
  station.config = { ...station.config, ...config };
  station.version += 1;
  emit(station);
}

export function playPreviewTone(tone, volume) {
  const seq = TONES[tone] || TONES[DEFAULT_TONE];
  const v = Math.min(1.5, Math.max(0, volume || 1)) * 0.35;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  const ctx = new Ctx();
  if (ctx.state === 'suspended') ctx.resume();
  let start = ctx.currentTime;
  seq.forEach(({ f, t }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = f;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(v, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + t);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + t);
    start += t + 0.05;
  });
}

function playToneSequence(station) {
  const { tone = DEFAULT_TONE, volume = 1, enabled } = station.config;
  if (!enabled) return;
  const seq = TONES[tone] || TONES[DEFAULT_TONE];
  const ctx = getAudioContext(station);
  if (!ctx || ctx.state !== 'running') return;

  let start = ctx.currentTime;
  seq.forEach(({ f, t }) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = f;
    const v = Math.min(1.5, Math.max(0, volume)) * 0.35;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(v, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + t);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + t);
    start += t + 0.05;
  });
}

export function registerItem(stationName, item) {
  const station = stations[stationName];
  if (!station || !item?.id) return;
  if (station.acknowledged.has(item.id)) return;

  const existing = station.items.get(item.id);
  if (existing) return;

  station.items.set(item.id, {
    id: item.id,
    orderId: item.orderId,
    table: item.table,
    name: item.name,
    createdAt: item.createdAt,
    status: item.status || 'pendiente',
    updatedAt: item.updatedAt || item.createdAt,
  });
  station.version += 1;
  playToneSequence(station);
  emit(station);
}

export function acknowledge(stationName, id) {
  const station = stations[stationName];
  if (!station || !id) return;
  station.acknowledged.add(id);
  persistAck(station);
  station.version += 1;
  emit(station);
}

export function unacknowledge(stationName, id) {
  const station = stations[stationName];
  if (!station || !id) return;
  station.acknowledged.delete(id);
  persistAck(station);
  station.version += 1;
  emit(station);
}

export function subscribe(stationName, listener) {
  const station = stations[stationName];
  if (!station) return () => {};
  station.listeners.add(listener);
  listener(snapshot(station));
  return () => station.listeners.delete(listener);
}

export function getSnapshot(stationName) {
  const station = stations[stationName];
  return station ? snapshot(station) : { items: [], pending: [], acknowledged: [], audioUnlocked: false, config: {} };
}

export function checkExpiration(stationName, now = Date.now()) {
  const station = stations[stationName];
  if (!station) return;
  const pendingMin = Number(station.config.pendingMinutes || 10) * 60000;
  const processingMin = Number(station.config.processingMinutes || 10) * 60000;

  let changed = false;
  station.items.forEach((item, id) => {
    if (station.acknowledged.has(id)) return;
    const age = now - new Date(item.createdAt || 0).getTime();
    if (item.status === 'pendiente' && age > pendingMin) {
      playToneSequence(station);
      changed = true;
    } else if (item.status === 'en_proceso' && age > processingMin) {
      const updatedAge = now - new Date(item.updatedAt || item.createdAt || 0).getTime();
      if (updatedAge > processingMin) {
        playToneSequence(station);
        changed = true;
      }
    }
  });
  if (changed) {
    station.version += 1;
    emit(station);
  }
}

const stations = {
  barra: createStation('barra'),
  cocina: createStation('cocina'),
};