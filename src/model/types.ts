export interface Airport {
  iata: string;
  name: string;
  city: string;
  country: string;
  lat: number;
  lon: number;
  tz: string;
}

/** A stored flight leg. Times are local wall-clock times at the respective airport. */
export interface Leg {
  id: string;
  from: string; // IATA
  to: string; // IATA
  depLocal: string; // "YYYY-MM-DDTHH:mm" in the departure airport's zone
  arrLocal: string; // "YYYY-MM-DDTHH:mm" in the arrival airport's zone
  flightNo?: string;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type Side = 'left' | 'right';
/** Where the sun is relative to the cabin at one moment. */
export type SunSide = Side | 'ahead' | 'behind' | 'overhead' | 'down';
