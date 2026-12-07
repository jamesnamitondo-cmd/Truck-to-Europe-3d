/**
 * Garage & Truck Dealership Modal
 * Allows switching between Euro Cabover and American Conventional trucks,
 * custom paint jobs, performance upgrades, and chassis repairs.
 */

import React from 'react';
import { TruckType } from '../types/game';
import { X, Wrench, Fuel, Palette, Gauge, Check } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';

interface GarageModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTruckType: TruckType;
  currentTruckColor: string;
  playerCash: number;
  truckHealth: number;
  fuelLiters: number;
  maxFuelLiters: number;
  onSelectTruck: (type: TruckType) => void;
  onSelectColor: (color: string) => void;
  onRepair: () => void;
  onRefuelFull: () => void;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  isOpen,
  onClose,
  currentTruckType,
  currentTruckColor,
  playerCash,
  truckHealth,
  fuelLiters,
  maxFuelLiters,
  onSelectTruck,
  onSelectColor,
  onRepair,
  onRefuelFull
}) => {
  if (!isOpen) return null;

  const paintColors = [
    { name: 'Royal Sapphire', hex: '#2563eb' },
    { name: 'Ferrari Crimson', hex: '#dc2626' },
    { name: 'Stealth Onyx', hex: '#18181b' },
    { name: 'Desert Gold', hex: '#d97706' },
    { name: 'Alpine White', hex: '#f8fafc' },
    { name: 'Nordic Forest', hex: '#15803d' }
  ];

  const repairCost = Math.round((100 - truckHealth) * 25);
  const refuelCost = Math.round((maxFuelLiters - fuelLiters) * 1.8);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6 text-white max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-black tracking-wide text-amber-400">
              TRUCK GARAGE & WORKSHOP
            </h2>
            <p className="text-xs text-slate-400">
              Fleet Management, Customization & Fleet Maintenance
            </p>
          </div>
          <div className="flex items-center gap-4">
            <div className="text-right">
              <div className="text-xs text-slate-400">BANK BALANCE</div>
              <div className="text-lg font-mono font-black text-emerald-400">
                ${playerCash.toLocaleString()}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* 1. TRUCK FLEET SELECTION */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3">
            Select Active Tractor Unit
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Euro Cabover */}
            <div
              onClick={() => {
                onSelectTruck('euro_cabover');
                soundEngine.playGearShift();
              }}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                currentTruckType === 'euro_cabover'
                  ? 'border-sky-500 bg-sky-950/40'
                  : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
              }`}
            >
              <div className="flex justify-between items-start">
                <span className="font-bold text-slate-100">Euro V8 Cabover</span>
                {currentTruckType === 'euro_cabover' && (
                  <span className="text-[10px] font-bold bg-sky-500 text-slate-950 px-2 py-0.5 rounded">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Aerodynamic 6x4 tractor chassis, tight turning radius, optimal for city deliveries.
              </p>
              <div className="flex gap-4 mt-3 text-[11px] text-slate-300 font-mono">
                <span>540 HP</span>
                <span>2,600 Nm</span>
                <span>12-Speed Dual</span>
              </div>
            </div>

            {/* American Conventional */}
            <div
              onClick={() => {
                onSelectTruck('american_conventional');
                soundEngine.playGearShift();
              }}
              className={`p-4 rounded-xl border-2 cursor-pointer transition-all ${
                currentTruckType === 'american_conventional'
                  ? 'border-sky-500 bg-sky-950/40'
                  : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
              }`}
            >
              <div className="flex justify-between items-start">
                <span className="font-bold text-slate-100">American Long-Nose 389</span>
                {currentTruckType === 'american_conventional' && (
                  <span className="text-[10px] font-bold bg-sky-500 text-slate-950 px-2 py-0.5 rounded">
                    ACTIVE
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400 mt-1">
                Classic long-hood styling with twin vertical chrome stacks, high torque for heavy freight.
              </p>
              <div className="flex gap-4 mt-3 text-[11px] text-slate-300 font-mono">
                <span>600 HP</span>
                <span>2,850 Nm</span>
                <span>Twin Stacks</span>
              </div>
            </div>
          </div>
        </div>

        {/* 2. CUSTOM PAINT JOBS */}
        <div className="mt-5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-1.5">
            <Palette className="w-3.5 h-3.5 text-amber-400" />
            <span>Cab Paint Color</span>
          </h3>
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {paintColors.map((color) => (
              <button
                key={color.hex}
                onClick={() => onSelectColor(color.hex)}
                className={`flex flex-col items-center gap-1.5 p-2 rounded-xl border cursor-pointer active:scale-95 transition-all ${
                  currentTruckColor === color.hex
                    ? 'border-white bg-slate-800 shadow'
                    : 'border-slate-800 bg-slate-900/60 hover:border-slate-700'
                }`}
              >
                <span
                  className="w-7 h-7 rounded-full shadow-inner border border-white/20"
                  style={{ backgroundColor: color.hex }}
                ></span>
                <span className="text-[10px] text-slate-300 text-center truncate w-full">
                  {color.name}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* 3. MAINTENANCE & REPAIRS */}
        <div className="mt-6 pt-5 border-t border-slate-800">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-300 mb-3 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-emerald-400" />
            <span>Service & Maintenance</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Repair */}
            <div className="p-3 bg-slate-800/50 border border-slate-700/80 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">CHASSIS HEALTH</div>
                <div className="text-sm font-bold text-slate-100">{truckHealth}% Condition</div>
              </div>
              <button
                onClick={onRepair}
                disabled={truckHealth >= 100 || playerCash < repairCost}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer active:scale-95 transition-transform"
              >
                Repair (${repairCost})
              </button>
            </div>

            {/* Refuel Full */}
            <div className="p-3 bg-slate-800/50 border border-slate-700/80 rounded-xl flex items-center justify-between">
              <div>
                <div className="text-xs text-slate-400">DIESEL TANK</div>
                <div className="text-sm font-bold text-slate-100">
                  {fuelLiters} / {maxFuelLiters} L
                </div>
              </div>
              <button
                onClick={onRefuelFull}
                disabled={fuelLiters >= maxFuelLiters || playerCash < refuelCost}
                className="bg-amber-600 hover:bg-amber-500 disabled:bg-slate-700 text-white text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer active:scale-95 transition-transform"
              >
                Fill Tank (${refuelCost})
              </button>
            </div>
          </div>
        </div>

        {/* Close CTA */}
        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="bg-sky-600 hover:bg-sky-500 text-white font-bold px-6 py-2.5 rounded-xl text-sm shadow cursor-pointer active:scale-95 transition-transform"
          >
            Back to Road
          </button>
        </div>
      </div>
    </div>
  );
};
