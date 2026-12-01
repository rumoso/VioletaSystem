import { Injectable } from '@angular/core';

/**
 * Qué se escanea: el rostro (Face ID) o el QR del gafete. Por ahora los dos
 * suenan a "Unos y ceros" (dos tonos que alternan rápido), escogido por Rubén
 * el 2026-11-25; el tipo se conserva para darles sonido propio si se pide.
 */
export type TipoEscaneo = 'rostro' | 'qr';

/**
 * Sonidos del checador, sintetizados con Web Audio (sin archivos): el bucle
 * mientras escanea y el cierre (listo o fallo), según lo que se escanea.
 * Volumen bajo.
 *
 * El navegador no deja sonar nada hasta que la persona toca la pantalla o una
 * tecla: el contexto se reanuda con el primer toque. Si no hay audio, no pasa nada.
 */
@Injectable({ providedIn: 'root' })
export class SonidoEscaneoService {
  private contexto: AudioContext | null = null;
  private bucle: { parar: () => void } | null = null;
  private readonly VOLUMEN = 0.35;

  constructor() {
    if (typeof window === 'undefined') return;
    const despertar = () => { void this.ctx()?.resume().catch(() => undefined); };
    window.addEventListener('pointerdown', despertar, { passive: true });
    window.addEventListener('keydown', despertar, { passive: true });
  }

  private ctx(): AudioContext | null {
    if (this.contexto) return this.contexto;
    const C = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!C) return null;
    try { this.contexto = new C(); } catch { return null; }
    return this.contexto;
  }

  /** El contexto listo para sonar, o null (sin audio o sin un toque todavía). */
  private listoParaSonar(): AudioContext | null {
    const c = this.ctx();
    return c && c.state === 'running' ? c : null;
  }

  private salida(c: AudioContext): GainNode {
    const g = c.createGain();
    g.gain.value = this.VOLUMEN;
    g.connect(c.destination);
    return g;
  }

  /** Un tono con envolvente rápida. */
  private tono(c: AudioContext, destino: AudioNode, o: { tipo: OscillatorType; de: number; a?: number; t: number; dur: number; vol: number }): void {
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = o.tipo;
    osc.frequency.setValueAtTime(o.de, o.t);
    if (o.a) osc.frequency.exponentialRampToValueAtTime(o.a, o.t + o.dur);
    g.gain.setValueAtTime(0.0001, o.t);
    g.gain.exponentialRampToValueAtTime(o.vol, o.t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, o.t + o.dur);
    osc.connect(g).connect(destino);
    osc.start(o.t);
    osc.stop(o.t + o.dur + 0.03);
  }

  /** Empieza a escanear: el bucle suena hasta `parar()`, `listo()` o `fallo()`. */
  iniciar(_tipo: TipoEscaneo = 'rostro'): void {
    const c = this.listoParaSonar();
    if (!c) return;
    this.parar();
    const out = this.salida(c);
    // Unos y ceros: dos tonos al azar, uno cada 70 ms.
    const intervalo = setInterval(() => this.tono(c, out, { tipo: 'square', de: Math.random() < 0.5 ? 1200 : 1800, t: c.currentTime, dur: 0.04, vol: 0.06 }), 70);
    this.bucle = {
      parar: () => {
        clearInterval(intervalo);
        setTimeout(() => out.disconnect(), 200);
      }
    };
  }

  parar(): void {
    this.bucle?.parar();
    this.bucle = null;
  }

  /** Se logró: cuatro bits alternados y una nota alta. */
  listo(_tipo: TipoEscaneo = 'rostro'): void {
    this.parar();
    const c = this.listoParaSonar();
    if (!c) return;
    const out = this.salida(c);
    const t = c.currentTime;
    [1200, 1800, 1200, 1800].forEach((f, j) => this.tono(c, out, { tipo: 'square', de: f, t: t + j * 0.05, dur: 0.04, vol: 0.08 }));
    this.tono(c, out, { tipo: 'sine', de: 2400, t: t + 0.22, dur: 0.35, vol: 0.15 });
  }

  /** No se pudo: cinco pulsos graves y uno largo. */
  fallo(_tipo: TipoEscaneo = 'rostro'): void {
    this.parar();
    const c = this.listoParaSonar();
    if (!c) return;
    const out = this.salida(c);
    const t = c.currentTime;
    for (let j = 0; j < 5; j++) this.tono(c, out, { tipo: 'square', de: 200, t: t + j * 0.06, dur: 0.04, vol: 0.1 });
    this.tono(c, out, { tipo: 'square', de: 150, t: t + 0.35, dur: 0.3, vol: 0.1 });
  }
}
