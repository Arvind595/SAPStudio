/**
 * React wrapper around @sapstudio/sim's Machine.
 *
 * The Machine lives in a ref (it mutates in place, thousands of times a second);
 * `version` bumps once per animation frame or manual step so panels re-render.
 */
import type { MachineProfile } from "@sapstudio/core";
import { Machine, type MachineState, type TickInfo } from "@sapstudio/sim";
import { useCallback, useEffect, useRef, useState } from "react";

/** Clock speeds offered in the UI, in Hz. Infinity = as fast as possible. */
export const SPEEDS = [1, 2, 5, 10, 50, 100, 500, 1000, 10000, Number.POSITIVE_INFINITY] as const;

const MAX_TICKS_PER_FRAME = 20000;
const HISTORY_LIMIT = 500;
const OUTPUT_LIMIT = 64;

export type StopReason = "halted" | "breakpoint" | "paused" | null;

export interface Simulator {
  machine: Machine;
  version: number;
  running: boolean;
  speed: number;
  stopReason: StopReason;
  lastTick: TickInfo | null;
  outputs: number[];
  canStepBack: boolean;
  setSpeed(hz: number): void;
  run(): void;
  pause(): void;
  toggleRun(): void;
  stepMicro(): void;
  stepInstruction(): void;
  stepBack(): void;
  reset(): void;
  /** Flip one bit of RAM (memory panel "DIP switches"). */
  toggleRamBit(address: number, bit: number): void;
}

export function useSimulator(
  profile: MachineProfile,
  image: readonly number[] | null,
  breakpointAddresses: ReadonlySet<number>,
): Simulator {
  const machineRef = useRef<Machine>(new Machine(profile));
  const [version, setVersion] = useState(0);
  const [running, setRunning] = useState(false);
  const [speed, setSpeed] = useState(10);
  const [stopReason, setStopReason] = useState<StopReason>(null);
  const lastTick = useRef<TickInfo | null>(null);
  const outputs = useRef<number[]>([]);
  const history = useRef<Array<{ state: MachineState; tick: TickInfo | null; outputs: number[] }>>([]);
  const breakpoints = useRef(breakpointAddresses);
  breakpoints.current = breakpointAddresses;

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  // New profile -> new machine. New image -> load it (and stop).
  useEffect(() => {
    if (machineRef.current.profile !== profile) machineRef.current = new Machine(profile);
    setRunning(false);
    lastTick.current = null;
    outputs.current = [];
    history.current = [];
    setStopReason(null);
    if (image) machineRef.current.load(image);
    else machineRef.current.reset();
    refresh();
  }, [profile, image, refresh]);

  // Both only touch refs, so they never change identity.
  const record = useCallback((info: TickInfo) => {
    lastTick.current = info;
    if (info.output !== undefined) {
      outputs.current = [...outputs.current, info.output].slice(-OUTPUT_LIMIT);
    }
  }, []);

  const remember = useCallback(() => {
    history.current.push({ state: machineRef.current.snapshot(), tick: lastTick.current, outputs: outputs.current });
    if (history.current.length > HISTORY_LIMIT) history.current.shift();
  }, []);

  // Run loop: ticks in proportion to elapsed time, checked once per frame.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    let budget = 0;
    let first = true;
    const frame = (now: number) => {
      const m = machineRef.current;
      const dt = Math.min((now - last) / 1000, 0.25);
      last = now;
      let ticks: number;
      if (speed === Number.POSITIVE_INFINITY) ticks = MAX_TICKS_PER_FRAME;
      else {
        budget += dt * speed;
        ticks = Math.min(Math.floor(budget), MAX_TICKS_PER_FRAME);
        budget -= ticks;
      }
      let stop: StopReason = null;
      for (let i = 0; i < ticks; i++) {
        if (m.state.halted) {
          stop = "halted";
          break;
        }
        if (!first && m.state.step === 0 && breakpoints.current.has(m.state.pc)) {
          stop = "breakpoint";
          break;
        }
        first = false;
        record(m.tick());
      }
      if (m.state.halted) stop = "halted";
      refresh();
      if (stop) {
        setRunning(false);
        setStopReason(stop);
        return;
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [running, speed, refresh, record]);

  const run = useCallback(() => {
    if (machineRef.current.state.halted) return;
    remember();
    setStopReason(null);
    setRunning(true);
  }, [remember]);

  const pause = useCallback(() => {
    setRunning(false);
    setStopReason("paused");
  }, []);

  const stepMicro = useCallback(() => {
    setRunning(false);
    remember();
    record(machineRef.current.tick());
    setStopReason(machineRef.current.state.halted ? "halted" : null);
    refresh();
  }, [refresh, record, remember]);

  const stepInstruction = useCallback(() => {
    setRunning(false);
    remember();
    for (const info of machineRef.current.stepInstruction()) record(info);
    setStopReason(machineRef.current.state.halted ? "halted" : null);
    refresh();
  }, [refresh, record, remember]);

  const stepBack = useCallback(() => {
    const previous = history.current.pop();
    if (!previous) return;
    setRunning(false);
    machineRef.current.restore(previous.state);
    lastTick.current = previous.tick;
    outputs.current = previous.outputs;
    setStopReason(null);
    refresh();
  }, [refresh]);

  const reset = useCallback(() => {
    setRunning(false);
    machineRef.current.reset();
    lastTick.current = null;
    outputs.current = [];
    history.current = [];
    setStopReason(null);
    refresh();
  }, [refresh]);

  const toggleRamBit = useCallback(
    (address: number, bit: number) => {
      const ram = machineRef.current.state.ram;
      ram[address] = ((ram[address] ?? 0) ^ (1 << bit)) & (2 ** profile.word.bits - 1);
      refresh();
    },
    [profile, refresh],
  );

  return {
    machine: machineRef.current,
    version,
    running,
    speed,
    stopReason,
    lastTick: lastTick.current,
    outputs: outputs.current,
    canStepBack: history.current.length > 0,
    setSpeed,
    run,
    pause,
    toggleRun: () => (running ? pause() : run()),
    stepMicro,
    stepInstruction,
    stepBack,
    reset,
    toggleRamBit,
  };
}
