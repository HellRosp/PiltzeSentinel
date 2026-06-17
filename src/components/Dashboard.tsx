import React, { useState } from "react";
import { 
  CloudRain, Thermometer, Wind, Snowflake, Droplets, ArrowRight, HelpCircle, AlertCircle, Info, Sparkles, Layers, MapPin 
} from "lucide-react";
import { DailyWeather, ScoreBreakdown, Dictionary } from "../types";
import { analyzeForecastData } from "../utils/algorithm";

interface DashboardProps {
  weatherData: DailyWeather[] | null;
  scoreBreakdown: ScoreBreakdown | null;
  elevationBands: ScoreBreakdown[] | null;
  loading: boolean;
  error: string;
  isSimulating: boolean;
  locationName: string;
  t: Dictionary;
  language: "en" | "it";
}

export default function Dashboard({
  weatherData,
  scoreBreakdown,
  elevationBands,
  loading,
  error,
  isSimulating,
  locationName,
  t,
  language,
}: DashboardProps) {
  const [hoveredDay, setHoveredDay] = useState<number | null>(null);

  if (loading) {
    return (
      <div className="bg-card-bg border border-dark-border rounded-3xl p-12 text-center shadow-lg flex flex-col items-center justify-center min-h-[450px]" id="dashboard-loading">
        <div className="relative w-16 h-16 mb-4">
          <div className="absolute inset-0 rounded-full border-4 border-dark-border animate-pulse"></div>
          <div className="absolute inset-x-0 top-0 h-full w-full rounded-full border-4 border-t-accent-green border-x-transparent border-b-transparent animate-spin"></div>
        </div>
        <p className="text-gray-300 font-medium font-sans animate-pulse">{t.dashboardLoading}</p>
        <p className="text-xs text-gray-500 mt-1 font-mono">{t.dashboardLoadingSub}</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="bg-card-bg border border-red-950/40 rounded-3xl p-12 text-center shadow-lg flex flex-col items-center justify-center min-h-[450px]" id="dashboard-error">
        <div className="bg-red-950/20 text-red-400 border border-red-950/40 p-4 rounded-full mb-4">
          <AlertCircle className="h-10 w-10 animate-bounce" />
        </div>
        <h4 className="text-lg font-bold text-white">{t.dashboardErrorTitle}</h4>
        <p className="text-gray-400 text-sm max-w-sm mx-auto mt-2 leading-relaxed">{error}</p>
        <p className="text-xs text-gray-500 font-mono mt-4">{t.dashboardErrorSub}</p>
      </div>
    );
  }

  if (!weatherData || !scoreBreakdown) {
    return (
      <div className="bg-card-bg border border-dark-border rounded-3xl p-12 text-center shadow-lg flex flex-col items-center justify-center min-h-[450px]" id="dashboard-empty">
        <div className="bg-[#0A0A0B] p-4 rounded-full mb-4 text-gray-500">
          <Info className="h-10 w-10" />
        </div>
        <p className="text-gray-300 font-medium font-sans">{t.dashboardEmptyTitle}</p>
        <p className="text-xs text-gray-500 mt-1 font-mono">{t.dashboardEmptySub}</p>
      </div>
    );
  }

  const {
    totalScore,
    shockScore,
    incubationScore,
    max48hRain,
    tempDropOverShock,
    avgIncubationTemp,
    minIncubationTemp,
    avgIncubationHumidity,
    shockRainScore,
    shockDropScore,
    incubationTempScore,
    incubationHumidityScore,
    incubationNightScore,
    hasFreezingNights,
    freezingNightsCount,
    // Refined fields:
    daysInWindow,
    accumulatedGDD,
    freshnessStatusEn,
    freshnessStatusIt,
    hasForestCover,
    landCoverType,
    elevation,
    freshnessMultiplier,
    incubationStartDayIndex
  } = scoreBreakdown;

  const historicalDays = weatherData ? weatherData.slice(0, 14) : [];

  // Derivations for visual layout
  const averageSoilTemp7to28 = historicalDays.length > 0 
    ? (historicalDays.reduce((sum, d) => sum + (d.soilTemp7to28Mean ?? (d.tempMean - 1.2)), 0) / historicalDays.length) 
    : 14.5;

  const accumulatedWarmthDays = historicalDays.length > 0
    ? historicalDays.filter(d => { 
        const t_soil = d.soilTemp7to28Mean ?? (d.tempMean - 1.2); 
        return t_soil >= 12 && t_soil <= 18; 
      }).length 
    : 0;

  const incubationWindowStartsAt = (historicalDays.length > 0 && incubationStartDayIndex !== undefined && historicalDays[incubationStartDayIndex]) 
    ? historicalDays[incubationStartDayIndex].date 
    : (language === "it" ? "In attesa..." : "Incubating...");

  const freshnessStatus = language === "it" 
    ? (freshnessStatusIt || "Fase di incubazione") 
    : (freshnessStatusEn || "Incubation phase");

  const daysInIncubationWindow = daysInWindow ?? 0;
  const freshnessMultiplierVal = freshnessMultiplier ?? 1.0;

  // Render score description and dynamic accent bounds
  let scoreColor = "text-gray-400";
  let scoreBg = "bg-card-bg";
  let scoreBorder = "border-dark-border";
  let scoreDescription = t.descriptionLowProbability;

  if (totalScore >= 75) {
    scoreColor = "text-accent-green";
    scoreBg = "bg-[#142D1A]/60";
    scoreBorder = "border-[#2D5A34]/50";
    scoreDescription = t.descriptionHighProbability;
  } else if (totalScore >= 50) {
    scoreColor = "text-amber-400";
    scoreBg = "bg-[#1F190D]/60";
    scoreBorder = "border-amber-900/30";
    scoreDescription = t.descriptionMediumProbability;
  }

  // --- SVG TIMELINE GENERATION CONTROLS ---
  // Chart dimensions
  const svgWidth = 720;
  const svgHeight = 280;
  const paddingLeft = 45;
  const paddingRight = 45;
  const paddingTop = 35;
  const paddingBottom = 40;

  const chartWidth = svgWidth - paddingLeft - paddingRight;
  const chartHeight = svgHeight - paddingTop - paddingBottom;

  // Max bounds
  const temps = historicalDays.map(d => d.tempMean);
  const maxTemp = Math.ceil(Math.max(...temps, 25));
  const minTemp = Math.floor(Math.min(...temps, 5));
  
  const rains = historicalDays.map(d => d.precipitation);
  const maxRain = Math.max(...rains, 10);

  // Scaler functions
  const getX = (index: number) => paddingLeft + (index * chartWidth) / 13;
  
  // Temp scales from minTemp to maxTemp
  const getYTemp = (temp: number) => {
    const range = maxTemp - minTemp || 1;
    return paddingBottom + chartHeight - ((temp - minTemp) * chartHeight) / range;
  };

  // Rain scales from 0 to maxRain
  const getYRain = (rainValue: number) => {
    return paddingBottom + chartHeight - (rainValue * (chartHeight * 0.7)) / maxRain; // Limit rain bar height to 70% of chart
  };

  // Calculate points for Temperature Line
  const tempPoints = historicalDays
    .map((day, idx) => `${getX(idx)},${getYTemp(day.tempMean)}`)
    .join(" ");

  return (
    <div className="space-y-6" id="dashboard-main">
      
      {/* 2. DUAL SCORES & RADIAL GAUGE */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Probability Radial Gauge */}
        <div className="bg-card-bg border border-dark-border rounded-3xl p-6 shadow-lg flex flex-col items-center justify-center text-center">
          <p className="text-[11px] font-semibold text-gray-500 font-mono tracking-wider uppercase mb-4">
            {t.yieldProbabilityTitle}
          </p>
          
          <div className="relative w-36 h-36 flex items-center justify-center">
            {/* Draw beautiful SVG dial */}
            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
              {/* Back track Circle */}
              <circle
                cx="50"
                cy="50"
                r="40"
                className="stroke-dark-bg fill-none"
                strokeWidth="7"
              />
              {/* Foreground progress Circle */}
              <circle
                cx="50"
                cy="50"
                r="40"
                className={`fill-none transition-all duration-1000 ${
                  totalScore >= 75
                    ? "stroke-accent-green"
                    : totalScore >= 50
                    ? "stroke-amber-400"
                    : "stroke-gray-600"
                }`}
                strokeWidth="7"
                strokeDasharray={`${2 * Math.PI * 40}`}
                strokeDashoffset={`${2 * Math.PI * 40 * (1 - totalScore / 100)}`}
                strokeLinecap="round"
              />
            </svg>
            
            {/* Overlay percentage text */}
            <div className="absolute flex flex-col items-center justify-center">
              <span className={`text-3xl font-extrabold font-mono tracking-tight leading-none ${
                totalScore >= 75
                  ? "text-accent-green"
                  : totalScore >= 50
                  ? "text-amber-400"
                  : "text-gray-400"
              }`}>
                {totalScore}%
              </span>
              <span className="text-[10px] text-gray-500 font-bold font-sans tracking-wide uppercase mt-1 leading-none">
                {totalScore >= 75 ? t.excellentLabel : totalScore >= 50 ? t.moderateLabel : t.dormantLabel}
              </span>
            </div>
          </div>

          {isSimulating && (
            <div className="mt-4 bg-amber-950/20 text-amber-400 border border-amber-900/40 py-1 px-2.5 rounded-full text-[10px] font-semibold flex items-center space-x-1">
              <Sparkles className="h-3 w-3 text-amber-500" />
              <span>{t.buttonSimulation}</span>
            </div>
          )}
        </div>

        {/* Detailed scoring cards */}
        <div className={`border rounded-3xl p-6 shadow-lg col-span-1 md:col-span-2 flex flex-col justify-between transition-all ${scoreBg} ${scoreBorder}`}>
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-gray-400 text-[11px] font-bold font-mono tracking-wider uppercase">
                {t.activeAnalysisNodeTitle}
              </p>
              <span className="text-xs font-semibold px-2.5 py-0.5 bg-dark-bg text-[#E0E0E0] border border-dark-border rounded-md">
                {t.dynamicProbeSubtitle}
              </span>
            </div>
            
            <h3 className="text-white font-extrabold font-sans text-xl leading-snug">
              {locationName}
            </h3>
            
            <p className="text-gray-300 text-xs mt-2.5 leading-relaxed">
              {scoreDescription}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 mt-4 pt-4 border-t border-dark-border/40">
            {/* Shock Component Progress */}
            <div>
              <div className="flex justify-between text-xs font-semibold text-gray-300 font-mono mb-1">
                <span>{t.shockPhaseTitle}</span>
                <span className="text-white">{shockScore}/40</span>
              </div>
              <div className="w-full bg-dark-bg h-2 rounded-full overflow-hidden">
                <div
                  className="bg-amber-400 h-full rounded-full transition-all"
                  style={{ width: `${(shockScore / 40) * 100}%` }}
                ></div>
              </div>
            </div>

            {/* Incubation Component Progress */}
            <div>
              <div className="flex justify-between text-xs font-semibold text-gray-300 font-mono mb-1">
                <span>{t.incubationPhaseTitle}</span>
                <span className="text-white">{incubationScore}/60</span>
              </div>
              <div className="w-full bg-dark-bg h-2 rounded-full overflow-hidden">
                <div
                  className="bg-accent-green h-full rounded-full transition-all"
                  style={{ width: `${(incubationScore / 60) * 100}%` }}
                ></div>
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* 3. CUSTOM SVG TIMELINE CHART */}
      <div className="bg-card-bg border border-dark-border rounded-3xl p-5 md:p-6 shadow-lg">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-4">
          <div>
            <h4 className="text-white font-bold font-sans text-sm tracking-wide uppercase">
              {t.microclimateTimelineTitle}
            </h4>
            <p className="text-[10px] text-gray-500 font-mono mt-0.5">
              {t.microclimateTimelineSub}
            </p>
          </div>

          {/* Legend */}
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] font-medium text-gray-400">
            <span className="flex items-center">
              <span className="w-2.5 h-2.5 bg-sky-500 border border-sky-400 opacity-60 rounded mr-1.5 inline-block"></span>
              {t.legendRainfall}
            </span>
            <span className="flex items-center">
              <span className="w-3 h-0.5 bg-accent-green relative inline-block mr-1.5">
                <span className="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 w-1.5 h-1.5 rounded-full bg-accent-green"></span>
              </span>
              {t.legendTemp}
            </span>
          </div>
        </div>

        {/* SVG Drawing Container */}
        <div className="w-full relative bg-[#0D0D0E] border border-dark-border rounded-2xl overflow-hidden p-2">
          
          <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-auto select-none" id="weather-timeline-svg">
            
            {/* Background Phase Shades */}
            {/* Days 10-14 ago (representing indexes 0 to 4) */}
            <rect
              x={getX(0)}
              y={paddingTop}
              width={getX(4) - getX(0)}
              height={chartHeight}
              className="fill-amber-500/[0.04] stroke-none"
            />
            
            {/* Days 1-9 ago (representing indexes 5 to 13) */}
            <rect
              x={getX(5)}
              y={paddingTop}
              width={getX(13) - getX(5)}
              height={chartHeight}
              className="fill-accent-green/[0.03] stroke-none"
            />

            {/* Horizontal Grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((ratio, index) => {
              const yVal = paddingTop + ratio * chartHeight;
              return (
                <line
                  key={index}
                  x1={paddingLeft}
                  y1={yVal}
                  x2={svgWidth - paddingRight}
                  y2={yVal}
                  className="stroke-dark-border/40"
                  strokeWidth="1"
                />
              );
            })}

            {/* Phase Labels at top */}
            <text
              x={(getX(0) + getX(4)) / 2}
              y={paddingTop - 12}
              textAnchor="middle"
              className="fill-amber-400 text-[10px] font-bold tracking-wider font-sans"
            >
              🌪️ {t.shockDialLabel}
            </text>
            <text
              x={(getX(5) + getX(13)) / 2}
              y={paddingTop - 12}
              textAnchor="middle"
              className="fill-accent-green text-[10px] font-bold tracking-wider font-sans"
            >
              🌿 {t.incubationDialLabel}
            </text>

            {/* --- PLOT DATA: PRECIPITATION BARS --- */}
            {historicalDays.map((day, idx) => {
              const xPos = getX(idx);
              const barWidth = 14;
              const yRainStart = getYRain(day.precipitation);
              const yBottom = paddingBottom + chartHeight;
              const barHeight = yBottom - yRainStart;

              if (day.precipitation <= 0) return null;

              return (
                <g key={`rain-${idx}`} className="group/bar">
                  <rect
                    x={xPos - barWidth / 2}
                    y={yRainStart}
                    width={barWidth}
                    height={Math.max(2, barHeight)}
                    className="fill-sky-500 hover:fill-sky-400 fill-opacity-40 stroke-sky-500 stroke-1 cursor-pointer transition-all"
                    rx="1.5"
                  />
                  {/* Small absolute mm label for rain above bars */}
                  <text
                    x={xPos}
                    y={yRainStart - 5}
                    textAnchor="middle"
                    className="fill-sky-400 font-mono font-bold text-[8px] opacity-0 group-hover/bar:opacity-100 transition-opacity"
                  >
                    {day.precipitation.toFixed(1)}mm
                  </text>
                </g>
              );
            })}

            {/* --- PLOT DATA: TEMPERATURE LINE --- */}
            <polyline
              points={tempPoints}
              className="fill-none stroke-accent-green stroke-2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {/* --- PLOT DATA: TEMPERATURE DOTS --- */}
            {historicalDays.map((day, idx) => {
              const xPos = getX(idx);
              const yPos = getYTemp(day.tempMean);
              const isHovered = hoveredDay === idx;

              return (
                <g
                  key={`temp-dot-${idx}`}
                  onMouseEnter={() => setHoveredDay(idx)}
                  onMouseLeave={() => setHoveredDay(null)}
                  className="cursor-pointer"
                >
                  <circle
                    cx={xPos}
                    cy={yPos}
                    r={isHovered ? "6" : "3.5"}
                    className={`stroke-card-bg stroke-[1.5px] transition-all ${
                      idx < 5 
                        ? "fill-amber-400" 
                        : "fill-accent-green"
                    }`}
                  />
                  
                  {/* Invisible pointer catcher for easy hovering */}
                  <circle
                    cx={xPos}
                    cy={yPos}
                    r="14"
                    className="fill-transparent stroke-none"
                    onMouseEnter={() => setHoveredDay(idx)}
                  />
                </g>
              );
            })}

            {/* --- AXIS TEXTS --- */}
            {/* Temperatures axis (Left) */}
            <text
              x={paddingLeft - 8}
              y={getYTemp(maxTemp)}
              textAnchor="end"
              alignmentBaseline="middle"
              className="fill-gray-500 font-mono text-[9px]"
            >
              {maxTemp}°C
            </text>
            <text
              x={paddingLeft - 8}
              y={getYTemp(minTemp)}
              textAnchor="end"
              alignmentBaseline="middle"
              className="fill-gray-500 font-mono text-[9px]"
            >
              {minTemp}°C
            </text>

            {/* Rains axis (Right) */}
            <text
              x={svgWidth - paddingRight + 8}
              y={getYRain(maxRain)}
              alignmentBaseline="middle"
              className="fill-sky-500 font-mono text-[9px]"
            >
              {maxRain.toFixed(0)}mm
            </text>
            <text
              x={svgWidth - paddingRight + 8}
              y={getYRain(0)}
              alignmentBaseline="middle"
              className="fill-sky-450 font-mono text-[9px]"
            >
              0mm
            </text>

            {/* Bottom Dates Axis */}
            {historicalDays.map((day, idx) => {
              const xPos = getX(idx);
              // Format a short date like "17.06" or similar
              let label = `D-${13 - idx}`;
              if (day.date && day.date.includes("-")) {
                const parts = day.date.split("-");
                if (parts[2]) {
                  label = `${parts[2]}.${parts[1]}`;
                }
              }
              
              return (
                <text
                  key={`label-${idx}`}
                  x={xPos}
                  y={svgHeight - paddingBottom + 16}
                  textAnchor="middle"
                  className="fill-gray-500 font-mono text-[9px]"
                >
                  {label}
                </text>
              );
            })}

          </svg>

          {/* Hover Overlay Card */}
          {hoveredDay !== null && historicalDays[hoveredDay] && (
            <div 
              className="absolute bg-[#121214] border border-dark-border rounded-xl p-3 shadow-2xl text-[11px] text-gray-300 pointer-events-none transition-all duration-100 z-15"
              style={{
                left: `${Math.min(75, Math.max(5, (hoveredDay / 13) * 100))}%`,
                top: "35%",
              }}
            >
              <p className="font-bold text-white border-b border-dark-border pb-1 mb-1 font-mono">
                {historicalDays[hoveredDay].date} ({language === "en" ? "Day" : "Giorno"} -{13 - hoveredDay})
              </p>
              <p className="flex justify-between space-x-4">
                <span>{t.avgTempLabel}:</span> 
                <span className="font-bold text-white">{historicalDays[hoveredDay].tempMean.toFixed(1)}°C</span>
              </p>
              <p className="flex justify-between space-x-4">
                <span>{t.nightLowLabel}:</span> 
                <span className="font-mono text-accent-green">{historicalDays[hoveredDay].tempMin.toFixed(1)}°C</span>
              </p>
              <p className="flex justify-between space-x-4">
                <span>{t.rainfallLabel}:</span> 
                <span className="text-sky-400 font-bold">{historicalDays[hoveredDay].precipitation.toFixed(1)} mm</span>
              </p>
              <p className="flex justify-between space-x-4">
                <span>{t.humidityLabel}:</span> 
                <span className="font-mono text-white">{historicalDays[hoveredDay].humidityMean.toFixed(0)}%</span>
              </p>
            </div>
          )}

        </div>
      </div>

      {/* BRAND NEW FEATURE: FORWARD-LOOKING 16-DAY FORECAST & PROJECTIONS */}
      {weatherData && weatherData.length > 14 && (
        <div className="bg-card-bg border border-dark-border rounded-3xl p-5 md:p-6 shadow-lg animate-fade-in" id="forward-forecasting-bento">
          <div className="border-b border-dark-border pb-3 mb-5 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h4 className="text-white font-bold font-sans text-sm tracking-wide uppercase flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent-green" />
                <span>{language === "it" ? "ANALISI FORECAST 16-GIORNI E FINESTRE DI FRUTTIFICAZIONE" : "🔮 FORWARD-LOOKING 16-DAY FORECAST & FRUITING CALENDAR"}</span>
              </h4>
              <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                {language === "it"
                  ? "Analisi predittiva sui vettori meteorologici futuri. Stima provvisoria dei picchi di raccolta non fusi con l'indice retrospettivo di confidenza corrente."
                  : "Predictive micro-simulation tracking incoming weather fronts. High/Low confidence zones are separated from and do not affect the retrospective overall indicator."}
              </p>
            </div>
            <span className="text-[9px] font-mono uppercase font-bold text-accent-green px-2 py-0.5 bg-forest-bg border border-forest-border rounded-md">
              Outlook Next 16 Days
            </span>
          </div>

          {/* Core Analytics: Shock highlights & Fruiting Estimates */}
          {(() => {
            const proj = analyzeForecastData(weatherData, 14);
            const days = weatherData.slice(14);
            
            return (
              <div className="space-y-6">
                
                {/* 2-Column Info Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  
                  {/* Shock Event Card */}
                  <div className={`p-4 rounded-2xl border ${
                    proj.hasShock 
                      ? "bg-amber-955 bg-opacity-20 border-amber-900/40 text-amber-300" 
                      : "bg-[#0A0A0B] border-dark-border/40 text-gray-400"
                  }`}>
                    <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider mb-2">
                      <CloudRain className="h-4 w-4" />
                      <span>{language === "it" ? "Shock Termico / Idrico Previsto" : "⚡ Prospective Thermal/Water Shock"}</span>
                    </div>
                    {proj.hasShock ? (
                      <div className="space-y-1">
                        <p className="text-xs text-white leading-relaxed">
                          {language === "it"
                            ? `Trovato shock valido per il giorno ${proj.shockDate || ""}.`
                            : `Qualifying shock front detected on ${proj.shockDate || ""}.`}
                        </p>
                        <div className="grid grid-cols-2 gap-2 mt-2 pt-2 border-t border-amber-900/20 text-[10px] font-mono">
                          <div>
                            <span className="text-gray-500 block">PRECIPITATION</span>
                            <span className="text-amber-400 font-extrabold">{proj.shockRainAmount?.toFixed(1)} mm</span>
                          </div>
                          <div>
                            <span className="text-gray-500 block">TEMPERATURE DROP</span>
                            <span className="text-amber-400 font-extrabold">-{proj.shockTempDrop?.toFixed(1)} °C</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-gray-500 leading-normal">
                        {language === "it"
                          ? "Nessuno shock convettivo previsto nella prima settimana forecast (affidabilità alta). Controlla aggiornamenti quotidiani."
                          : "No sudden precipitation shocks detected in the immediate 1-7 day forecast. Mushrooms require an active convective storm event to begin cellular division."}
                      </p>
                    )}
                  </div>

                  {/* Fruiting Calculation Card */}
                  <div className={`p-4 rounded-2xl border ${
                    proj.hasIdealSoilSoon
                      ? "bg-forest-bg border-forest-border/40 text-accent-green"
                      : "bg-[#0A0A0B] border-dark-border/40 text-gray-400"
                  }`}>
                    <div className="flex items-center space-x-2 text-xs font-bold uppercase tracking-wider mb-2">
                      <Droplets className="h-4 w-4" />
                      <span>{language === "it" ? "Finestra Provvisoria di Raccolta" : "🍄 Provisional Fruiting Window"}</span>
                    </div>
                    {proj.hasIdealSoilSoon ? (
                      <div className="space-y-1">
                        <p className="text-xs text-white leading-relaxed">
                          {language === "it"
                            ? `Finestra di fruttificazione stimata dal ${proj.provisionalFruitingStart} al ${proj.provisionalFruitingEnd}.`
                            : `Estimated sporocarp development projected from ${proj.provisionalFruitingStart} to ${proj.provisionalFruitingEnd}.`}
                        </p>
                        <p className="text-[10px] font-mono text-gray-400 mt-2">
                          {language === "it"
                            ? `Attivazione micelio stimata il ${proj.soilActivationDate} (suolo 12-18°C) con lag adattivo +3-6 giorni.`
                            : `Deep soil activates on ${proj.soilActivationDate} (12-18°C range) with subsequent adaptive lag.`}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <p className="text-xs text-stone-500 leading-normal">
                          {language === "it"
                            ? "Finestra di raccolta non definita: le temperature del suolo previste rimangono stagnanti fuori dal range ottimale di fruttificazione (12°C - 18°C)."
                            : "Fruiting window inactive: projected deep soil temperatures (7-28cm) do not match the necessary biological warmth activation threshold."}
                        </p>
                      </div>
                    )}
                  </div>

                </div>

                {/* Horizontal Calendar Timeline Grid */}
                <div className="space-y-2">
                  <div className="flex justify-between items-center text-[10px] uppercase font-mono font-bold tracking-wide">
                    <span className="text-accent-green border-b border-accent-green/20 pb-0.5">High Confidence Zone (Days 1–7)</span>
                    <span className="text-gray-500 border-b border-gray-850 pb-0.5">Extended Forecast (Days 8–16)</span>
                  </div>

                  {/* Horizontal Scroll Bar */}
                  <div className="flex space-x-3 overflow-x-auto pb-3 pt-1 scrollbar-styled pr-1">
                    {days.map((day, index) => {
                      const isHighConfidence = index < 7;
                      const dateParts = day.date.split("-");
                      const formattedDate = dateParts.length === 3 ? `${dateParts[1]}/${dateParts[2]}` : day.date;
                      
                      // Check if this day is within our fruiting projection
                      let isFruitingDay = false;
                      if (proj.provisionalFruitingStart && proj.provisionalFruitingEnd) {
                        isFruitingDay = day.date >= proj.provisionalFruitingStart && day.date <= proj.provisionalFruitingEnd;
                      }

                      // Check if soil temperature is ideal (12-18°C)
                      const t_soil = day.soilTemp7to28Mean ?? (day.tempMean - 1.2);
                      const isSoilIdeal = t_soil >= 12 && t_soil <= 18;

                      // Is it the shock day?
                      const isShockDay = proj.hasShock && day.date === proj.shockDate;

                      return (
                        <div 
                          key={index} 
                          className={`flex-shrink-0 w-[84px] p-2.5 rounded-xl border text-center transition duration-150 flex flex-col justify-between space-y-2 relative ${
                            isShockDay
                              ? "bg-amber-950/30 border-amber-500/60"
                              : isFruitingDay
                              ? "bg-[#112d1b]/30 border-accent-green/60"
                              : isHighConfidence
                              ? "bg-[#0D0D0E] border-dark-border/80"
                              : "bg-[#09090A]/40 border-dark-border/20 opacity-80"
                          }`}
                        >
                          {/* Indicator badge on top corner */}
                          <div className="absolute top-1 right-1">
                            {isShockDay ? (
                              <span className="w-1.5 h-1.5 bg-amber-500 rounded-full inline-block animate-ping"></span>
                            ) : isFruitingDay ? (
                              <span className="w-1.5 h-1.5 bg-accent-green rounded-full inline-block animate-ping"></span>
                            ) : null}
                          </div>

                          <div className="space-y-1">
                            <span className="text-[10px] font-bold text-white block leading-none">+{index + 1}d</span>
                            <span className="text-[9px] font-mono text-gray-500 block leading-none">{formattedDate}</span>
                          </div>

                          {/* Weather Stats info */}
                          <div className="space-y-1 py-1">
                            <span className="text-xs font-mono font-bold text-white block leading-none">{day.tempMean.toFixed(0)}°C</span>
                            {day.precipitation > 0 ? (
                              <span className="text-[8px] font-mono font-extrabold text-[#3a82f6] flex items-center justify-center gap-0.5">
                                <span className="w-1 h-1 bg-[#3a82f6] rounded-full inline-block"></span>
                                {day.precipitation.toFixed(0)}mm
                              </span>
                            ) : (
                              <span className="text-[8px] font-mono text-gray-600 block leading-none">dry</span>
                            )}
                          </div>

                          {/* Biological marker badge */}
                          <div className="pt-1 border-t border-white/[0.04]">
                            {isShockDay ? (
                              <span className="text-[8px] font-mono font-extrabold uppercase bg-amber-950 text-amber-400 px-1 py-0.5 rounded border border-amber-900/50 block leading-none">SHOCK ⚡</span>
                            ) : isFruitingDay ? (
                              <span className="text-[8px] font-mono font-extrabold uppercase bg-forest-bg text-accent-green px-1 py-0.5 rounded border border-forest-border block leading-none">YIELD 🍄</span>
                            ) : isSoilIdeal ? (
                              <span className="text-[8px] font-mono bg-stone-900 text-stone-400 px-1 py-0.5 rounded border border-stone-800 block leading-none">SOIL 🌱</span>
                            ) : (
                              <span className="text-[8px] font-mono text-gray-700 block leading-none">-</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              </div>
            );
          })()}
        </div>
      )}

      {/* BRAND NEW FEATURE: SUB-SAMPLED AREA PROFILE & ELEVATION BANDS */}
      {elevationBands && elevationBands.length > 0 && (
        <div className="bg-card-bg border border-dark-border rounded-3xl p-5 md:p-6 shadow-lg animate-fade-in" id="elevation-bands-bento">
          <div className="border-b border-dark-border pb-3 mb-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
            <div>
              <h4 className="text-white font-bold font-sans text-sm tracking-wide uppercase flex items-center gap-2">
                <Layers className="h-4 w-4 text-accent-green" />
                <span>{language === "it" ? "PROFILO ELEVAZIONALE SOTTO-CAMPIONATO" : "SUB-SAMPLED ELEVATION PROFILER"}</span>
              </h4>
              <p className="text-[10px] text-gray-500 font-mono mt-0.5">
                {language === "it"
                  ? "Analisi coordinata indipendente basata su campionamento a griglia e sensibilità orografica."
                  : "Independent coordinate sub-sampling across your defined radius with orographic adjustment."}
              </p>
            </div>
            <span className="text-[9px] font-mono uppercase font-bold text-accent-green px-2 py-0.5 bg-forest-bg border border-forest-border rounded-md">
              {elevationBands.length} Sample Points
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {elevationBands.map((band, idx) => {
              const isPeak = band.totalScore >= 70;
              const isMod = band.totalScore >= 40 && band.totalScore < 70;
              
              let badgeColor = "bg-stone-900 text-stone-400 border-stone-800";
              if (isPeak) badgeColor = "bg-forest-bg text-accent-green border-forest-border";
              else if (isMod) badgeColor = "bg-amber-950/20 text-amber-400 border-amber-900/30";

              return (
                <div key={idx} className="p-4 bg-[#09090B] border border-dark-border/40 rounded-2xl flex flex-col justify-between space-y-3 hover:border-dark-border/80 transition duration-150">
                  <div className="space-y-1">
                    <div className="flex justify-between items-start">
                      <span className="text-xs font-extrabold text-white">{band.bandName}</span>
                      <span className="text-[10px] text-stone-400 font-mono font-semibold">{band.elevation}m</span>
                    </div>
                    <p className="text-[10px] font-mono text-gray-500 leading-normal flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${band.hasForestCover ? "bg-accent-green animate-pulse" : "bg-red-500"}`}></span>
                      <span>{band.landCoverType}</span>
                    </p>
                  </div>

                  <div className="space-y-2">
                    <div className="w-full bg-stone-900 h-1.5 rounded-full overflow-hidden border border-dark-border/10">
                      <div 
                        className={`h-full rounded-full ${isPeak ? "bg-accent-green" : isMod ? "bg-amber-500" : "bg-stone-700"}`}
                        style={{ width: `${band.totalScore}%` }}
                      ></div>
                    </div>
                    <div className="flex justify-between items-center text-[10px] font-mono">
                      <span className="text-gray-500">Mushroom Index:</span>
                      <span className={`font-extrabold ${isPeak ? "text-accent-green" : isMod ? "text-amber-400" : "text-gray-400"}`}>
                        {band.totalScore}%
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BRAND NEW FEATURE: ADAPTIVE INCUBATION & PATHOGEN DECAY CARD */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6" id="mycelium-adaptive-soil">
        {/* Soil Environment */}
        <div className="bg-card-bg border border-dark-border rounded-3xl p-6 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-white font-bold font-sans text-xs tracking-wider uppercase mb-4">
              <Thermometer className="h-4.5 w-4.5 text-accent-green" />
              <span>{language === "it" ? "SPAZIO BIOLOGICO MICELIO (SUOLO 7-28CM)" : "MYCELIUM ROOT ENVIRONMENT (SOIL TEMP 7-28CM)"}</span>
            </div>
            
            <p className="text-xs text-gray-300 leading-relaxed">
              {language === "it"
                ? "Il micelio del Porcino vegeta stabilmente quando la temperatura del suolo in profondità si assesta tra 12°C e 18°C. Le temperature dell'aria sono invece utilizzate per escludere gelate tardive."
                : "The subterranean Porcini mycelium thrives when deep soil temperature anchors consistently within 12°C to 18°C. Air temperature is tracked primarily to gauge emerging cap frost risks."}
            </p>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="bg-[#09090B] p-3 rounded-xl border border-dark-border/40 text-left">
                <span className="text-[10px] text-gray-500 uppercase font-mono block">{language === "it" ? "SUOLO IN PROFONDITÀ" : "MEAN SOIL TEMP (7-28cm)"}</span>
                <span className="text-sm font-extrabold text-accent-green font-mono">
                  {averageSoilTemp7to28 ? `${averageSoilTemp7to28.toFixed(1)} °C` : "N/A"}
                </span>
              </div>
              <div className="bg-[#09090B] p-3 rounded-xl border border-dark-border/40 text-left">
                <span className="text-[10px] text-gray-500 uppercase font-mono block">{language === "it" ? "ACCUMOLO TERMICO GDD" : "DEGREE DAYS IN RANGE"}</span>
                <span className="text-sm font-extrabold text-white font-mono">
                  {accumulatedWarmthDays ?? 0} {language === "it" ? "Giorni" : "Days"}
                </span>
              </div>
            </div>
          </div>
          
          <div className="mt-4 pt-3 border-t border-dark-border/30 text-[10px] font-mono text-gray-500">
            {language === "it" 
              ? "Inoculo attivato il: " 
              : "Ideal myceliar window established on: "}
            <span className="text-white font-bold">{incubationWindowStartsAt || "Incubating..."}</span>
          </div>
        </div>

        {/* Freshness & Decay Tracking */}
        <div className="bg-card-bg border border-dark-border rounded-3xl p-6 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 text-white font-bold font-sans text-xs tracking-wider uppercase mb-4">
              <Sparkles className="h-4.5 w-4.5 text-amber-500" />
              <span>{language === "it" ? "DECADIMENTO & FINESTRA DI RACCOLTA" : "FUNGAL FRESHNESS & HARVEST WINDOW"}</span>
            </div>

            <p className="text-xs text-gray-300 leading-relaxed">
              {language === "it"
                ? "Il ciclo vitale del carpoforo dura 10-12 giorni. Il picco biologico di commestibilità avviene tra il giorno 3 e 6; successivamente i funghi marciscono o diventano vermosi."
                : "A sporocarp caps' life cycle spans 10-12 days before decay sets in. Optimal biological freshness triggers around day 3-6 of stable window, followed by soft, woody, or wormy degradation."}
            </p>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="bg-[#09090B] p-3 rounded-xl border border-dark-border/40 text-left">
                <span className="text-[10px] text-gray-500 uppercase font-mono block">{language === "it" ? "GIORNI IN FINESTRA" : "DAYS ACTIVE IN WINDOW"}</span>
                <span className="text-sm font-extrabold text-amber-400 font-mono">
                  {daysInIncubationWindow ?? 0} d
                </span>
              </div>
              <div className="bg-[#09090B] p-3 rounded-xl border border-dark-border/40 text-left">
                <span className="text-[10px] text-gray-500 uppercase font-mono block">{language === "it" ? "STATO DEPERIMENTO" : "ESTIMATED QUALITY"}</span>
                <span className={`text-[11px] font-extrabold uppercase tracking-wide block truncate ${
                  freshnessStatus === "Peak Emergence" || freshnessStatus === "Sorgenza Picco" || (freshnessStatus && freshnessStatus.toLowerCase().includes("peak"))
                    ? "text-accent-green"
                    : freshnessStatus === "Window Closing" || freshnessStatus === "Fineestra Chiusura" || (freshnessStatus && freshnessStatus.toLowerCase().includes("close"))
                    ? "text-red-400"
                    : "text-amber-400"
                }`}>
                  {freshnessStatus}
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-dark-border/30 text-[10px] font-mono text-gray-500 flex justify-between items-center">
            <span>{language === "it" ? "Moltiplicatore Freschezza:" : "Freshness Modifier Factor:"}</span>
            <span className="text-white font-bold">x{(freshnessMultiplierVal ?? 1.0).toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* 4. EXACT METEOROLOGICAL BREAKDOWN SCORECARD */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        {/* Shock Panel Metrics */}
        <div className="bg-card-bg border border-dark-border rounded-3xl p-6 shadow-lg">
          <div className="flex items-center space-x-2 text-amber-400 font-bold font-sans text-xs tracking-wider uppercase mb-4">
            <CloudRain className="h-4.5 w-4.5 text-amber-500 animate-pulse" />
            <span>{t.shockPanelTitle}: {shockScore}/40</span>
          </div>

          <div className="space-y-4">
            
            <div className="flex justify-between items-center bg-[#0D0D0E] p-3.5 rounded-2xl border border-dark-border/60">
              <div>
                <p className="text-xs font-bold text-white font-sans">{t.max48hRainTitle}</p>
                <p className="text-[10px] text-gray-500 font-mono mt-0.5">{t.max48hRainSub}</p>
              </div>
              <div className="text-right">
                <span className={`text-base font-extrabold font-mono ${
                  max48hRain >= 18 ? "text-accent-green" : max48hRain >= 8 ? "text-amber-400" : "text-gray-500"
                }`}>
                  {max48hRain.toFixed(1)} mm
                </span>
                <p className="text-[9px] text-gray-500 font-mono">({Math.round((shockRainScore / 25) * 100)}% {t.matchLabel})</p>
              </div>
            </div>

            <div className="flex justify-between items-center bg-[#0D0D0E] p-3.5 rounded-2xl border border-dark-border/60">
              <div>
                <p className="text-xs font-bold text-white font-sans">{t.tempDropTitle}</p>
                <p className="text-[10px] text-gray-500 font-mono mt-0.5">{t.tempDropSub}</p>
              </div>
              <div className="text-right">
                <span className={`text-base font-extrabold font-mono ${
                  tempDropOverShock >= 3.5 ? "text-accent-green" : tempDropOverShock >= 1.5 ? "text-amber-400" : "text-gray-500"
                }`}>
                  -{tempDropOverShock.toFixed(1)} °C
                </span>
                <p className="text-[9px] text-gray-500 font-mono">({Math.round((shockDropScore / 15) * 100)}% {t.dropLabel})</p>
              </div>
            </div>

          </div>
        </div>

        {/* Incubation Panel Metrics */}
        <div className="bg-card-bg border border-dark-border rounded-3xl p-6 shadow-lg">
          <div className="flex items-center space-x-2 text-accent-green font-bold font-sans text-xs tracking-wider uppercase mb-4">
            <Droplets className="h-4.5 w-4.5 text-accent-green" />
            <span>{t.incubationPanelTitle}: {incubationScore}/60</span>
          </div>

          <div className="space-y-3.5">
            
            <div className="flex justify-between items-center bg-[#0D0D0E] p-2.5 px-3.5 rounded-xl border border-dark-border/60">
              <span className="text-xs font-semibold text-gray-300 font-sans">{t.avgIncubationWarmthTitle}</span>
              <div className="text-right">
                <span className={`text-xs font-bold font-mono ${
                  avgIncubationTemp >= 14 && avgIncubationTemp <= 24 ? "text-accent-green" : "text-amber-400"
                }`}>
                  {avgIncubationTemp.toFixed(1)} °C
                </span>
                <span className="text-[9px] text-gray-500 ml-1.5 font-mono">({Math.round((incubationTempScore/25)*100)}% {t.efficiencyLabel})</span>
              </div>
            </div>

            <div className="flex justify-between items-center bg-[#0D0D0E] p-2.5 px-3.5 rounded-xl border border-dark-border/60">
              <span className="text-xs font-semibold text-gray-300 font-sans">{t.avgCultivationHumidityTitle}</span>
              <div className="text-right">
                <span className={`text-xs font-bold font-mono ${
                  avgIncubationHumidity >= 68 ? "text-accent-green" : "text-amber-400"
                }`}>
                  {avgIncubationHumidity.toFixed(0)}%
                </span>
                <span className="text-[9px] text-gray-500 ml-1.5 font-mono">({Math.round((incubationHumidityScore/20)*100)}% {t.wetnessLabel})</span>
              </div>
            </div>

            <div className="flex justify-between items-center bg-[#0D0D0E] p-2.5 px-3.5 rounded-xl border border-dark-border/60">
              <span className="text-xs font-semibold text-gray-300 font-sans">{t.minNightlyTempTitle}</span>
              <div className="text-right flex items-center space-x-2">
                {freezingNightsCount > 0 ? (
                  <span className="bg-red-950/40 text-red-400 border border-red-900/30 text-[9px] font-bold px-1.5 py-0.5 rounded flex items-center font-sans tracking-wide">
                    <Snowflake className="h-3 w-3 mr-0.5" />
                    {freezingNightsCount} {t.frostNightsLabel} (-{Math.round(freezingNightsCount * 3.5)} pts)
                  </span>
                ) : null}
                <span className={`text-xs font-bold font-mono ${
                  minIncubationTemp >= 8 ? "text-accent-green" : minIncubationTemp > 3 ? "text-amber-400" : "text-red-400 font-extrabold"
                }`}>
                  {minIncubationTemp.toFixed(1)} °C
                </span>
              </div>
            </div>

          </div>
        </div>

      </div>

    </div>
  );
}
