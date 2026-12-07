/**
 * Delivery Mission Completion & Payout Modal
 */

import React from 'react';
import { DeliveryJob } from '../types/game';
import { Award, CheckCircle, DollarSign, ArrowRight } from 'lucide-react';

interface MissionCompleteModalProps {
  job: DeliveryJob | null;
  cargoDamage: number;
  onCollectPayout: () => void;
}

export const MissionCompleteModal: React.FC<MissionCompleteModalProps> = ({
  job,
  cargoDamage,
  onCollectPayout
}) => {
  if (!job) return null;

  const baseReward = job.rewardCash;
  const damagePenalty = Math.round(baseReward * (cargoDamage / 100) * 0.7);
  const finalReward = Math.max(100, baseReward - damagePenalty);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80">
      <div className="relative w-full max-w-md bg-slate-900 border-2 border-emerald-500 rounded-2xl shadow-2xl p-6 text-white text-center">
        <div className="w-16 h-16 rounded-full bg-emerald-500/20 border-2 border-emerald-400 mx-auto flex items-center justify-center text-emerald-400 mb-4 shadow-lg shadow-emerald-950">
          <Award className="w-9 h-9" />
        </div>

        <h2 className="text-2xl font-black text-slate-100 tracking-tight">
          DELIVERY COMPLETED!
        </h2>
        <p className="text-xs text-emerald-400 font-bold uppercase tracking-widest mt-1">
          Cargo Safely Docked at Destination
        </p>

        {/* Cargo Summary */}
        <div className="mt-5 p-4 rounded-xl bg-slate-800/60 border border-slate-700/80 text-left space-y-2 text-xs">
          <div className="flex justify-between text-slate-300">
            <span>Contract:</span>
            <span className="font-bold text-white">{job.title}</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Distance Traveled:</span>
            <span className="font-mono">{job.distanceKm} km</span>
          </div>
          <div className="flex justify-between text-slate-300">
            <span>Cargo Condition:</span>
            <span className={`font-bold ${cargoDamage > 10 ? 'text-amber-400' : 'text-emerald-400'}`}>
              {100 - cargoDamage}% Perfect
            </span>
          </div>
          {damagePenalty > 0 && (
            <div className="flex justify-between text-red-400">
              <span>Damage Deductions:</span>
              <span>-${damagePenalty.toLocaleString()}</span>
            </div>
          )}
          <div className="pt-2 border-t border-slate-700 flex justify-between items-center text-sm">
            <span className="font-bold text-slate-200">Total Net Payout:</span>
            <span className="text-xl font-black font-mono text-emerald-400">
              +${finalReward.toLocaleString()}
            </span>
          </div>
        </div>

        {/* Action Button */}
        <button
          onClick={onCollectPayout}
          className="mt-6 w-full py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black rounded-xl text-sm shadow-lg cursor-pointer active:scale-95 transition-transform"
        >
          Collect Earnings & Return to Road
        </button>
      </div>
    </div>
  );
};
