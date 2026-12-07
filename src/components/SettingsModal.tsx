/**
 * Settings & Graphics Optimization Modal
 * Includes 3GB RAM Budget Device Profile (Low preset),
 * Control Schemes, Weather Selector, and Audio Levels.
 */

import React from 'react';
import { GameSettings, GraphicsPreset, SteeringControlMode, WeatherType } from '../types/game';
import { X, CloudRain } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: GameSettings;
  currentWeather: WeatherType;
  onUpdateSettings: (newSettings: Partial<GameSettings>) => void;
  onChangeWeather: (weather: WeatherType) => void;
  onReturnToMenu?: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  currentWeather,
  onUpdateSettings,
  onChangeWeather,
  onReturnToMenu
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="relative w-full max-w-xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6 text-white max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-black tracking-wide text-sky-400">
              SIMULATOR SETTINGS
            </h2>
            <p className="text-xs text-slate-400">
              Graphics Optimization, Controls & Dynamic Weather
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 1. GRAPHICS PRESETS (OPTIMIZED FOR 3GB RAM) */}
        <div className="mt-5">
          <div className="flex items-center justify-between mb-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Graphics Performance Preset
            </h3>
            <span className="text-[10px] text-emerald-400 font-mono">
              3GB RAM Target: Low Preset
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(['low', 'medium', 'high'] as GraphicsPreset[]).map((preset) => (
              <button
                key={preset}
                onClick={() => onUpdateSettings({ graphics: preset })}
                className={`p-3 rounded-xl border text-center cursor-pointer active:scale-95 transition-all ${
                  settings.graphics === preset
                    ? 'border-sky-500 bg-sky-950/40 text-sky-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="uppercase font-bold text-xs">{preset}</div>
                <div className="text-[10px] text-slate-500 mt-1">
                  {preset === 'low' && '3GB RAM / Max FPS'}
                  {preset === 'medium' && 'Balanced PBR'}
                  {preset === 'high' && 'Full Soft Shadows'}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 2. MOBILE CONTROLS */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
            Steering Input Method
          </h3>
          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'wheel', label: 'Virtual Wheel' },
              { id: 'buttons', label: 'Touch Arrows' },
              { id: 'tilt', label: 'Device Tilt' }
            ].map((mode) => (
              <button
                key={mode.id}
                onClick={() => onUpdateSettings({ controlMode: mode.id as SteeringControlMode })}
                className={`p-3 rounded-xl border text-center cursor-pointer active:scale-95 transition-all ${
                  settings.controlMode === mode.id
                    ? 'border-sky-500 bg-sky-950/40 text-sky-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400 hover:border-slate-700'
                }`}
              >
                <div className="text-xs">{mode.label}</div>
              </button>
            ))}
          </div>
        </div>

        {/* 3. TRANSMISSION & SPEED UNITS */}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Transmission
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onUpdateSettings({ transmission: 'automatic' })}
                className={`p-2 rounded-xl border text-xs text-center cursor-pointer ${
                  settings.transmission === 'automatic'
                    ? 'border-sky-500 bg-sky-950/40 text-sky-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400'
                }`}
              >
                12-Spd Auto
              </button>
              <button
                onClick={() => onUpdateSettings({ transmission: 'manual' })}
                className={`p-2 rounded-xl border text-xs text-center cursor-pointer ${
                  settings.transmission === 'manual'
                    ? 'border-sky-500 bg-sky-950/40 text-sky-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400'
                }`}
              >
                Manual
              </button>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2">
              Speedometer Units
            </h3>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => onUpdateSettings({ metricUnits: true })}
                className={`p-2 rounded-xl border text-xs text-center cursor-pointer ${
                  settings.metricUnits
                    ? 'border-sky-500 bg-sky-950/40 text-sky-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400'
                }`}
              >
                km/h
              </button>
              <button
                onClick={() => onUpdateSettings({ metricUnits: false })}
                className={`p-2 rounded-xl border text-xs text-center cursor-pointer ${
                  !settings.metricUnits
                    ? 'border-sky-500 bg-sky-950/40 text-sky-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400'
                }`}
              >
                mph
              </button>
            </div>
          </div>
        </div>

        {/* 4. DYNAMIC WEATHER SELECTOR */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-2 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-sky-400" />
            <span>Atmospheric Weather</span>
          </h3>
          <div className="grid grid-cols-5 gap-1.5">
            {(['clear', 'rain', 'fog', 'sunset', 'night'] as WeatherType[]).map((w) => (
              <button
                key={w}
                onClick={() => onChangeWeather(w)}
                className={`py-2 px-1 rounded-xl border text-center capitalize text-xs cursor-pointer active:scale-95 transition-all ${
                  currentWeather === w
                    ? 'border-amber-500 bg-amber-950/40 text-amber-300 font-bold'
                    : 'border-slate-800 bg-slate-800/40 text-slate-400 hover:border-slate-700'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Footer Actions */}
        <div className="mt-6 pt-4 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            {onReturnToMenu && (
              <button
                onClick={() => {
                  onClose();
                  onReturnToMenu();
                }}
                className="bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold px-4 py-2 rounded-xl text-xs cursor-pointer active:scale-95"
              >
                Main Menu
              </button>
            )}
          </div>
          <button
            onClick={onClose}
            className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-6 py-2 rounded-xl text-xs shadow cursor-pointer active:scale-95"
          >
            Save & Resume
          </button>
        </div>
      </div>
    </div>
  );
};
