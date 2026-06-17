export interface ForagingLocation {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number; // in km
  isPreset?: boolean;
}

export interface HourlyWeatherData {
  time: string[];
  temperature_2m: number[];
  relative_humidity_2m: number[];
  precipitation: number[];
  soil_temperature_0_to_7cm?: number[];
  soil_temperature_7_to_28cm?: number[];
}

export interface DailyWeather {
  date: string;
  tempMean: number;
  tempMax: number;
  tempMin: number;
  precipitation: number;
  humidityMean: number;
  soilTemp0to7Mean?: number;
  soilTemp7to28Mean?: number;
}

export interface ScoreBreakdown {
  totalScore: number; // 0 - 100
  shockScore: number; // 0 - 40
  incubationScore: number; // 0 - 60
  
  // Shock details (Days 10-14 ago)
  max48hRain: number; // in mm
  tempDropOverShock: number; // Max thermal drop between consecutive days or shock vs pre-shock (°C)
  shockRainScore: number; // subscore
  shockDropScore: number; // subscore

  // Incubation details (Days 1-9 ago)
  avgIncubationTemp: number; // avg temperature during incubation (°C)
  minIncubationTemp: number; // lowest temperature during incubation (°C)
  avgIncubationHumidity: number; // avg relative humidity (%)
  incubationTempScore: number; // subscore
  incubationHumidityScore: number; // subscore
  incubationNightScore: number; // subscore
  
  hasFreezingNights: boolean; // if temp drops below 4°C
  freezingNightsCount: number;

  // New algorithm enhancements (adaptive shock, soil temp 7-28, freshness status, elevation-aware sub-sampling)
  daysInWindow?: number;
  accumulatedGDD?: number;
  freshnessStatusEn?: string;
  freshnessStatusIt?: string;
  hasForestCover?: boolean;
  landCoverType?: string;
  elevation?: number;
  latitude?: number;
  longitude?: number;
  bandName?: string;
  incubationStartDayIndex?: number;
  freshnessMultiplier?: number;
}

export interface NotificationSettings {
  telegramToken: string;
  telegramChatId: string;
  discordWebhook: string;
  emailAddress: string;
  probabilityThreshold: number;
  enableDesktopAlerts: boolean;
}

export interface Dictionary {
  brandTitle: string;
  brandSubtitle: string;
  prototypeLabel: string;
  tabSentinel: string;
  tabBlueprints: string;
  tabPython: string;
  footerDescription: string;
  footerPoweredBy: string;
  offlineFirstLabel: string;
  titleForagingSectors: string;
  influenceRadiusLabel: string;
  titleAddCustomArea: string;
  searchPlaceholder: string;
  buttonSearch: string;
  radiusForSearchLabel: string;
  geocoderTitle: string;
  buttonCloseGeocoding: string;
  titleWeatherSimulator: string;
  simulatorDescription: string;
  buttonSatellite: string;
  buttonSimulation: string;
  titleNotificationNode: string;
  telegramTokenLabel: string;
  telegramChatIdLabel: string;
  testNotificationLabel: string;
  buttonTestTelegram: string;
  buttonTestDesktop: string;
  errorNoLocations: string;
  errorGeocodingFailed: string;
  toastInjected: string;
  toastLanguageChanged: string;
  toastLocationAdded: string;
  toastLocationDeleted: string;
  dashboardLoading: string;
  dashboardLoadingSub: string;
  dashboardErrorTitle: string;
  dashboardErrorSub: string;
  dashboardEmptyTitle: string;
  dashboardEmptySub: string;
  yieldProbabilityTitle: string;
  activeAnalysisNodeTitle: string;
  dynamicProbeSubtitle: string;
  descriptionHighProbability: string;
  descriptionMediumProbability: string;
  descriptionLowProbability: string;
  shockPhaseTitle: string;
  incubationPhaseTitle: string;
  microclimateTimelineTitle: string;
  microclimateTimelineSub: string;
  legendRainfall: string;
  legendTemp: string;
  shockDialLabel: string;
  incubationDialLabel: string;
  avgTempLabel: string;
  nightLowLabel: string;
  rainfallLabel: string;
  humidityLabel: string;
  shockPanelTitle: string;
  incubationPanelTitle: string;
  max48hRainTitle: string;
  max48hRainSub: string;
  tempDropTitle: string;
  tempDropSub: string;
  avgIncubationWarmthTitle: string;
  avgCultivationHumidityTitle: string;
  minNightlyTempTitle: string;
  frostNightsLabel: string;
  efficiencyLabel: string;
  wetnessLabel: string;
  dropLabel: string;
  matchLabel: string;
  excellentLabel: string;
  moderateLabel: string;
  dormantLabel: string;
  presetNames: Record<string, string>;
  wikiTitle: string;
  wikiSubtitle: string;
  wikiIntroduction: string;
  wikiPhase1Title: string;
  wikiPhase1Subtitle: string;
  wikiPhase1Body: string;
  wikiPrecipitationTitle: string;
  wikiPrecipitationBody: string;
  wikiTempDropTitle: string;
  wikiTempDropBody: string;
  wikiPhase2Title: string;
  wikiPhase2Subtitle: string;
  wikiPhase2Body: string;
  wikiWarmthTitle: string;
  wikiWarmthBody: string;
  wikiHumidityTitle: string;
  wikiHumidityBody: string;
  wikiNightProtectionTitle: string;
  wikiNightProtectionBody: string;
  wikiExpertTipTitle: string;
  wikiExpertTipBody: string;
  pyTitle: string;
  pySubtitle: string;
  pyStreamlitTab: string;
  pyTelegramTab: string;
  pyStreamlitDescription: string;
  pyTelegramDescription: string;
  pyButtonCopyCode: string;
  pyButtonCopied: string;
  pyInstructionsTitle: string;
  pyStep1Title: string;
  pyStep2Title: string;
  pyStep2NoteSteamlit: string;
  pyStep2NoteTelegram: string;
  pyStep3Title: string;
  pyStep3NoteTelegram: string;
}

export interface RefinedPredictionResult {
  locationId: string;
  locationName: string;
  timestamp: string;
  bands: ScoreBreakdown[]; // Each band has name, elevation, scores, land cover etc.
  overallScore: number;
  daysInWindow: number;
  freshnessStatusEn: string;
  freshnessStatusIt: string;
}

export interface PredictionLog {
  id: string;
  timestamp: string;
  locationId: string;
  locationName: string;
  latitude: number;
  longitude: number;
  radius: number;
  overallScore: number;
  bandsData: {
    bandName: string;
    elevation: number;
    score: number;
    landCover: string;
    hasForest: boolean;
  }[];
  snapshot: DailyWeather[];
}

export interface ForecastProjection {
  hasShock: boolean;
  shockDate?: string;
  shockRainAmount?: number;
  shockTempDrop?: number;
  provisionalFruitingStart?: string;
  provisionalFruitingEnd?: string;
  hasIdealSoilSoon?: boolean;
  soilActivationDate?: string;
  daysToFruiting?: number;
}

