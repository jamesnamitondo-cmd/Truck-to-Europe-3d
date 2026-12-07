/**
 * Types & Interfaces for Realistic Truck Simulator Mobile
 */

export type TruckType = 'euro_cabover' | 'american_conventional';

export type TrailerType = 'box_cargo' | 'fuel_tanker' | 'timber_logs' | 'refrigerated';

export type WeatherType = 'clear' | 'rain' | 'fog' | 'sunset' | 'night';

export type SteeringControlMode = 'wheel' | 'buttons' | 'tilt';

export type GraphicsPreset = 'low' | 'medium' | 'high';

export type TransmissionMode = 'automatic' | 'manual';

export type CameraView = 'chase' | 'cabin' | 'bumper' | 'trailer_reverse' | 'orbit';

export interface TruckConfig {
  id: string;
  name: string;
  type: TruckType;
  price: number;
  unlocked: boolean;
  engineHorsepower: number; // e.g. 520 hp
  topSpeedKmh: number;
  torqueNm: number;
  fuelCapacity: number; // liters
  color: string;
  rimColor: string;
}

export interface DeliveryJob {
  id: string;
  title: string;
  cargo: string;
  trailerType: TrailerType;
  origin: string;
  destination: string;
  originPos: [number, number]; // x, z
  destPos: [number, number];   // x, z
  distanceKm: number;
  rewardCash: number;
  weightTons: number;
  deadlineMinutes: number;
}

export interface GameSettings {
  graphics: GraphicsPreset;
  controlMode: SteeringControlMode;
  transmission: TransmissionMode;
  soundVolume: number;
  engineVolume: number;
  musicVolume: number;
  steeringSensitivity: number;
  metricUnits: boolean; // km/h vs mph
  showFps: boolean;
}

export interface PlayerCareer {
  cash: number;
  level: number;
  xp: number;
  trucksOwned: string[];
  activeTruckId: string;
  deliveriesCompleted: number;
  totalDistanceDrivenKm: number;
}

export interface TruckTelemetry {
  speedKmh: number;
  rpm: number;
  gear: number; // -1 = R, 0 = N, 1..12
  isAutomatic: boolean;
  isEngineRunning: boolean;
  fuelLiters: number;
  maxFuelLiters: number;
  airPressureBar: number;
  truckHealth: number; // 0..100
  headlights: boolean;
  highBeams: boolean;
  hazards: boolean;
  leftIndicator: boolean;
  rightIndicator: boolean;
  wipers: boolean;
  handbrake: boolean;
  hasTrailer: boolean;
  trailerType?: TrailerType;
  cargoDamage: number;
}
