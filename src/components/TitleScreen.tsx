/**
 * Title Screen Game Shell for Realistic Truck Simulator Mobile
 * Follows Game Craft directives:
 * - Bespoke inline SVG title lockup over negative space
 * - Primary Start CTA (supports Space / Enter)
 * - Single flat control-hint line
 * - Quick setup (Euro vs American truck, starting weather)
 */

import React, { useEffect } from 'react';
import { TruckType, WeatherType } from '../types/game';
import { Play } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import { PWAInstallButton } from './PWAInstallButton';

interface TitleScreenProps {
  onStartGame: () => void;
  truckType: TruckType;
  onSelectTruckType: (type: TruckType) => void;
  weather: WeatherType;
  onSelectWeather: (weather: WeatherType) => void;
  playerCash: number;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  onStartGame,
  truckType,
  onSelectTruckType,
  weather,
  onSelectWeather,
  playerCash
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'Enter') {
        soundEngine.resume();
        soundEngine.playIgnition(true);
        onStartGame();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onStartGame]);

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-between p-5 sm:p-8 bg-gradient-to-t from-slate-950/85 via-transparent to-slate-950/55 pointer-events-auto select-none text-white font-sans">
      {/* Top Bar: Fleet Status & Hero Lockup */}
      <div className="flex flex-col gap-4 max-w-6xl mx-auto w-full">
        <div className="flex justify-between items-center w-full gap-2">
          <div className="flex items-center gap-2 bg-slate-900/80 border border-slate-700/80 px-3 py-1.5 rounded-lg">
            <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
            <span className="text-xs font-bold tracking-wider text-slate-200 uppercase">
              3GB RAM Optimized · Ready to Drive
            </span>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <div className="bg-slate-900/80 border border-slate-700/80 px-3 py-1.5 rounded-lg text-right">
              <span className="text-[10px] text-slate-400 uppercase tracking-widest mr-2">Bank:</span>
              <span className="font-mono font-bold text-emerald-400">${playerCash.toLocaleString()}</span>
            </div>
          </div>
        </div>

        {/* Top-Center Hero Title Lockup leaving center viewport open for live 3D truck */}
        <div className="flex flex-col items-center text-center mt-1">
          <div className="flex items-center gap-3">
            <svg className="w-11 h-11 text-sky-400 drop-shadow-[0_0_20px_rgba(56,189,248,0.55)]" viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M6 46V22C6 19.8 7.8 18 10 18H36L46 28V46H6Z" fill="rgba(14,165,233,0.18)" />
              <path d="M34 22L42 29H34V22Z" fill="rgba(56,189,248,0.45)" />
              <line x1="2" y1="46" x2="62" y2="46" stroke="#94a3b8" strokeWidth="3" />
              <circle cx="16" cy="46" r="6" fill="#1e293b" stroke="#38bdf8" strokeWidth="2.5" />
              <circle cx="48" cy="46" r="6" fill="#1e293b" stroke="#38bdf8" strokeWidth="2.5" />
              <circle cx="56" cy="46" r="6" fill="#1e293b" stroke="#38bdf8" strokeWidth="2.5" />
              <line x1="30" y1="12" x2="30" y2="20" stroke="#f8fafc" strokeWidth="2" />
            </svg>
            <h1 className="text-2xl sm:text-4xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-sky-300 via-white to-amber-300 uppercase drop-shadow">
              Realistic Truck Simulator
            </h1>
          </div>
          <div className="text-[11px] sm:text-xs font-semibold tracking-widest text-sky-200/90 uppercase mt-1">
            Heavy Freight · Dynamic Weather · Articulated Physics
          </div>
        </div>
      </div>

      {/* Bottom Launch Dock */}
      <div className="flex flex-col items-center justify-end text-center max-w-3xl mx-auto w-full">
        {/* Quick Setup Pill Row */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {/* Truck Selector */}
          <div className="flex bg-slate-900/90 border border-slate-700 rounded-xl p-1">
            <button
              onClick={() => onSelectTruckType('euro_cabover')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                truckType === 'euro_cabover'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Euro Cabover
            </button>
            <button
              onClick={() => onSelectTruckType('american_conventional')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                truckType === 'american_conventional'
                  ? 'bg-sky-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              American 389
            </button>
          </div>

          {/* Weather Selector */}
          <div className="flex bg-slate-900/90 border border-slate-700 rounded-xl p-1">
            {(['clear', 'rain', 'sunset', 'night'] as WeatherType[]).map((w) => (
              <button
                key={w}
                onClick={() => onSelectWeather(w)}
                className={`px-2.5 py-1.5 rounded-lg text-xs capitalize font-bold transition-all cursor-pointer ${
                  weather === w
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {w}
              </button>
            ))}
          </div>
        </div>

        {/* Primary Start CTA */}
        <button
          onClick={() => {
            soundEngine.resume();
            soundEngine.playIgnition(true);
            onStartGame();
          }}
          className="mt-4 flex items-center gap-3 bg-gradient-to-r from-sky-500 to-emerald-500 hover:from-sky-400 hover:to-emerald-400 text-slate-950 px-8 py-3.5 rounded-2xl font-black text-base sm:text-lg shadow-2xl shadow-sky-500/30 cursor-pointer active:scale-95 transition-all"
        >
          <Play className="w-5 h-5 fill-current" />
          <span>START DRIVING</span>
        </button>

        <div className="mt-2 mb-3 text-[11px] text-slate-300">
          Press <kbd className="bg-slate-800 px-1.5 py-0.5 rounded border border-slate-600 text-slate-200">Space</kbd> or <kbd className="bg-slate-800 px-1.5 py-0.5 rounded border border-slate-600 text-slate-200">Enter</kbd> to Launch
        </div>
      </div>

      {/* Bottom Flat Control-Hint Line (Game Craft Requirement) */}
      <div className="max-w-4xl mx-auto w-full text-center text-xs text-slate-400 pt-4 border-t border-slate-800/80">
        <span className="font-mono text-slate-300">WASD / Touch Wheel Move</span> ·{' '}
        <span className="font-mono text-slate-300">Space Brake</span> ·{' '}
        <span className="font-mono text-slate-300">E Engine</span> ·{' '}
        <span className="font-mono text-slate-300">C Camera</span> ·{' '}
        <span className="font-mono text-slate-300">H Horn</span> ·{' '}
        <span className="font-mono text-slate-300">L Lights</span>
      </div>
    </div>
  );
};
