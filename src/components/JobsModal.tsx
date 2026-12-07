/**
 * Cargo Delivery Jobs & Freight Market Modal
 * Provides diverse freight contracts with different semi-trailers, weights, and rewards.
 */

import React from 'react';
import { DeliveryJob, TrailerType } from '../types/game';
import { X, Briefcase, Truck, ArrowRight, ShieldAlert, Award } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';

interface JobsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeJob: DeliveryJob | null;
  onAcceptJob: (job: DeliveryJob) => void;
  onCancelJob: () => void;
}

export const availableJobs: DeliveryJob[] = [
  {
    id: 'job_machinery_40ft',
    title: 'Industrial Heavy Machinery',
    cargo: 'ISO Container (Parts & Turbines)',
    trailerType: 'box_cargo',
    origin: 'Trans-Global Freight Depot Bay 1',
    destination: 'East Harbor Logistics Port',
    originPos: [-118, -88],
    destPos: [160, -106],
    distanceKm: 8.5,
    rewardCash: 3200,
    weightTons: 22.4,
    deadlineMinutes: 12
  },
  {
    id: 'job_aviation_fuel',
    title: 'High-Octane Aviation Fuel',
    cargo: 'Pressurized Liquid Kerosene',
    trailerType: 'fuel_tanker',
    origin: 'PetroChem Refinery Depot',
    destination: 'North Mountain Airport',
    originPos: [50, 70],
    destPos: [120, 140],
    distanceKm: 14.2,
    rewardCash: 4800,
    weightTons: 28.6,
    deadlineMinutes: 15
  },
  {
    id: 'job_redwood_timber',
    title: 'Alpine Redwood Timber Logs',
    cargo: 'Rough Cut Forestry Logs',
    trailerType: 'timber_logs',
    origin: 'Blackwood Forest Sawmill',
    destination: 'Trans-Global Freight Depot Bay 1',
    originPos: [-200, 180],
    destPos: [-118, -88],
    distanceKm: 11.0,
    rewardCash: 3900,
    weightTons: 26.0,
    deadlineMinutes: 14
  },
  {
    id: 'job_pharma_cold_chain',
    title: 'Frozen Vaccines & Food Stuffs',
    cargo: 'Temperature Controlled Reefer',
    trailerType: 'refrigerated',
    origin: 'East Harbor Logistics Port',
    destination: 'Downtown Central Hospital',
    originPos: [160, -106],
    destPos: [-118, -88],
    distanceKm: 9.8,
    rewardCash: 4100,
    weightTons: 19.5,
    deadlineMinutes: 10
  }
];

export const JobsModal: React.FC<JobsModalProps> = ({
  isOpen,
  onClose,
  activeJob,
  onAcceptJob,
  onCancelJob
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6 text-white max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-slate-800">
          <div>
            <h2 className="text-xl font-black tracking-wide text-sky-400 flex items-center gap-2">
              <Briefcase className="w-5 h-5 text-sky-400" />
              <span>FREIGHT CONTRACT MARKET</span>
            </h2>
            <p className="text-xs text-slate-400">
              Select a delivery mission to attach trailer & earn cash bonuses
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Active Mission Notice */}
        {activeJob && (
          <div className="mt-4 p-4 rounded-xl bg-emerald-950/40 border border-emerald-600/60 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-emerald-400 uppercase tracking-wider">
                Current Active Contract
              </div>
              <div className="text-sm font-black text-slate-100">{activeJob.title}</div>
              <div className="text-xs text-slate-300">
                Destination: {activeJob.destination} · Reward: ${activeJob.rewardCash.toLocaleString()}
              </div>
            </div>
            <button
              onClick={() => {
                onCancelJob();
                soundEngine.playCoupling();
              }}
              className="bg-red-950/80 hover:bg-red-900 border border-red-700 text-red-200 text-xs font-bold px-3 py-1.5 rounded-lg cursor-pointer active:scale-95 transition-transform"
            >
              Abandon Job
            </button>
          </div>
        )}

        {/* Job Listings */}
        <div className="mt-4 space-y-3">
          {availableJobs.map((job) => {
            const isCurrent = activeJob?.id === job.id;
            return (
              <div
                key={job.id}
                className={`p-4 rounded-xl border transition-all ${
                  isCurrent
                    ? 'border-emerald-500 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-800/40 hover:border-slate-700'
                }`}
              >
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-sky-950 border border-sky-800 text-sky-300">
                      {job.trailerType.replace('_', ' ')}
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-slate-100 mt-1">
                      {job.title}
                    </h3>
                    <p className="text-xs text-slate-400">{job.cargo}</p>
                  </div>
                  <div className="text-right sm:self-center">
                    <div className="text-xs text-slate-400">PAYOUT</div>
                    <div className="text-lg font-mono font-black text-emerald-400">
                      ${job.rewardCash.toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Route specs */}
                <div className="mt-3 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                  <div className="flex items-center gap-1.5 truncate max-w-xs">
                    <span className="text-slate-500">{job.origin}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                    <span className="text-emerald-400 font-bold">{job.destination}</span>
                  </div>
                  <div className="flex items-center gap-3 font-mono text-[11px] text-slate-400">
                    <span>{job.distanceKm} km</span>
                    <span>{job.weightTons} T</span>
                  </div>
                  <button
                    onClick={() => {
                      onAcceptJob(job);
                      soundEngine.playCoupling();
                      onClose();
                    }}
                    disabled={isCurrent}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer active:scale-95 transition-transform ${
                      isCurrent
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow'
                    }`}
                  >
                    {isCurrent ? 'Current Mission' : 'Accept Freight Contract'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
