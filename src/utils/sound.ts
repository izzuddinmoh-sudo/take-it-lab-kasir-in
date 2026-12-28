/**
 * Generator bunyi notifikasi pesanan kasir berbasis Web Audio API.
 * Tidak bergantung pada file MP3 eksternal sehingga selalu siap offline.
 */

type AudioContextCtor = typeof AudioContext;

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (sharedCtx) return sharedCtx;

  const win = window as Window & { webkitAudioContext?: AudioContextCtor };
  const Ctor = window.AudioContext || win.webkitAudioContext;
  if (!Ctor) return null;

  try {
    sharedCtx = new Ctor();
    return sharedCtx;
  } catch {
    return null;
  }
}

/** Buka/lanjutkan AudioContext setelah interaksi pertama pengguna (klik/sentuh). */
export async function unlockAudio(): Promise<boolean> {
  const ctx = getAudioContext();
  if (!ctx) return false;
  if (ctx.state === 'suspended') {
    try {
      await ctx.resume();
    } catch {
      return false;
    }
  }
  return ctx.state === 'running';
}

function scheduleBellNote(
  ctx: AudioContext,
  startTime: number,
  frequency: number,
  duration: number,
  volume: number
) {
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, startTime);
  master.gain.linearRampToValueAtTime(volume, startTime + 0.012);
  master.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  master.connect(ctx.destination);

  // Nada dasar (hangat & jernih)
  const oscMain = ctx.createOscillator();
  oscMain.type = 'sine';
  oscMain.frequency.setValueAtTime(frequency, startTime);
  oscMain.connect(master);
  oscMain.start(startTime);
  oscMain.stop(startTime + duration + 0.02);

  // Harmonik tipis (efek bel konter kopi)
  const overtoneGain = ctx.createGain();
  overtoneGain.gain.setValueAtTime(0.28, startTime);
  overtoneGain.connect(master);

  const oscOver = ctx.createOscillator();
  oscOver.type = 'triangle';
  oscOver.frequency.setValueAtTime(frequency * 2, startTime);
  oscOver.connect(overtoneGain);
  oscOver.start(startTime);
  oscOver.stop(startTime + duration * 0.65);
}

/**
 * Putar bunyi lonceng dua nada ganda ("ting-tong, ting-tong") untuk pesanan baru.
 * Mengembalikan true jika berhasil berbunyi, false jika masih ditahan kebijakan autoplay browser.
 */
export async function playNewOrderChime(): Promise<boolean> {
  const ready = await unlockAudio();
  const ctx = getAudioContext();
  if (!ready || !ctx) return false;

  const now = ctx.currentTime + 0.01;
  // Pola "ting-tong" pertama (G5 -> C6)
  scheduleBellNote(ctx, now, 783.99, 0.34, 0.28);
  scheduleBellNote(ctx, now + 0.16, 1046.5, 0.46, 0.3);

  // Pengulangan singkat agar tetap terdengar saat suasana kedai ramai
  scheduleBellNote(ctx, now + 0.56, 783.99, 0.34, 0.24);
  scheduleBellNote(ctx, now + 0.72, 1046.5, 0.52, 0.28);

  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate([120, 70, 140]);
    } catch {
      // Abaikan jika perangkat tidak mengizinkan getar.
    }
  }

  return true;
}
