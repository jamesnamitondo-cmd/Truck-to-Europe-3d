/**
 * Realistic Truck Simulator Mobile
 * Main Application Shell & Coordinator
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GameEngine } from './game/GameEngine';
import { HUD } from './components/HUD';
import { TitleScreen } from './components/TitleScreen';
import { GarageModal } from './components/GarageModal';
import { JobsModal } from './components/JobsModal';
import { SettingsModal } from './components/SettingsModal';
import { MissionCompleteModal } from './components/MissionCompleteModal';
import {
  TruckType,
  WeatherType,
  DeliveryJob,
  GameSettings,
  TruckTelemetry,
  CameraView
} from './types/game';
import { soundEngine } from './audio/SoundEngine';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<GameEngine | null>(null);

  // Game state
  const [gameState, setGameState] = useState<'title' | 'playing' | 'paused'>('title');
  const [fps, setFps] = useState<number>(60);
  const [telemetry, setTelemetry] = useState<TruckTelemetry>({
    speedKmh: 0,
    rpm: 650,
    gear: 1,
    isAutomatic: true,
    isEngineRunning: false,
    fuelLiters: 350,
    maxFuelLiters: 400,
    airPressureBar: 8.5,
    truckHealth: 100,
    headlights: false,
    highBeams: false,
    hazards: false,
    leftIndicator: false,
    rightIndicator: false,
    wipers: false,
    handbrake: false,
    hasTrailer: false,
    cargoDamage: 0
  });

  // Persistent Career Stats
  const [playerCash, setPlayerCash] = useState<number>(() => {
    const saved = localStorage.getItem('truck_sim_cash');
    return saved ? parseInt(saved, 10) : 5000;
  });

  const [activeTruckType, setActiveTruckType] = useState<TruckType>('euro_cabover');
  const [truckColor, setTruckColor] = useState<string>('#2563eb');
  const [activeJob, setActiveJob] = useState<DeliveryJob | null>(null);
  const [completedJob, setCompletedJob] = useState<DeliveryJob | null>(null);
  const [inGasStation, setInGasStation] = useState<boolean>(false);
  const [inLoadingBay, setInLoadingBay] = useState<boolean>(false);
  const [currentWeather, setCurrentWeather] = useState<WeatherType>('clear');

  // Modals
  const [isGarageOpen, setIsGarageOpen] = useState(false);
  const [isJobsOpen, setIsJobsOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMissionCompleteOpen, setIsMissionCompleteOpen] = useState(false);

  // Settings (default High for realistic graphics; auto-scales to Low on <=3GB RAM devices)
  const [settings, setSettings] = useState<GameSettings>(() => {
    const devMem = (navigator as unknown as { deviceMemory?: number }).deviceMemory;
    const defaultGraphics = devMem && devMem <= 3 ? 'low' : 'high';
    return {
      graphics: defaultGraphics,
      controlMode: 'wheel',
    transmission: 'automatic',
    soundVolume: 0.8,
    engineVolume: 0.7,
    musicVolume: 0.5,
    steeringSensitivity: 1.0,
    metricUnits: true,
    showFps: true
    };
  });

  // Keyboard input tracking
  const keysHeld = useRef<{ [code: string]: boolean }>({});

  // 1. Initialize WebGL GameEngine once on mount
  useEffect(() => {
    if (!canvasMountRef.current || engineRef.current) return;

    const engine = new GameEngine(canvasMountRef.current, {
      onTelemetryUpdate: (telem) => {
        setTelemetry(telem);
      },
      onEnterGasStation: () => setInGasStation(true),
      onExitGasStation: () => setInGasStation(false),
      onInLoadingBay: (bayId) => {
        setInLoadingBay(true);
      },
      onFpsUpdate: (currentFps) => setFps(currentFps)
    });

    engineRef.current = engine;

    // Apply initial settings & title screen showcase camera
    engine.setGraphicsPreset(settings.graphics);
    engine.setWeather(currentWeather);
    engine.setCameraView('orbit');

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Save Cash to local storage
  useEffect(() => {
    localStorage.setItem('truck_sim_cash', playerCash.toString());
  }, [playerCash]);

  // 2. Continuous Keyboard Polling for Desktop testing
  const updateKeyboardInputs = useCallback(() => {
    if (!engineRef.current || gameState !== 'playing') return;

    let steer = 0;
    let throttle = 0;
    let brake = 0;

    if (keysHeld.current['KeyA'] || keysHeld.current['ArrowLeft']) steer += 1;
    if (keysHeld.current['KeyD'] || keysHeld.current['ArrowRight']) steer -= 1;
    if (keysHeld.current['KeyW'] || keysHeld.current['ArrowUp']) throttle = 1;
    if (keysHeld.current['KeyS'] || keysHeld.current['ArrowDown']) brake = 1;
    const handbrake = !!keysHeld.current['Space'];

    engineRef.current.currentInputs.steer = steer;
    engineRef.current.currentInputs.throttle = throttle;
    engineRef.current.currentInputs.brake = brake;
    engineRef.current.currentInputs.handbrake = handbrake;
  }, [gameState]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      keysHeld.current[e.code] = true;

      if (!engineRef.current) return;

      // Single-action triggers
      if (e.code === 'KeyE') {
        engineRef.current.physics.toggleEngine();
      } else if (e.code === 'KeyC') {
        engineRef.current.cycleCameraView();
      } else if (e.code === 'KeyH') {
        soundEngine.playAirHorn(true);
      } else if (e.code === 'KeyL') {
        engineRef.current.physics.headlights = !engineRef.current.physics.headlights;
      } else if (e.code === 'KeyK') {
        engineRef.current.physics.highBeams = !engineRef.current.physics.highBeams;
      } else if (e.code === 'BracketLeft') {
        engineRef.current.physics.shiftGear(-1);
      } else if (e.code === 'BracketRight') {
        engineRef.current.physics.shiftGear(1);
      } else if (e.code === 'Escape') {
        setIsSettingsOpen((prev) => !prev);
      }

      updateKeyboardInputs();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      keysHeld.current[e.code] = false;
      if (e.code === 'KeyH') {
        soundEngine.playAirHorn(false);
      }
      updateKeyboardInputs();
    };

    const handleBlur = () => {
      keysHeld.current = {};
      if (engineRef.current) {
        engineRef.current.currentInputs.throttle = 0;
        engineRef.current.currentInputs.brake = 0;
        engineRef.current.currentInputs.steer = 0;
        engineRef.current.currentInputs.handbrake = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [updateKeyboardInputs]);

  // Touch Input Handlers from HUD
  const handleSetSteer = (val: number) => {
    if (engineRef.current) {
      engineRef.current.currentInputs.steer = val;
    }
  };

  const handleSetThrottle = (val: number) => {
    if (engineRef.current) {
      engineRef.current.currentInputs.throttle = val;
    }
  };

  const handleSetBrake = (val: number) => {
    if (engineRef.current) {
      engineRef.current.currentInputs.brake = val;
    }
  };

  const handleSetHandbrake = (val: boolean) => {
    if (engineRef.current) {
      engineRef.current.currentInputs.handbrake = val;
    }
  };

  // Switch Truck
  const handleSelectTruckType = (type: TruckType) => {
    setActiveTruckType(type);
    if (engineRef.current) {
      engineRef.current.spawnTruck(type, truckColor, '#e5e7eb');
    }
  };

  // Change Paint Color
  const handleSelectColor = (color: string) => {
    setTruckColor(color);
    if (engineRef.current) {
      engineRef.current.spawnTruck(activeTruckType, color, '#e5e7eb');
    }
  };

  // Weather switch
  const handleSelectWeather = (w: WeatherType) => {
    setCurrentWeather(w);
    if (engineRef.current) {
      engineRef.current.setWeather(w);
    }
    soundEngine.setRainActive(w === 'rain');
  };

  // Accept a Cargo Job
  const handleAcceptJob = (job: DeliveryJob) => {
    setActiveJob(job);
    if (engineRef.current) {
      engineRef.current.setTrailer(job.trailerType);
    }
  };

  // Cancel Cargo Job
  const handleCancelJob = () => {
    setActiveJob(null);
    if (engineRef.current) {
      engineRef.current.setTrailer(null);
    }
  };

  // Complete Delivery
  const handleDeliverCargo = () => {
    if (!activeJob) return;
    setCompletedJob(activeJob);
    setIsMissionCompleteOpen(true);
    soundEngine.playCashReward();
  };

  // Collect Payout
  const handleCollectPayout = () => {
    if (completedJob) {
      const penalty = Math.round(completedJob.rewardCash * (telemetry.cargoDamage / 100) * 0.7);
      const netReward = Math.max(100, completedJob.rewardCash - penalty);
      setPlayerCash((prev) => prev + netReward);
      setActiveJob(null);
      setCompletedJob(null);
      setIsMissionCompleteOpen(false);
      if (engineRef.current) {
        engineRef.current.setTrailer(null);
      }
    }
  };

  // Refuel
  const handleRefuel = () => {
    if (playerCash >= 100 && engineRef.current) {
      engineRef.current.physics.refuel(60);
      setPlayerCash((prev) => Math.max(0, prev - 100));
      soundEngine.playIgnition(false);
    }
  };

  const handleRefuelFull = () => {
    if (engineRef.current) {
      const needed = telemetry.maxFuelLiters - telemetry.fuelLiters;
      const cost = Math.round(needed * 1.8);
      if (playerCash >= cost) {
        engineRef.current.physics.refuel(needed);
        setPlayerCash((prev) => prev - cost);
      }
    }
  };

  const handleRepair = () => {
    if (engineRef.current) {
      const cost = Math.round((100 - telemetry.truckHealth) * 25);
      if (playerCash >= cost) {
        engineRef.current.physics.repairTruck();
        setPlayerCash((prev) => prev - cost);
        soundEngine.playCoupling();
      }
    }
  };

  // Settings update
  const handleUpdateSettings = (newSettings: Partial<GameSettings>) => {
    const updated = { ...settings, ...newSettings };
    setSettings(updated);
    if (newSettings.graphics && engineRef.current) {
      engineRef.current.setGraphicsPreset(newSettings.graphics);
    }
    if (newSettings.transmission && engineRef.current) {
      engineRef.current.physics.isAutomatic = newSettings.transmission === 'automatic';
    }
  };

  const handleStartGame = () => {
    setGameState('playing');
    soundEngine.resume();
    if (engineRef.current) {
      engineRef.current.physics.isEngineRunning = true;
      engineRef.current.setCameraView('chase');
    }
  };

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-black select-none font-sans">
      {/* 1. Dedicated Isolated Three.js WebGL Mount Container */}
      <div ref={canvasMountRef} className="absolute inset-0 z-0 w-full h-full" />

      {/* 2. Game State Shell: Title Screen vs Active HUD */}
      {gameState === 'title' ? (
        <TitleScreen
          onStartGame={handleStartGame}
          truckType={activeTruckType}
          onSelectTruckType={handleSelectTruckType}
          weather={currentWeather}
          onSelectWeather={handleSelectWeather}
          playerCash={playerCash}
        />
      ) : (
        <HUD
          telemetry={telemetry}
          activeJob={activeJob}
          settings={settings}
          fps={fps}
          inGasStation={inGasStation}
          inLoadingBay={inLoadingBay}
          onSetSteer={handleSetSteer}
          onSetThrottle={handleSetThrottle}
          onSetBrake={handleSetBrake}
          onSetHandbrake={handleSetHandbrake}
          onToggleEngine={() => engineRef.current?.physics.toggleEngine()}
          onShiftGear={(delta) => engineRef.current?.physics.shiftGear(delta)}
          onToggleAutoManual={() => {
            if (engineRef.current) {
              const next = !engineRef.current.physics.isAutomatic;
              engineRef.current.physics.isAutomatic = next;
              handleUpdateSettings({ transmission: next ? 'automatic' : 'manual' });
            }
          }}
          onToggleHeadlights={() => {
            if (engineRef.current) {
              engineRef.current.physics.headlights = !engineRef.current.physics.headlights;
            }
          }}
          onToggleHighBeams={() => {
            if (engineRef.current) {
              engineRef.current.physics.highBeams = !engineRef.current.physics.highBeams;
            }
          }}
          onToggleHazards={() => {
            if (engineRef.current) {
              engineRef.current.physics.hazards = !engineRef.current.physics.hazards;
            }
          }}
          onToggleLeftIndicator={() => {
            if (engineRef.current) {
              engineRef.current.physics.leftIndicator = !engineRef.current.physics.leftIndicator;
            }
          }}
          onToggleRightIndicator={() => {
            if (engineRef.current) {
              engineRef.current.physics.rightIndicator = !engineRef.current.physics.rightIndicator;
            }
          }}
          onToggleWipers={() => {
            if (engineRef.current) {
              engineRef.current.physics.wipers = !engineRef.current.physics.wipers;
            }
          }}
          onCycleCamera={() => engineRef.current?.cycleCameraView()}
          onRefuel={handleRefuel}
          onDeliverCargo={handleDeliverCargo}
          onOpenGarage={() => setIsGarageOpen(true)}
          onOpenJobs={() => setIsJobsOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
        />
      )}

      {/* 3. MODALS */}
      <GarageModal
        isOpen={isGarageOpen}
        onClose={() => setIsGarageOpen(false)}
        currentTruckType={activeTruckType}
        currentTruckColor={truckColor}
        playerCash={playerCash}
        truckHealth={telemetry.truckHealth}
        fuelLiters={telemetry.fuelLiters}
        maxFuelLiters={telemetry.maxFuelLiters}
        onSelectTruck={handleSelectTruckType}
        onSelectColor={handleSelectColor}
        onRepair={handleRepair}
        onRefuelFull={handleRefuelFull}
      />

      <JobsModal
        isOpen={isJobsOpen}
        onClose={() => setIsJobsOpen(false)}
        activeJob={activeJob}
        onAcceptJob={handleAcceptJob}
        onCancelJob={handleCancelJob}
      />

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        currentWeather={currentWeather}
        onUpdateSettings={handleUpdateSettings}
        onChangeWeather={handleSelectWeather}
      />

      <MissionCompleteModal
        job={completedJob}
        cargoDamage={telemetry.cargoDamage}
        onCollectPayout={handleCollectPayout}
      />
    </div>
  );
}
