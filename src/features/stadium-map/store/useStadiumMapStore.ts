"use client";

import { create, type StoreApi, type UseBoundStore } from "zustand";

export const MIN_ZOOM_LEVEL = 0.5;
export const MAX_ZOOM_LEVEL = 3;
export const DEFAULT_ZOOM_LEVEL = 1;
export const ZOOM_STEP = 0.25;

export interface PanOffset {
  x: number;
  y: number;
}

export interface SelectedSeatTarget {
  id: string;
  seatCode: string;
}

export interface StadiumMapStoreState {
  /** Zoom 1 (SVG) haritasından seçilen aktif blok kodu (`null` ise Zoom 1 görünümündedir) */
  selectedBlockCode: string | null;
  /** Zoom 2 (Canvas) üzerinde seçilen aktif koltuk UUID'si */
  selectedSeatId: string | null;
  /** Seçilen koltuğun `seatCode` gösterimi (`KUZEY-101-A-14`) */
  selectedSeatCode: string | null;
  /** Zoom 2 Canvas yakınlaştırma katsayısı (`0.5` – `3.0`) */
  zoomLevel: number;
  /** Zoom 2 Canvas sürükle-kaydır (pan) koordinatları */
  panOffset: PanOffset;
  /** Farklı bir bloğa geçildiğinde seçili koltuğu ve zoom/pan görünümünü güvenli biçimde sıfırlar */
  selectBlock: (blockCode: string | null) => void;
  selectSeat: (seat: SelectedSeatTarget | null) => void;
  setZoomLevel: (level: number) => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setPanOffset: (offset: PanOffset) => void;
  resetViewport: () => void;
  resetSelection: () => void;
  resetForTests: () => void;
}

const INITIAL_STATE = {
  selectedBlockCode: null as string | null,
  selectedSeatId: null as string | null,
  selectedSeatCode: null as string | null,
  zoomLevel: DEFAULT_ZOOM_LEVEL,
  panOffset: { x: 0, y: 0 },
};

function clampZoom(level: number): number {
  return Number(
    Math.min(MAX_ZOOM_LEVEL, Math.max(MIN_ZOOM_LEVEL, level)).toFixed(2),
  );
}

/**
 * Stadyum haritası istemci/UI durumunu yöneten minimal Zustand mağazası fabrikası.
 *
 * State Ayrımı (AGENTS.md §3):
 * - Sunucu verileri (`layoutJson`, `SeatResponseDto[]`) asla buraya kopyalanmaz;
 *   onlar yalnızca TanStack Query cache'inde yaşar.
 * - Bu store yalnızca `Zoom 1 ↔ Zoom 2` navigasyonu, seçili koltuk ve tuval kamera
 *   durumunu (`zoomLevel`, `panOffset`) tutar.
 */
export function createStadiumMapStore(): UseBoundStore<
  StoreApi<StadiumMapStoreState>
> {
  return create<StadiumMapStoreState>((set, get) => ({
    ...INITIAL_STATE,

    selectBlock: (blockCode) => {
      const normalized = blockCode?.trim() || null;
      if (get().selectedBlockCode === normalized) {
        return;
      }

      set({
        selectedBlockCode: normalized,
        selectedSeatId: null,
        selectedSeatCode: null,
        zoomLevel: DEFAULT_ZOOM_LEVEL,
        panOffset: { x: 0, y: 0 },
      });
    },

    selectSeat: (seat) => {
      if (!seat) {
        set({ selectedSeatId: null, selectedSeatCode: null });
        return;
      }
      set({
        selectedSeatId: seat.id,
        selectedSeatCode: seat.seatCode,
      });
    },

    setZoomLevel: (level) => {
      if (!Number.isFinite(level)) {
        return;
      }
      set({ zoomLevel: clampZoom(level) });
    },

    zoomIn: () => {
      set({ zoomLevel: clampZoom(get().zoomLevel + ZOOM_STEP) });
    },

    zoomOut: () => {
      set({ zoomLevel: clampZoom(get().zoomLevel - ZOOM_STEP) });
    },

    setPanOffset: (offset) => {
      if (!Number.isFinite(offset.x) || !Number.isFinite(offset.y)) {
        return;
      }
      set({ panOffset: { x: offset.x, y: offset.y } });
    },

    resetViewport: () => {
      set({
        zoomLevel: DEFAULT_ZOOM_LEVEL,
        panOffset: { x: 0, y: 0 },
      });
    },

    resetSelection: () => {
      set({
        ...INITIAL_STATE,
        panOffset: { x: 0, y: 0 },
      });
    },

    resetForTests: () => {
      set({
        ...INITIAL_STATE,
        panOffset: { x: 0, y: 0 },
      });
    },
  }));
}

/** Uygulama genelinde kullanılan stadyum haritası UI durumu store'u. */
export const useStadiumMapStore = createStadiumMapStore();
