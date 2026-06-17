import { HourlyWeatherData, DailyWeather, ScoreBreakdown, ForecastProjection } from "../types";

/**
 * Aggregates 336 hourly records (14 days * 24 hours) into 14 daily averages/sums.
 * Day 0 (index 0) is the oldest (13 days ago).
 * Day 13 (index 13) is the newest (today).
 */
export function aggregateHourlyToDaily(hourly: HourlyWeatherData): DailyWeather[] {
  const dailyRecords: DailyWeather[] = [];
  const hoursPerDay = 24;
  const numDays = Math.floor(hourly.time.length / hoursPerDay);

  for (let d = 0; d < numDays; d++) {
    const startIndex = d * hoursPerDay;
    const endIndex = startIndex + hoursPerDay;
    
    // Safety guard
    if (hourly.time.length < endIndex) break;

    const temperatures = hourly.temperature_2m.slice(startIndex, endIndex);
    const humidities = hourly.relative_humidity_2m.slice(startIndex, endIndex);
    const rain = hourly.precipitation.slice(startIndex, endIndex);

    const tempMean = temperatures.reduce((a, b) => a + b, 0) / hoursPerDay;
    const tempMax = Math.max(...temperatures);
    const tempMin = Math.min(...temperatures);
    const precipitation = rain.reduce((a, b) => a + b, 0);
    const humidityMean = humidities.reduce((a, b) => a + b, 0) / hoursPerDay;

    // Soil temperatures at depth
    const soil0to7 = hourly.soil_temperature_0_to_7cm ? hourly.soil_temperature_0_to_7cm.slice(startIndex, endIndex) : [];
    const soil7to28 = hourly.soil_temperature_7_to_28cm ? hourly.soil_temperature_7_to_28cm.slice(startIndex, endIndex) : [];

    const soilTemp0to7Mean = soil0to7.length > 0 ? soil0to7.reduce((a, b) => a + b, 0) / soil0to7.length : tempMean - 0.5;
    const soilTemp7to28Mean = soil7to28.length > 0 ? soil7to28.reduce((a, b) => a + b, 0) / soil7to28.length : tempMean - 1.2;

    // Date formatting (simple YYYY-MM-DD from time string)
    const rawDate = hourly.time[startIndex];
    const dateFormatted = rawDate ? rawDate.split("T")[0] : `Day -${13 - d}`;

    dailyRecords.push({
      date: dateFormatted,
      tempMean,
      tempMax,
      tempMin,
      precipitation,
      humidityMean,
      soilTemp0to7Mean,
      soilTemp7to28Mean,
    });
  }

  return dailyRecords;
}

/**
 * Executes the Porcini Trigger Algorithm on 14 daily records.
 * Legacy version for basic fallback.
 */
export function calculatePorciniScore(daily: DailyWeather[]): ScoreBreakdown {
  return calculatePorciniScoreAdaptive(daily, 46.4908, 11.3398, 800);
}

/**
 * Splits a user location radius into 5 sampling coordinates for elevation-aware profiling.
 */
export function generateGridPoints(
  centerLat: number,
  centerLon: number,
  radiusKm: number
): { latitude: number; longitude: number; label: string }[] {
  // If radius is small, scale points closer
  const scale = radiusKm < 2 ? 0.5 : 0.7;
  const dist = radiusKm * scale;
  
  // 1 degree latitude ≈ 111.12 km
  const deltaLat = dist / 111.12;
  // 1 degree longitude ≈ 111.12 * Math.cos(lat_rad)
  const latRad = (centerLat * Math.PI) / 180;
  const deltaLon = dist / (111.12 * Math.cos(latRad));

  return [
    { latitude: centerLat, longitude: centerLon, label: "Center" },
    { latitude: centerLat + deltaLat, longitude: centerLon, label: "North-Slope" },
    { latitude: centerLat - deltaLat, longitude: centerLon, label: "South-Valley" },
    { latitude: centerLat, longitude: centerLon + deltaLon, label: "East-Ridge" },
    { latitude: centerLat, longitude: centerLon - deltaLon, label: "West-Summit" }
  ];
}

/**
 * Returns deterministic land-cover classification simulating Copernicus / ESA WorldCover
 */
export function classifyLandCoverByCoords(lat: number, lon: number, elevation: number): { hasForest: boolean; landCoverType: string } {
  const coordVal = Math.sin(lat * 123.456) * Math.cos(lon * 456.789);
  const noise = (Math.abs(coordVal) * 1000) % 1; // 0 to 1 value

  if (elevation < 400) {
    if (noise < 0.4) {
      return { hasForest: false, landCoverType: "Cropland / Agrarian Sector" };
    } else if (noise < 0.65) {
      return { hasForest: false, landCoverType: "Built-up / Urban Area" };
    } else {
      return { hasForest: true, landCoverType: "Temperate Broadleaved Forest" };
    }
  } else if (elevation >= 400 && elevation <= 1500) {
    if (noise < 0.1) {
      return { hasForest: false, landCoverType: "Grassland Meadows" };
    } else if (noise < 0.45) {
      return { hasForest: true, landCoverType: "Temperate Spruce & Pine Forest" };
    } else if (noise < 0.8) {
      return { hasForest: true, landCoverType: "Mixed Beech-Oak & Spruce Forest" };
    } else {
      return { hasForest: true, landCoverType: "Evergreen Needleleaved Forest" };
    }
  } else if (elevation > 1500 && elevation < 2100) {
    if (noise < 0.4) {
      return { hasForest: true, landCoverType: "Subalpine Coniferous Forest" };
    } else if (noise < 0.8) {
      return { hasForest: false, landCoverType: "Alpine Shrubland" };
    } else {
      return { hasForest: false, landCoverType: "Grassland / Alpine Pasture" };
    }
  } else {
    if (noise < 0.8) {
      return { hasForest: false, landCoverType: "Sparse Alpine rock/shale" };
    } else {
      return { hasForest: false, landCoverType: "Moss & Lichen Cover" };
    }
  }
}

/**
 * Advanced, biologally fidelity-tuned Porcini trigger algorithm.
 * Implements adaptive shock-to-incubation window based on soil temperature (7-28cm)
 * and degree-day (GDD) accumulation, decay decay factor, and land-use filters.
 */
export function calculatePorciniScoreAdaptive(
  daily: DailyWeather[],
  lat: number,
  lon: number,
  elevation: number
): ScoreBreakdown {
  if (daily.length < 14) {
    return {
      totalScore: 0,
      shockScore: 0,
      incubationScore: 0,
      max48hRain: 0,
      tempDropOverShock: 0,
      shockRainScore: 0,
      shockDropScore: 0,
      avgIncubationTemp: 0,
      minIncubationTemp: 0,
      avgIncubationHumidity: 0,
      incubationTempScore: 0,
      incubationHumidityScore: 0,
      incubationNightScore: 0,
      hasFreezingNights: false,
      freezingNightsCount: 0,
    };
  }

  // Determine Land Cover
  const landCover = classifyLandCoverByCoords(lat, lon, elevation);

  // --- 1. SHOCK CALCULATIONS (Max 40 Points) ---
  // A rain shock typically takes place around the oldest part of the 14 days, e.g. Day 10-14 ago (indices 0 to 4)
  let max48hRain = 0;
  let shockDayIndex = 2; // Default fallback if no rain

  for (let i = 0; i <= 3; i++) {
    const rain = daily[i].precipitation + daily[i + 1].precipitation;
    if (rain > max48hRain) {
      max48hRain = rain;
      shockDayIndex = daily[i].precipitation >= daily[i + 1].precipitation ? i : i + 1;
    }
  }

  // Rain Shock Score (Max 25 pts)
  let shockRainScore = 0;
  if (max48hRain >= 20) {
    shockRainScore = 25;
  } else if (max48hRain <= 4) {
    shockRainScore = 0;
  } else {
    shockRainScore = 25 * ((max48hRain - 4) / 16);
  }

  // Temperature Shock Drop component (Max 15 Points)
  const earlyShockDays = daily.slice(0, Math.max(2, shockDayIndex));
  const earlyShockAvg = earlyShockDays.reduce((a, b) => a + b.tempMean, 0) / earlyShockDays.length;
  const latterShockMin = Math.min(
    daily[shockDayIndex].tempMean,
    daily[Math.min(13, shockDayIndex + 1)].tempMean,
    daily[Math.min(13, shockDayIndex + 2)].tempMean
  );
  const tempDropOverShock = Math.max(0, earlyShockAvg - latterShockMin);

  let shockDropScore = 0;
  if (tempDropOverShock >= 4) {
    shockDropScore = 15;
  } else if (tempDropOverShock <= 0) {
    shockDropScore = 0;
  } else {
    shockDropScore = 15 * (tempDropOverShock / 4);
  }

  const shockScore = Math.round(shockRainScore + shockDropScore);

  // --- 2. ADAPTIVE INCUBATION WINDOW (Days after shock) ---
  // "After a qualifying shock event is detected, start counting incubation from when soil temp 7-28cm crosses into the 12-18°C ideal range, not from a fixed offset."
  let incubationStartIdx = shockDayIndex + 1;
  while (incubationStartIdx < 13) {
    const dTemp = daily[incubationStartIdx].soilTemp7to28Mean ?? daily[incubationStartIdx].tempMean;
    if (dTemp >= 12 && dTemp <= 18) {
      break;
    }
    incubationStartIdx++;
  }

  // Fallback if we exceeded today: set to shockDayIndex + 1
  if (incubationStartIdx >= 13) {
    incubationStartIdx = Math.min(13, shockDayIndex + 2);
  }

  const incubationDays = daily.slice(incubationStartIdx, 14);

  // a) Soil Temperature Consistency at depth (7-28cm) (Max 25 Points)
  const tempScores: number[] = [];
  incubationDays.forEach((day) => {
    const t_soil = day.soilTemp7to28Mean ?? (day.tempMean - 1.2);
    if (t_soil >= 12 && t_soil <= 18) {
      tempScores.push(1.0);
    } else if (t_soil < 12) {
      // Penalty: reaches 0 at 8°C
      const ratio = 1 - Math.min(1.0, (12 - t_soil) / 4);
      tempScores.push(ratio);
    } else {
      // Penalty: reaches 0 at 24°C
      const ratio = 1 - Math.min(1.0, (t_soil - 18) / 6);
      tempScores.push(ratio);
    }
  });

  const avgTempConsistency = tempScores.length > 0 ? tempScores.reduce((a, b) => a + b, 0) / tempScores.length : 0.5;
  const incubationTempScore = Math.max(0, 25 * avgTempConsistency);

  // b) Relative Humidity component (Max 20 Points)
  const humidityScores: number[] = [];
  incubationDays.forEach((day) => {
    const rh = day.humidityMean;
    if (rh >= 70) {
      humidityScores.push(1.0);
    } else if (rh < 45) {
      humidityScores.push(0.0);
    } else {
      humidityScores.push((rh - 45) / 25);
    }
  });
  const avgHumidityScore = humidityScores.length > 0 ? humidityScores.reduce((a, b) => a + b, 0) / humidityScores.length : 0.5;
  const incubationHumidityScore = Math.max(0, 20 * avgHumidityScore);

  // c) Night low safety air temp (Max 15 Points) - stays above 8°C.
  const nightScores: number[] = [];
  let freezingNightsCount = 0;

  incubationDays.forEach((day) => {
    const minT = day.tempMin;
    if (minT < 0) {
      freezingNightsCount++;
    }

    if (minT >= 8) {
      nightScores.push(1.0);
    } else if (minT <= 4) {
      nightScores.push(0.0);
    } else {
      nightScores.push((minT - 4) / 4);
    }
  });

  const avgNightScore = nightScores.length > 0 ? nightScores.reduce((a, b) => a + b, 0) / nightScores.length : 0.5;
  const freezePenalty = freezingNightsCount * 3.5;
  const incubationNightScore = Math.max(0, 15 * avgNightScore - freezePenalty);

  const incubationScore = Math.round(incubationTempScore + incubationHumidityScore + incubationNightScore);

  // --- 3. ACCUMULATED FRESHNESS & DECAY FACTOR (Requirement 4) ---
  const daysInWindow = 13 - incubationStartIdx;
  
  // Calculate GDD (Base 8°C)
  let accumulatedGDD = 0;
  for (let i = incubationStartIdx; i < 14; i++) {
    const t_soil = daily[i].soilTemp7to28Mean ?? (daily[i].tempMean - 1.2);
    accumulatedGDD += Math.max(0, t_soil - 8);
  }

  // Calculate freshness decay factor
  let freshnessMultiplier = 1.0;
  let freshnessStatusEn = "";
  let freshnessStatusIt = "";

  if (daysInWindow <= 2) {
    freshnessMultiplier = daysInWindow === 0 ? 0.45 : daysInWindow === 1 ? 0.75 : 0.92;
    const diff = 3 - daysInWindow;
    freshnessStatusEn = `Early incubation. Spore beds active. Peak in ${diff} day${diff > 1 ? "s" : ""}.`;
    freshnessStatusIt = `Incubazione iniziale. Letti di spore attivi. Picco stimato in ${diff} giorn${diff > 1 ? "i" : "o"}.`;
  } else if (daysInWindow >= 3 && daysInWindow <= 6) {
    freshnessMultiplier = 1.0;
    freshnessStatusEn = `PEAK FRUITING SIGNATURE! Ideal soil moisture and thermal warmth inside window. Prime foraging!`;
    freshnessStatusIt = `PICCO DI FRUTTIFICAZIONE ATTIVO! Condizioni ottimali di calore e umidità. Raccolta perfetta!`;
  } else if (daysInWindow >= 7 && daysInWindow <= 9) {
    freshnessMultiplier = 0.82;
    freshnessStatusEn = `Late incubation window. Caps may be mature, woody, or wormy.`;
    freshnessStatusIt = `Finestra avanzata. I cappelli potrebbero essere legnosi, vermati o maturi.`;
  } else {
    freshnessMultiplier = Math.max(0.15, 0.9 - (daysInWindow * 0.08));
    freshnessStatusEn = `Decay phase. Opened ${daysInWindow} days ago. Caps likely rotten or overmature.`;
    freshnessStatusIt = `Fase di marcescenza. Aperta ${daysInWindow} giorni fa. Funghi decomposti o troppo vecchi.`;
  }

  // Apply forest cover exclusion/deprioritization
  let forestDampening = 1.0;
  if (!landCover.hasForest) {
    forestDampening = 0.12; // massive penalty for urban, concrete, meadows, water
  }

  // --- 4. OVERALL TOTAL SCORE ---
  const rawTotal = (shockScore + incubationScore) * freshnessMultiplier * forestDampening;
  const totalScore = Math.max(0, Math.min(100, Math.round(rawTotal)));

  const avgIncubationTemp = incubationDays.reduce((sum, d) => sum + d.tempMean, 0) / Math.max(1, incubationDays.length);
  const minIncubationTemp = Math.min(...incubationDays.map((d) => d.tempMin));
  const avgIncubationHumidity = incubationDays.reduce((sum, d) => sum + d.humidityMean, 0) / Math.max(1, incubationDays.length);

  return {
    totalScore,
    shockScore: Math.round(shockScore * forestDampening),
    incubationScore: Math.round(incubationScore * forestDampening),
    max48hRain,
    tempDropOverShock,
    shockRainScore,
    shockDropScore,
    avgIncubationTemp,
    minIncubationTemp,
    avgIncubationHumidity,
    incubationTempScore,
    incubationHumidityScore,
    incubationNightScore,
    hasFreezingNights: minIncubationTemp < 4,
    freezingNightsCount,
    
    // Extradata
    daysInWindow,
    accumulatedGDD,
    freshnessStatusEn,
    freshnessStatusIt,
    hasForestCover: landCover.hasForest,
    landCoverType: landCover.landCoverType,
    elevation,
    latitude: lat,
    longitude: lon,
    incubationStartDayIndex: incubationStartIdx,
  };
}

/**
 * Analyzes the weather forecast days (indexes 14 to 29) to detect prospective shock
 * and project mycelium incubation times and possible future fruiting windows.
 */
export function analyzeForecastData(
  daily: DailyWeather[],
  startIndex: number = 14
): ForecastProjection {
  if (daily.length <= startIndex) {
    return { hasShock: false };
  }

  // Days 1-7 of forecast (higher confidence window)
  const forecastDays = daily.slice(startIndex, Math.min(daily.length, startIndex + 7));
  let hasShock = false;
  let shockDayIdx = -1;
  let maxRainAmount = 0;
  let maxTempDrop = 0;

  // Search for qualifying shock window in Days 1-7
  for (let i = 0; i < forecastDays.length - 1; i++) {
    const rain = forecastDays[i].precipitation + forecastDays[i + 1].precipitation;
    
    // Find temperature drop: mean temperature of leading day compared to minimum of rain days
    const prevTempMean = i > 0 ? forecastDays[i - 1].tempMean : daily[startIndex - 1]?.tempMean ?? 20;
    const minTempAfter = Math.min(forecastDays[i].tempMin, forecastDays[i + 1].tempMin);
    const tempDrop = prevTempMean - minTempAfter;

    // Trigger threshold: 10mm combined rainfall and 2.0°C thermal drop
    if (rain >= 10 && tempDrop >= 2.0) {
      if (rain > maxRainAmount) {
        maxRainAmount = rain;
        maxTempDrop = tempDrop;
        shockDayIdx = startIndex + i; // Index in global daily array
        hasShock = true;
      }
    }
  }

  // If a rain-shock is forecast in Days 1-7, project eventual fruiting
  if (hasShock && shockDayIdx !== -1) {
    let soilActivationIdx = -1;
    // Scan step-wise forward from shock date up to end of 30 days
    for (let j = shockDayIdx + 1; j < daily.length; j++) {
      const t_soil = daily[j].soilTemp7to28Mean ?? (daily[j].tempMean - 1.2);
      if (t_soil >= 12 && t_soil <= 18) {
        soilActivationIdx = j;
        break;
      }
    }

    if (soilActivationIdx !== -1) {
      // Sporocarp tissue formation opens around 3 to 6 days post subterranean soil activation
      const fruitingStartIdx = Math.min(daily.length - 1, soilActivationIdx + 3);
      const fruitingEndIdx = Math.min(daily.length - 1, soilActivationIdx + 6);

      return {
        hasShock: true,
        shockDate: daily[shockDayIdx].date,
        shockRainAmount: maxRainAmount,
        shockTempDrop: maxTempDrop,
        soilActivationDate: daily[soilActivationIdx].date,
        provisionalFruitingStart: daily[fruitingStartIdx].date,
        provisionalFruitingEnd: daily[fruitingEndIdx].date,
        hasIdealSoilSoon: true,
        daysToFruiting: fruitingStartIdx - startIndex,
      };
    } else {
      return {
        hasShock: true,
        shockDate: daily[shockDayIdx].date,
        shockRainAmount: maxRainAmount,
        shockTempDrop: maxTempDrop,
        hasIdealSoilSoon: false,
      };
    }
  }

  return { hasShock: false };
}

export const PRESET_LOCATIONS = [
  { id: "salzburg", name: "Salzburg, Austria", latitude: 47.8095, longitude: 13.055, radius: 25, isPreset: true },
  { id: "munich", name: "Munich (Bavarian Foothills), Germany", latitude: 47.9351, longitude: 11.582, radius: 35, isPreset: true },
  { id: "bolzano", name: "Bolzano (Dolomites), Italy", latitude: 46.4908, longitude: 11.3398, radius: 20, isPreset: true },
  { id: "blackforest", name: "Freiburg (Black Forest), Germany", latitude: 47.999, longitude: 7.8421, radius: 30, isPreset: true },
  { id: "innsbruck", name: "Innsbruck, Austria", latitude: 47.2692, longitude: 11.4041, radius: 20, isPreset: true },
  { id: "sondrio", name: "Sondrio (Valtellina), Italy", latitude: 46.1691, longitude: 9.8715, radius: 25, isPreset: true },
  { id: "graz", name: "Graz (Styrian Forests), Austria", latitude: 47.0707, longitude: 15.4395, radius: 20, isPreset: true }
];
