/**
 * Mobile-First Truck Simulator HUD & Touch Control Interface
 * Conforms to Three.js UX directives:
 * - Unobstructed central 3D viewport
 * - Collapsible bottom dock
 * - Low-occlusion perimeter instruments
 * - Zero backdrop-blur over active WebGL canvas
 * - Touch-optimized virtual steering wheel, realistic pedals, gear selector
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  TruckTelemetry,
  CameraView,
  SteeringControlMode,
  DeliveryJob,
  GameSettings
} from '../types/game';
import {
  Gauge,
  Fuel,
  Volume2,
  Camera,
  Flame,
  Wind,
  Wrench,
  Navigation,
  ChevronDown,
  ChevronUp,
  SlidersHorizontal,
  Briefcase,
  Warehouse,
  Play,
  RotateCcw
} from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';

interface HUDProps {
  telemetry: TruckTelemetry;
  activeJob: DeliveryJob | null;
  settings: GameSettings;
  fps: number;
  inGasStation: boolean;
  inLoadingBay: boolean;
  onSetSteer: (val: number) => void;
  onSetThrottle: (val: number) => void;
  onSetBrake: (val: number) => void;
  onSetHandbrake: (val: boolean) => void;
  onToggleEngine: () => void;
  onShiftGear: (delta: number) => void;
  onToggleAutoManual: () => void;
  onToggleHeadlights: () => void;
  onToggleHighBeams: () => void;
  onToggleHazards: () => void;
  onToggleLeftIndicator: () => void;
  onToggleRightIndicator: () => void;
  onToggleWipers: () => void;
  onCycleCamera: () => void;
  onRefuel: () => void;
  onDeliverCargo: () => void;
  onOpenGarage: () => void;
  onOpenJobs: () => void;
  onOpenSettings: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  telemetry,
  activeJob,
  settings,
  fps,
  inGasStation,
  inLoadingBay,
  onSetSteer,
  onSetThrottle,
  onSetBrake,
  onSetHandbrake,
  onToggleEngine,
  onShiftGear,
  onToggleAutoManual,
  onToggleHeadlights,
  onToggleHighBeams,
  onToggleHazards,
  onToggleLeftIndicator,
  onToggleRightIndicator,
  onToggleWipers,
  onCycleCamera,
  onRefuel,
  onDeliverCargo,
  onOpenGarage,
  onOpenJobs,
  onOpenSettings
}) => {
  const [isDockCollapsed, setIsDockCollapsed] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isDraggingWheel, setIsDraggingWheel] = useState(false);
  const [handbrakeActive, setHandbrakeActive] = useState(false);
  const [isHornActive, setIsHornActive] = useState(false);
  const [tiltSteerVal, setTiltSteerVal] = useState(0);
  const [tiltNeedsPermission, setTiltNeedsPermission] = useState(false);
  const tiltZeroOffsetRef = useRef<number>(0);
  const rawTiltRef = useRef<number>(0);

  const wheelRef = useRef<HTMLDivElement>(null);
  const wheelCenterRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // Steering wheel touch drag calculation
  const handleWheelStart = (e: React.TouchEvent | React.MouseEvent) => {
    if (!wheelRef.current) return;
    const rect = wheelRef.current.getBoundingClientRect();
    wheelCenterRef.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2
    };
    setIsDraggingWheel(true);
  };

  const handleWheelMove = useCallback((e: TouchEvent | MouseEvent) => {
    if (!isDraggingWheel) return;
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;

    const dx = clientX - wheelCenterRef.current.x;
    const dy = clientY - wheelCenterRef.current.y;
    let angleDeg = Math.atan2(dy, dx) * (180 / Math.PI) - 90;

    // Normalize between -450 and 450 degrees (1.25 turns lock-to-lock)
    while (angleDeg > 180) angleDeg -= 360;
    while (angleDeg < -180) angleDeg += 360;

    const clampedDeg = Math.max(-420, Math.min(420, angleDeg * 2.5));
    setWheelRotation(clampedDeg);
    const normalizedSteer = clampedDeg / 420;
    onSetSteer(normalizedSteer);
  }, [isDraggingWheel, onSetSteer]);

  const handleWheelEnd = useCallback(() => {
    setIsDraggingWheel(false);
    // Smooth auto-centering
    setWheelRotation(0);
    onSetSteer(0);
  }, [onSetSteer]);

  useEffect(() => {
    if (isDraggingWheel) {
      window.addEventListener('touchmove', handleWheelMove);
      window.addEventListener('touchend', handleWheelEnd);
      window.addEventListener('mousemove', handleWheelMove);
      window.addEventListener('mouseup', handleWheelEnd);
    }
    return () => {
      window.removeEventListener('touchmove', handleWheelMove);
      window.removeEventListener('touchend', handleWheelEnd);
      window.removeEventListener('mousemove', handleWheelMove);
      window.removeEventListener('mouseup', handleWheelEnd);
    };
  }, [isDraggingWheel, handleWheelMove, handleWheelEnd]);

  // Device Tilt Steering Mode (Android/iOS DeviceOrientationEvent)
  useEffect(() => {
    if (settings.controlMode !== 'tilt') {
      setTiltSteerVal(0);
      setTiltNeedsPermission(false);
      return;
    }

    const DeviceOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DeviceOrient && typeof DeviceOrient.requestPermission === 'function') {
      setTiltNeedsPermission(true);
    }

    const handleOrientation = (e: DeviceOrientationEvent) => {
      const angle = window.screen?.orientation?.angle ?? 0;
      let rawDeg = 0;
      if (angle === 90) {
        rawDeg = -(e.beta ?? 0);
      } else if (angle === 270 || angle === -90) {
        rawDeg = e.beta ?? 0;
      } else {
        rawDeg = -(e.gamma ?? 0);
      }

      rawTiltRef.current = rawDeg;
      const adjusted = rawDeg - tiltZeroOffsetRef.current;
      const deadzone = 2.5;
      let norm = 0;
      if (Math.abs(adjusted) > deadzone) {
        const effective = adjusted - Math.sign(adjusted) * deadzone;
        norm = Math.max(-1, Math.min(1, (effective / 28) * settings.steeringSensitivity));
      }
      setTiltSteerVal(norm);
      onSetSteer(norm);
    };

    window.addEventListener('deviceorientation', handleOrientation);
    return () => {
      window.removeEventListener('deviceorientation', handleOrientation);
      onSetSteer(0);
    };
  }, [settings.controlMode, settings.steeringSensitivity, onSetSteer]);

  const handleEnableTiltPermission = async () => {
    const DeviceOrient = window.DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<'granted' | 'denied'>;
    };
    if (DeviceOrient?.requestPermission) {
      try {
        const res = await DeviceOrient.requestPermission();
        if (res === 'granted') {
          setTiltNeedsPermission(false);
        }
      } catch {
        // Ignore
      }
    }
  };

  const handleRecenterTilt = () => {
    tiltZeroOffsetRef.current = rawTiltRef.current;
    setTiltSteerVal(0);
    onSetSteer(0);
  };

  // Horn action
  const handleHornDown = () => {
    setIsHornActive(true);
    soundEngine.playAirHorn(true);
  };
  const handleHornUp = () => {
    setIsHornActive(false);
    soundEngine.playAirHorn(false);
  };

  // Toggle Handbrake
  const toggleHandbrake = () => {
    const next = !handbrakeActive;
    setHandbrakeActive(next);
    onSetHandbrake(next);
    soundEngine.playAirBrakeHiss();
  };

  const displaySpeed = settings.metricUnits
    ? `${telemetry.speedKmh} km/h`
    : `${Math.round(telemetry.speedKmh * 0.621371)} mph`;

  return (
    <div className="absolute inset-0 pointer-events-none select-none overflow-hidden font-sans text-white">
      {/* 1. TOP HEADER / PERIMETER STATUS CLUSTER */}
      <div className="absolute top-0 left-0 right-0 p-3 flex justify-between items-start pointer-events-auto">
        {/* Top Left: App Title, FPS, and Quick Action Nav */}
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 bg-slate-900/90 border border-slate-700/80 px-3 py-1.5 rounded-lg shadow-lg">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            <span className="font-bold tracking-wide text-xs sm:text-sm text-slate-100">
              TRUCK SIMULATOR MOBILE
            </span>
            {settings.showFps && (
              <span className="text-[11px] font-mono text-emerald-400 bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800">
                {fps} FPS
              </span>
            )}
          </div>

          {/* Quick Menu Buttons: Garage, Job Market, Settings */}
          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenJobs}
              className="flex items-center gap-1 bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 px-2.5 py-1 rounded text-xs font-semibold text-sky-400 shadow cursor-pointer active:scale-95 transition-transform"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Jobs</span>
            </button>
            <button
              onClick={onOpenGarage}
              className="flex items-center gap-1 bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 px-2.5 py-1 rounded text-xs font-semibold text-amber-400 shadow cursor-pointer active:scale-95 transition-transform"
            >
              <Warehouse className="w-3.5 h-3.5" />
              <span>Garage</span>
            </button>
            <button
              onClick={onOpenSettings}
              className="flex items-center gap-1 bg-slate-800/90 hover:bg-slate-700 border border-slate-600/80 px-2.5 py-1 rounded text-xs font-semibold text-slate-300 shadow cursor-pointer active:scale-95 transition-transform"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Options</span>
            </button>
          </div>
        </div>

        {/* Top Right: GPS Mini-Map & Active Delivery Card */}
        <div className="flex flex-col items-end gap-2">
          {/* Active Job Card */}
          {activeJob ? (
            <div className="bg-slate-900/90 border border-emerald-600/60 px-3 py-1.5 rounded-lg shadow-lg flex items-center gap-2 max-w-xs">
              <Navigation className="w-4 h-4 text-emerald-400" />
              <div className="text-right">
                <div className="text-[11px] font-bold text-emerald-400 truncate">
                  {activeJob.title}
                </div>
                <div className="text-[10px] text-slate-300">
                  To: {activeJob.destination} · ${(activeJob.rewardCash).toLocaleString()}
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-slate-900/80 border border-slate-700/80 px-2.5 py-1 rounded-lg text-[11px] text-slate-400">
              Free Roam · Take a Job
            </div>
          )}

          {/* Mini-Radar / GPS Compass */}
          <div className="relative w-24 h-24 bg-slate-950/90 border border-sky-600/50 rounded-full shadow-lg flex items-center justify-center overflow-hidden">
            <div className="absolute inset-0 bg-[radial-gradient(#0369a1_1px,transparent_1px)] [background-size:12px_12px] opacity-40"></div>
            {/* Compass Rings */}
            <div className="w-16 h-16 rounded-full border border-sky-500/20"></div>
            <div className="w-8 h-8 rounded-full border border-sky-500/30"></div>
            {/* Player Truck Icon */}
            <div className="w-3 h-5 bg-sky-400 rounded-sm border border-white shadow-md"></div>
            {/* North Indicator */}
            <span className="absolute top-1 text-[9px] font-bold text-sky-400">N</span>
          </div>
        </div>
      </div>

      {/* 2. DOCKING & REFUEL FLOATING NOTIFICATIONS */}
      {inGasStation && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 pointer-events-auto bg-amber-950/95 border-2 border-amber-500 p-3 rounded-xl shadow-2xl flex items-center gap-3">
          <Fuel className="w-7 h-7 text-amber-400" />
          <div>
            <div className="font-bold text-amber-200 text-sm">DIESEL REFUEL ZONE</div>
            <div className="text-xs text-amber-300">Fuel: {telemetry.fuelLiters} / {telemetry.maxFuelLiters} L</div>
          </div>
          <button
            onClick={onRefuel}
            className="bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold px-3 py-1.5 rounded-lg text-xs cursor-pointer active:scale-95 transition-transform"
          >
            Refuel (+$100)
          </button>
        </div>
      )}

      {inLoadingBay && activeJob && (
        <div className="absolute top-24 left-1/2 -translate-x-1/2 pointer-events-auto bg-emerald-950/95 border-2 border-emerald-500 p-3 rounded-xl shadow-2xl flex items-center gap-3">
          <Warehouse className="w-7 h-7 text-emerald-400" />
          <div>
            <div className="font-bold text-emerald-200 text-sm">LOADING BAY DOCKED</div>
            <div className="text-xs text-emerald-300">Reward: ${(activeJob.rewardCash).toLocaleString()}</div>
          </div>
          <button
            onClick={onDeliverCargo}
            className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold px-4 py-2 rounded-lg text-xs cursor-pointer active:scale-95 transition-transform shadow"
          >
            Unload & Get Paid
          </button>
        </div>
      )}

      {/* 3. CENTRAL TOP: DIGITAL & ANALOG INSTRUMENT CLUSTER */}
      <div className="absolute top-14 left-1/2 -translate-x-1/2 pointer-events-auto flex items-center gap-4 bg-slate-950/90 border border-slate-700/80 px-4 py-2 rounded-2xl shadow-2xl">
        {/* Speedometer */}
        <div className="flex flex-col items-center">
          <div className="text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-tighter text-sky-400">
            {settings.metricUnits ? telemetry.speedKmh : Math.round(telemetry.speedKmh * 0.621371)}
          </div>
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
            {settings.metricUnits ? 'KM/H' : 'MPH'}
          </div>
        </div>

        {/* Central Gear & RPM */}
        <div className="flex flex-col items-center border-x border-slate-800 px-3">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-bold text-slate-400">GEAR</span>
            <span className="text-xl sm:text-2xl font-black font-mono text-amber-400 bg-amber-950/40 px-2 py-0.5 rounded border border-amber-600/40">
              {telemetry.gear === 0 ? 'N' : telemetry.gear < 0 ? 'R' : `${telemetry.gear}${telemetry.isAutomatic ? 'A' : 'M'}`}
            </span>
          </div>
          <div className="flex items-center gap-1 mt-1 text-[11px] font-mono text-emerald-400">
            <span>{telemetry.rpm}</span>
            <span className="text-[9px] text-slate-500">RPM</span>
          </div>
        </div>

        {/* Air & Fuel Gauges */}
        <div className="flex flex-col gap-1 text-[11px] min-w-[70px]">
          <div className="flex items-center justify-between text-sky-300">
            <span className="text-[10px] text-slate-400">AIR</span>
            <span className={`font-mono tabular-nums font-bold ${telemetry.airPressureBar < 4.5 ? 'text-red-400' : ''}`}>
              {telemetry.airPressureBar} Bar
            </span>
          </div>
          <div className="flex items-center justify-between text-amber-300">
            <span className="text-[10px] text-slate-400">FUEL</span>
            <span className="font-mono font-bold">{telemetry.fuelLiters} L</span>
          </div>
        </div>
      </div>

      {/* 4. AUXILIARY TRUCK SWITCHES (Lights, Wipers, Horn, Cam, Engine Key) */}
      <div className="absolute left-3 top-32 flex flex-col gap-2 pointer-events-auto">
        {/* Engine Start/Stop Key */}
        <button
          onClick={onToggleEngine}
          className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold text-[9px] border shadow-lg cursor-pointer active:scale-95 transition-all ${
            telemetry.isEngineRunning
              ? 'bg-emerald-600 border-emerald-400 text-white shadow-emerald-900/50'
              : 'bg-red-950/80 border-red-600 text-red-300'
          }`}
        >
          <Play className="w-4 h-4" />
          <span>{telemetry.isEngineRunning ? 'RUN' : 'START'}</span>
        </button>

        {/* Headlights */}
        <button
          onClick={onToggleHeadlights}
          className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold text-[9px] border shadow cursor-pointer active:scale-95 transition-all ${
            telemetry.headlights
              ? 'bg-amber-500 border-amber-300 text-slate-950'
              : 'bg-slate-800/90 border-slate-600 text-slate-300'
          }`}
        >
          <Flame className="w-4 h-4" />
          <span>LIGHTS</span>
        </button>

        {/* Wipers */}
        <button
          onClick={onToggleWipers}
          className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold text-[9px] border shadow cursor-pointer active:scale-95 transition-all ${
            telemetry.wipers
              ? 'bg-sky-600 border-sky-400 text-white'
              : 'bg-slate-800/90 border-slate-600 text-slate-300'
          }`}
        >
          <Wind className="w-4 h-4" />
          <span>WIPER</span>
        </button>

        {/* Air Horn */}
        <button
          onMouseDown={handleHornDown}
          onMouseUp={handleHornUp}
          onTouchStart={handleHornDown}
          onTouchEnd={handleHornUp}
          className={`w-12 h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold text-[9px] border shadow cursor-pointer active:scale-95 transition-all ${
            isHornActive ? 'bg-amber-600 border-amber-300' : 'bg-slate-800/90 border-slate-600 text-slate-300'
          }`}
        >
          <Volume2 className="w-4 h-4" />
          <span>HORN</span>
        </button>

        {/* Camera Toggle */}
        <button
          onClick={onCycleCamera}
          className="w-12 h-12 rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold text-[9px] bg-slate-800/90 hover:bg-slate-700 border border-slate-600 text-sky-300 shadow cursor-pointer active:scale-95 transition-all"
        >
          <Camera className="w-4 h-4" />
          <span>VIEW</span>
        </button>
      </div>

      {/* 5. COLLAPSIBLE BOTTOM CONTROL DOCK (Three.js Skill Directive) */}
      <div
        className={`absolute bottom-3 left-1/2 -translate-x-1/2 w-full max-w-5xl px-3 transition-transform duration-300 pointer-events-auto ${
          isDockCollapsed ? 'translate-y-[calc(100%-36px)]' : 'translate-y-0'
        }`}
      >
        {/* Collapse / Expand Tab Button */}
        <div className="flex justify-center -mb-1">
          <button
            onClick={() => setIsDockCollapsed(!isDockCollapsed)}
            className="flex items-center gap-1.5 bg-slate-900/95 border-t border-x border-slate-600/80 px-4 py-1 rounded-t-lg text-xs font-semibold text-slate-300 hover:text-white cursor-pointer shadow-lg"
          >
            {isDockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Mobile Controls</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Controls (Cinema View)</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Content Shell */}
        <div className="bg-slate-950/90 border border-slate-700/80 p-3 rounded-2xl shadow-2xl flex items-center justify-between gap-4">
          {/* LEFT: Steering Mode (Virtual Wheel or Touch Buttons) */}
          <div className="flex items-center gap-4">
            {settings.controlMode === 'wheel' ? (
              <div
                ref={wheelRef}
                onMouseDown={handleWheelStart}
                onTouchStart={handleWheelStart}
                className="relative w-32 h-32 sm:w-36 sm:h-36 rounded-full bg-slate-900 border-4 border-slate-700 shadow-2xl flex items-center justify-center cursor-grab active:cursor-grabbing touch-none"
                style={{
                  transform: `rotate(${wheelRotation}deg)`,
                  transition: isDraggingWheel ? 'none' : 'transform 0.2s ease-out'
                }}
              >
                {/* Wheel Rim & Spokes */}
                <div className="w-24 h-24 rounded-full border-4 border-slate-600 flex items-center justify-center">
                  <div className="w-10 h-10 rounded-full bg-slate-800 border-2 border-slate-500 flex items-center justify-center">
                    <span className="font-bold text-[10px] text-sky-400">TRUCK</span>
                  </div>
                </div>
                {/* 3 Wheel Spokes */}
                <div className="absolute w-1 h-full bg-slate-600/70"></div>
                <div className="absolute h-1 w-full bg-slate-600/70"></div>
                {/* Top Center Wheel Stripe Indicator */}
                <div className="absolute top-0 w-3 h-2 bg-red-500 rounded-sm"></div>
              </div>
            ) : settings.controlMode === 'tilt' ? (
              <div className="flex flex-col items-center gap-2 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2.5 min-w-[144px]">
                <div className="flex items-center justify-between w-full text-[10px] font-bold text-sky-400 uppercase tracking-wider">
                  <span>Tilt Steer</span>
                  <button
                    onClick={handleRecenterTilt}
                    className="flex items-center gap-1 text-[10px] text-slate-300 hover:text-white bg-slate-800 px-1.5 py-0.5 rounded border border-slate-600 cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Zero</span>
                  </button>
                </div>
                <div className="relative w-28 h-3 bg-slate-800 rounded-full border border-slate-600 overflow-hidden">
                  <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-500 -translate-x-1/2" />
                  <div
                    className="absolute top-0.5 bottom-0.5 w-4 rounded-full bg-sky-400 transition-transform duration-75"
                    style={{
                      left: 'calc(50% - 8px)',
                      transform: `translateX(${-tiltSteerVal * 44}px)`
                    }}
                  />
                </div>
                {tiltNeedsPermission ? (
                  <button
                    onClick={handleEnableTiltPermission}
                    className="text-[10px] font-bold bg-sky-600 hover:bg-sky-500 text-white px-2 py-1 rounded cursor-pointer"
                  >
                    Allow Motion Sensor
                  </button>
                ) : (
                  <span className="text-[10px] text-slate-400">Tilt device left / right</span>
                )}
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  onMouseDown={() => onSetSteer(1)}
                  onMouseUp={() => onSetSteer(0)}
                  onMouseLeave={() => onSetSteer(0)}
                  onTouchStart={() => onSetSteer(1)}
                  onTouchEnd={() => onSetSteer(0)}
                  onTouchCancel={() => onSetSteer(0)}
                  className="w-16 h-24 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-black text-xl text-sky-400 cursor-pointer active:scale-95 transition-transform touch-none"
                >
                  ◀
                </button>
                <button
                  onMouseDown={() => onSetSteer(-1)}
                  onMouseUp={() => onSetSteer(0)}
                  onMouseLeave={() => onSetSteer(0)}
                  onTouchStart={() => onSetSteer(-1)}
                  onTouchEnd={() => onSetSteer(0)}
                  onTouchCancel={() => onSetSteer(0)}
                  className="w-16 h-24 bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded-xl font-black text-xl text-sky-400 cursor-pointer active:scale-95 transition-transform touch-none"
                >
                  ▶
                </button>
              </div>
            )}

            {/* Handbrake Toggle */}
            <button
              onClick={toggleHandbrake}
              className={`w-14 h-20 rounded-xl border flex flex-col items-center justify-center gap-1 font-bold text-[10px] shadow-lg cursor-pointer active:scale-95 transition-all ${
                handbrakeActive
                  ? 'bg-red-600 border-red-400 text-white shadow-red-900/60'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
              }`}
            >
              <span className="text-base">Ⓟ</span>
              <span>PARK</span>
            </button>
          </div>

          {/* CENTER: Transmission Selector (Auto/Manual + Gear Shifter) */}
          <div className="hidden sm:flex flex-col items-center gap-1.5 bg-slate-900/80 border border-slate-700/80 px-3 py-2 rounded-xl">
            <div className="flex items-center gap-2">
              <button
                onClick={onToggleAutoManual}
                className="text-[10px] font-bold text-sky-400 bg-sky-950/60 border border-sky-800 px-2 py-0.5 rounded cursor-pointer hover:bg-sky-900/60"
              >
                {telemetry.isAutomatic ? 'MODE: AUTO' : 'MODE: MANUAL'}
              </button>
            </div>
            <div className="flex items-center gap-1 mt-1">
              <button
                onClick={() => onShiftGear(-1)}
                className="w-8 h-8 rounded bg-slate-800 border border-slate-600 font-black text-sm text-slate-200 active:scale-95"
              >
                -
              </button>
              <div className="w-10 text-center font-mono font-black text-amber-400 text-base">
                {telemetry.gear === 0 ? 'N' : telemetry.gear < 0 ? 'R' : telemetry.gear}
              </div>
              <button
                onClick={() => onShiftGear(1)}
                className="w-8 h-8 rounded bg-slate-800 border border-slate-600 font-black text-sm text-slate-200 active:scale-95"
              >
                +
              </button>
            </div>
          </div>

          {/* RIGHT: Accelerator & Brake Pedals */}
          <div className="flex items-end gap-3">
            {/* Brake / Reverse Pedal */}
            <div className="flex flex-col items-center gap-1">
              <button
                onMouseDown={() => onSetBrake(1)}
                onMouseUp={() => onSetBrake(0)}
                onTouchStart={() => onSetBrake(1)}
                onTouchEnd={() => onSetBrake(0)}
                className="w-16 h-28 sm:w-20 sm:h-32 rounded-xl bg-gradient-to-t from-red-950 via-slate-900 to-slate-800 border-2 border-red-600/80 shadow-2xl flex flex-col items-center justify-between py-3 cursor-pointer active:scale-95 active:border-red-400 transition-transform touch-none"
              >
                <div className="w-8 h-1 bg-red-500/60 rounded"></div>
                <div className="font-black text-xs sm:text-sm text-red-400 tracking-wider">
                  BRAKE
                </div>
                <div className="w-8 h-1 bg-red-500/60 rounded"></div>
              </button>
            </div>

            {/* Throttle Accelerator Pedal */}
            <div className="flex flex-col items-center gap-1">
              <button
                onMouseDown={() => onSetThrottle(1)}
                onMouseUp={() => onSetThrottle(0)}
                onTouchStart={() => onSetThrottle(1)}
                onTouchEnd={() => onSetThrottle(0)}
                className="w-14 h-32 sm:w-16 sm:h-36 rounded-xl bg-gradient-to-t from-emerald-950 via-slate-900 to-slate-800 border-2 border-emerald-600/80 shadow-2xl flex flex-col items-center justify-between py-3 cursor-pointer active:scale-95 active:border-emerald-400 transition-transform touch-none"
              >
                <div className="w-6 h-1 bg-emerald-500/60 rounded"></div>
                <div className="font-black text-xs sm:text-sm text-emerald-400 tracking-wider rotate-90 sm:rotate-0">
                  GAS
                </div>
                <div className="w-6 h-1 bg-emerald-500/60 rounded"></div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
