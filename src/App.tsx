import React, { useState, useEffect } from "react";
import { 
  Compass, MapPin, Sparkles, Bell, Activity, Code, FileText, Send, Check, Heart, Feather, AlertTriangle, HelpCircle, Database, Layers
} from "lucide-react";
import { ForagingLocation, DailyWeather, ScoreBreakdown, NotificationSettings, PredictionLog } from "./types";
import { PRESET_LOCATIONS, aggregateHourlyToDaily, calculatePorciniScore, generateGridPoints, calculatePorciniScoreAdaptive, analyzeForecastData } from "./utils/algorithm";
import Sidebar from "./components/Sidebar";
import Dashboard from "./components/Dashboard";
import PythonExporter from "./components/PythonExporter";
import EducationalWiki from "./components/EducationalWiki";
import { translations } from "./utils/translations";

export default function App() {
  // 1. STATE INITIALIZATION
  const [language, setLanguage] = useState<"en" | "it">(() => {
    const saved = localStorage.getItem("foraging_language");
    return (saved === "it" || saved === "en") ? saved : "en";
  });
  
  const t = translations[language];

  const [locations, setLocations] = useState<ForagingLocation[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<ForagingLocation>(PRESET_LOCATIONS[0]);
  const [weatherData, setWeatherData] = useState<DailyWeather[] | null>(null);
  const [scoreBreakdown, setScoreBreakdown] = useState<ScoreBreakdown | null>(null);
  const [elevationBands, setElevationBands] = useState<ScoreBreakdown[] | null>(null);
  const [predictionLogs, setPredictionLogs] = useState<PredictionLog[]>(() => {
    const saved = localStorage.getItem("foraging_prediction_logs");
    if (saved) {
      try {
        return JSON.parse(saved);
      } catch (e) {
        return [];
      }
    }
    return [];
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<"dashboard" | "blueprints" | "exporter" | "logs">("dashboard");
  const [isSimulating, setIsSimulating] = useState(false);

  // In-app alert system toast
  const [toast, setToast] = useState<{ message: string; type: "success" | "error" | "info" } | null>(null);

  const handleLanguageChange = (lang: "en" | "it") => {
    setLanguage(lang);
    localStorage.setItem("foraging_language", lang);
    const text = translations[lang].toastLanguageChanged;
    showToast(text, "success");
  };


  // Load favorites from local storage
  useEffect(() => {
    const saved = localStorage.getItem("foraging_locations");
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setLocations(parsed);
        if (parsed.length > 0) {
          setSelectedLocation(parsed[0]);
        }
      } catch (e) {
        setLocations(PRESET_LOCATIONS);
      }
    } else {
      setLocations(PRESET_LOCATIONS);
    }
  }, []);

  // Webhook and Alert settings
  const [notificationSettings, setNotificationSettings] = useState<NotificationSettings>({
    telegramToken: "",
    telegramChatId: "",
    discordWebhook: "",
    emailAddress: "",
    probabilityThreshold: 75,
    enableDesktopAlerts: true,
  });

  // Load custom alerts from localStorage
  useEffect(() => {
    const savedAlerts = localStorage.getItem("foraging_alerts_config");
    if (savedAlerts) {
      try {
        setNotificationSettings(JSON.parse(savedAlerts));
      } catch (e) {
        // use default
      }
    }
  }, []);

  // Persist alerts on edit change
  useEffect(() => {
    localStorage.setItem("foraging_alerts_config", JSON.stringify(notificationSettings));
  }, [notificationSettings]);

  // Toast auto-clear helper
  const showToast = (message: string, type: "success" | "error" | "info" = "info") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 5000);
  };

  // 2. FETCH REAL WEATHER OR STREAM SIMULATOR
  useEffect(() => {
    if (isSimulating) {
      // Load synthetic perfect biological Steinpilz triggering pattern (Score: 100%)
      const syntheticData: DailyWeather[] = generateSyntheticGoldenWeatherPattern();
      setWeatherData(syntheticData);
      
      const historicalSynthetic = syntheticData.slice(0, 14);
      const centerScore = calculatePorciniScoreAdaptive(historicalSynthetic, selectedLocation.latitude, selectedLocation.longitude, 850);
      const lowScore = calculatePorciniScoreAdaptive(historicalSynthetic, selectedLocation.latitude, selectedLocation.longitude, 400);
      const highScore = calculatePorciniScoreAdaptive(historicalSynthetic, selectedLocation.latitude, selectedLocation.longitude, 1400);
      
      centerScore.bandName = "Mid-Slope";
      centerScore.elevation = 850;
      centerScore.latitude = selectedLocation.latitude;
      centerScore.longitude = selectedLocation.longitude;

      lowScore.bandName = "Valley Floor";
      lowScore.elevation = 400;
      lowScore.latitude = selectedLocation.latitude + 0.01;
      lowScore.longitude = selectedLocation.longitude - 0.01;

      highScore.bandName = "Upper / High Alpine";
      highScore.elevation = 1400;
      highScore.latitude = selectedLocation.latitude - 0.01;
      highScore.longitude = selectedLocation.longitude + 0.01;

      const bands = [lowScore, centerScore, highScore];
      setElevationBands(bands);
      setScoreBreakdown(centerScore);
      setError("");
      setLoading(false);
      showToast(t.toastInjected, "success");
      return;
    }

    const fetchMeteorology = async () => {
      setLoading(true);
      setError("");
      setWeatherData(null);
      setScoreBreakdown(null);
      setElevationBands(null);

      try {
        // Step 1: Sub-sample radius into 5 grid coordinate locations
        const gridPoints = generateGridPoints(
          selectedLocation.latitude,
          selectedLocation.longitude,
          selectedLocation.radius
        );

        // Step 2: Fetch elevation from Open-Meteo for all 5 points in 1 request
        const latsParam = gridPoints.map(p => p.latitude.toFixed(6)).join(",");
        const lonsParam = gridPoints.map(p => p.longitude.toFixed(6)).join(",");
        const elevationUrl = `https://api.open-meteo.com/v1/elevation?latitude=${latsParam}&longitude=${lonsParam}`;
        
        let elevations: number[] = [600, 750, 900, 1100, 1300]; // sensible default fallback
        try {
          const elevRes = await fetch(elevationUrl);
          if (elevRes.ok) {
            const elevData = await elevRes.json();
            if (elevData && Array.isArray(elevData.elevation)) {
              elevations = elevData.elevation;
            }
          }
        } catch (e) {
          console.warn("Could not retrieve live elevation data. Using structural profile.", e);
        }

        // Attach elevation to each grid point
        const pointsWithElev = gridPoints.map((p, idx) => ({
          ...p,
          elevation: elevations[idx] ?? 800
        }));

        // Step 3: Sort by elevation to align into 3 representative bands:
        // - Lowest: "Valley Floor"
        // - Median: "Mid-Slope"
        // - Highest: "Upper / High Alpine"
        pointsWithElev.sort((a, b) => a.elevation - b.elevation);

        const bandAssignments = [
          { point: pointsWithElev[0], name: "Valley Floor" },
          { point: pointsWithElev[Math.floor(pointsWithElev.length / 2)], name: "Mid-Slope" },
          { point: pointsWithElev[pointsWithElev.length - 1], name: "Upper / High Alpine" }
        ];

        // Ensure names are unique even if elevations are somehow identical
        if (bandAssignments[0].point === bandAssignments[1].point) {
          bandAssignments[1] = { point: pointsWithElev[2], name: "Mid-Slope" };
        }

        // Step 4: Query weather & soil logs for all 3 representative coordinates parallelly
        const weatherPromises = bandAssignments.map(async (band) => {
          const p = band.point;
          const weatherUrl = (
            `https://api.open-meteo.com/v1/forecast?` +
            `latitude=${p.latitude.toFixed(6)}&` +
            `longitude=${p.longitude.toFixed(6)}&` +
            `past_days=14&forecast_days=16&` +
            `hourly=temperature_2m,relative_humidity_2m,precipitation,soil_temperature_0_to_7cm,soil_temperature_7_to_28cm&` +
            `timezone=auto`
          );

          const response = await fetch(weatherUrl);
          if (!response.ok) {
            throw new Error(`Satellite link failed on coordinate: ${p.latitude}, ${p.longitude}`);
          }
          const data = await response.json();
          if (!data.hourly) {
            throw new Error("Missing hourly meteorology parameters");
          }

          const dailyAggregates = aggregateHourlyToDaily(data.hourly);
          const historicalAggregates = dailyAggregates.slice(0, 14);
          const score = calculatePorciniScoreAdaptive(historicalAggregates, p.latitude, p.longitude, p.elevation);
          score.bandName = band.name;
          score.elevation = p.elevation;
          score.latitude = p.latitude;
          score.longitude = p.longitude;

          return {
            dailyAggregates,
            score
          };
        });

        const weatherResults = await Promise.all(weatherPromises);

        // Map breakdowns
        const bands = weatherResults.map(r => r.score);
        
        // Sort bands lowest to highest elevation
        bands.sort((a, b) => (a.elevation ?? 0) - (b.elevation ?? 0));

        setElevationBands(bands);

        // Center or optimal breakdown as overall reference
        const midSlopeResult = bands.find(b => b.bandName === "Mid-Slope") || bands[0];
        setScoreBreakdown(midSlopeResult);
        setWeatherData(weatherResults[1]?.dailyAggregates || weatherResults[0]?.dailyAggregates);

        // Step 5: Log prediction snapshot (Requirement 5)
        const logId = `pred_${Date.now()}`;
        const timestamp = new Date().toISOString();
        const newLog: PredictionLog = {
          id: logId,
          timestamp,
          locationId: selectedLocation.id,
          locationName: selectedLocation.name,
          latitude: selectedLocation.latitude,
          longitude: selectedLocation.longitude,
          radius: selectedLocation.radius,
          overallScore: midSlopeResult.totalScore,
          bandsData: bands.map(b => ({
            bandName: b.bandName || "Unknown",
            elevation: b.elevation || 0,
            score: b.totalScore,
            landCover: b.landCoverType || "Mixed Shrubland",
            hasForest: b.hasForestCover ?? true
          })),
          snapshot: weatherResults[1]?.dailyAggregates || weatherResults[0]?.dailyAggregates
        };

        // Append to logs block
        setPredictionLogs(prev => {
          const updated = [newLog, ...prev].slice(0, 50); // limit to a practical 50 entries
          localStorage.setItem("foraging_prediction_logs", JSON.stringify(updated));
          return updated;
        });

      } catch (err: any) {
        setError(err.message || "Failed to establish contact with weather servers.");
        showToast("Meteorology feed timed out. Check coordinates.", "error");
      } finally {
        setLoading(false);
      }
    };

    fetchMeteorology();
  }, [selectedLocation, isSimulating]);

  // 3. SECURE CLIENT SIDE WEBHOOK TRANSMISSIONS (REAL CONNECTIONS, NO MOCKING!)
  const handleTestNotifications = async (mode: "telegram" | "discord" | "desktop") => {
    const probability = scoreBreakdown ? scoreBreakdown.totalScore : 0;
    const locName = selectedLocation.name;
    const rain = scoreBreakdown ? scoreBreakdown.max48hRain.toFixed(1) : "0";
    const drop = scoreBreakdown ? scoreBreakdown.tempDropOverShock.toFixed(1) : "0";

    const alertMessage = 
      `🍄 <b>PORCINI TRIGGER REPORT</b> 🍄\n` +
      `<b>Location Segment:</b> ${locName}\n` +
      `<b>Mushroom Probability:</b> ${probability}%\n` +
      `<b>Precipitation Peak:</b> ${rain} mm in 48 hours\n` +
      `<b>Thermal Drop:</b> -${drop}°C\n\n` +
      `<i>This alert was dispatched from your Mushroom Weather Alerter Dashboard node.</i>`;

    if (mode === "desktop") {
      // Dynamic browser notification
      if (!("Notification" in window)) {
        showToast(`Desktop Alert Simulated: Porcini Score hits ${probability}% for ${locName}!`, "success");
        return;
      }

      if (Notification.permission === "granted") {
        new Notification(`🍄 mushroom Foraging alert!`, {
          body: `${locName} hits ${probability}% growth score. Go foraging inside 9-11 days!`,
          icon: "/favicon.ico",
        });
        showToast("System notification fired in sandbox!", "success");
      } else if (Notification.permission !== "denied") {
        const permission = await Notification.requestPermission();
        if (permission === "granted") {
          new Notification(`🍄 mushroom Foraging alert!`, {
            body: `${locName} hits ${probability}% growth score.`,
          });
        } else {
          showToast(`Desktop Alert: Porcini score hits ${probability}% in ${locName}!`, "success");
        }
      } else {
        showToast(`Desktop Alert: Porcini score hits ${probability}% in ${locName}!`, "info");
      }
    }

    if (mode === "telegram") {
      const { telegramToken, telegramChatId } = notificationSettings;
      if (!telegramToken || !telegramChatId) {
        showToast("Provide your Telegram Bot Token and Chat ID in the configuration sidebar first!", "error");
        return;
      }

      showToast("Firing Telegram satellite proxy...", "info");
      try {
        const url = `https://api.telegram.org/bot${telegramToken}/sendMessage`;
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            chat_id: telegramChatId,
            text: alertMessage.replace(/<br \/>/g, "\n"),
            parse_mode: "HTML",
          }),
        });
        
        const data = await res.json();
        if (data.ok) {
          showToast("Telegram message delivered successfully! Check your smartphone.", "success");
        } else {
          showToast(`Telegram API Rejected: ${data.description || "Unknown error"}`, "error");
        }
      } catch (err: any) {
        showToast(`Telegram Transmission Failed: ${err.message}`, "error");
      }
    }
  };

  return (
    <div className="min-h-screen bg-dark-bg flex flex-col font-sans selection:bg-forest-bg selection:text-accent-green text-[#E0E0E0]" id="mush-applet">
      
      {/* Dynamic Slide Toast notifications */}
      {toast && (
        <div 
          className={`fixed top-4 right-4 z-50 p-4 rounded-2xl shadow-xl flex items-center space-x-3 border max-w-sm transition-all duration-300 animate-slide-in ${
            toast.type === "success" 
              ? "bg-forest-bg text-green-100 border-forest-border" 
              : toast.type === "error" 
              ? "bg-red-950/60 text-red-105 border-red-900/40" 
              : "bg-card-bg text-stone-200 border-dark-border"
          }`}
          id="system-toast"
        >
          <Feather className={`h-5 w-5 ${toast.type === "success" ? "text-accent-green animate-pulse" : ""}`} />
          <p className="text-xs font-semibold leading-relaxed">{toast.message}</p>
        </div>
      )}

      {/* HEADER BAR */}
      <header className="bg-card-bg text-stone-200 border-b border-dark-border shadow-lg sticky top-0 z-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Logo Brand */}
          <div className="flex items-center space-x-3">
            <div className="bg-forest-bg text-accent-green p-2.5 rounded-2xl shadow-inner border border-forest-border flex-shrink-0">
              <span className="text-2xl" role="img" aria-label="Mushroom">🍄</span>
            </div>
            <div>
              <h1 className="text-lg font-extrabold tracking-tight font-sans leading-none flex items-center text-white">
                <span>{t.brandTitle}</span>
                <span className="ml-2 bg-forest-bg border border-forest-border text-[9px] text-accent-green uppercase px-1.5 py-0.5 rounded-md font-mono tracking-wider font-bold">{t.prototypeLabel}</span>
              </h1>
              <p className="text-xs text-gray-500 mt-1 leading-none font-mono">{t.brandSubtitle}</p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-3 w-full md:w-auto">
            {/* Navigation Segments */}
            <div className="flex bg-[#0A0A0B] border border-dark-border p-1 rounded-xl text-xs font-medium w-full sm:w-auto overflow-x-auto justify-start sm:justify-center">
              <button
                onClick={() => setActiveTab("dashboard")}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-lg transition-all flex-shrink-0 ${
                  activeTab === "dashboard"
                    ? "bg-forest-bg border border-forest-border text-accent-green shadow-md"
                    : "text-gray-400 hover:text-[#E0E0E0] hover:bg-card-bg/55"
                }`}
              >
                <Activity className="h-3.5 w-3.5" />
                <span>{t.tabSentinel}</span>
              </button>
              <button
                onClick={() => setActiveTab("blueprints")}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-lg transition-all flex-shrink-0 ${
                  activeTab === "blueprints"
                    ? "bg-forest-bg border border-forest-border text-accent-green shadow-md"
                    : "text-gray-400 hover:text-[#E0E0E0] hover:bg-card-bg/55"
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>{t.tabBlueprints}</span>
              </button>
              <button
                onClick={() => setActiveTab("exporter")}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-lg transition-all flex-shrink-0 ${
                  activeTab === "exporter"
                    ? "bg-forest-bg border border-forest-border text-accent-green shadow-md"
                    : "text-gray-400 hover:text-[#E0E0E0] hover:bg-card-bg/55"
                }`}
              >
                <Code className="h-3.5 w-3.5" />
                <span>{t.tabPython}</span>
              </button>
              <button
                onClick={() => setActiveTab("logs")}
                className={`flex items-center space-x-1.5 px-3.5 py-2 rounded-lg transition-all flex-shrink-0 ${
                  activeTab === "logs"
                    ? "bg-forest-bg border border-forest-border text-accent-green shadow-md"
                    : "text-gray-400 hover:text-[#E0E0E0] hover:bg-card-bg/55"
                }`}
              >
                <Database className="h-3.5 w-3.5" />
                <span>{language === "it" ? "Registro Log" : "Prediction Logs"}</span>
              </button>
            </div>

            {/* Language Switcher Button Option */}
            <div className="flex bg-[#0A0A0B] border border-dark-border p-1 rounded-xl text-xs font-mono w-full sm:w-auto justify-center">
              <button
                onClick={() => handleLanguageChange("en")}
                className={`px-3 py-1.5 rounded-lg transition-all font-bold ${
                  language === "en"
                    ? "bg-forest-bg text-accent-green border border-forest-border"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                EN
              </button>
              <button
                onClick={() => handleLanguageChange("it")}
                className={`px-3 py-1.5 rounded-lg transition-all font-bold ${
                  language === "it"
                    ? "bg-[#1C1A14] text-amber-400 border border-amber-500/20"
                    : "text-gray-500 hover:text-gray-300"
                }`}
              >
                IT
              </button>
            </div>
          </div>

        </div>
      </header>

      {/* CORE CONTENT LAYOUT */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 md:py-8">
        
        {/* Three Tab Router Content */}
        {activeTab === "dashboard" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-fade-in">
            {/* Left Hand Controller (4 cols) */}
            <div className="lg:col-span-4">
              <Sidebar
                selectedLocation={selectedLocation}
                setSelectedLocation={setSelectedLocation}
                locations={locations}
                setLocations={setLocations}
                isSimulating={isSimulating}
                setIsSimulating={setIsSimulating}
                notificationSettings={notificationSettings}
                setNotificationSettings={setNotificationSettings}
                testNotification={handleTestNotifications}
                t={t}
                language={language}
              />
            </div>

            {/* Right Hand Stats Dashboard (8 cols) */}
            <div className="lg:col-span-8">
              <Dashboard
                weatherData={weatherData}
                scoreBreakdown={scoreBreakdown}
                elevationBands={elevationBands}
                loading={loading}
                error={error}
                isSimulating={isSimulating}
                locationName={selectedLocation.isPreset ? (t.presetNames[selectedLocation.id] || selectedLocation.name) : selectedLocation.name}
                t={t}
                language={language}
              />
            </div>
          </div>
        )}

        {activeTab === "blueprints" && (
          <div className="max-w-3xl mx-auto animate-fade-in">
            <EducationalWiki t={t} />
          </div>
        )}

        {activeTab === "exporter" && (
          <div className="max-w-4xl mx-auto animate-fade-in">
            <PythonExporter t={t} />
          </div>
        )}

        {activeTab === "logs" && (
          <div className="max-w-4xl mx-auto animate-fade-in bg-card-bg border border-dark-border p-6 sm:p-8 rounded-3xl shadow-xl">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-dark-border pb-6 mb-6">
              <div>
                <h3 className="text-lg font-extrabold text-white font-sans flex items-center gap-2">
                  <Database className="h-5 w-5 text-accent-green" />
                  <span>{language === "it" ? "Registro Storico Predizioni" : "Historical Prediction Logs"}</span>
                </h3>
                <p className="text-xs text-gray-400 mt-1">
                  {language === "it"
                    ? "Registrazione input satellitari e soil temperature ad-hoc per calibrazioni future."
                    : "Automatic local logs of environmental inputs & soil temperatures for future fine-tuning."}
                </p>
              </div>
              <div className="flex gap-2 flex-wrap sm:flex-nowrap">
                <button
                  onClick={() => {
                    if (predictionLogs.length === 0) return;
                    const blob = new Blob([JSON.stringify(predictionLogs, null, 2)], { type: "application/json" });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement("a");
                    link.href = url;
                    link.download = `steinpilz_prediction_logs_${Date.now()}.json`;
                    link.click();
                    showToast("Database exported successfully!", "success");
                  }}
                  disabled={predictionLogs.length === 0}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-forest-bg border border-forest-border text-accent-green hover:bg-[#1A2E1A] transition disabled:opacity-40 disabled:pointer-events-none"
                >
                  {language === "it" ? "Esporta Database (.json)" : "Export Database (.json)"}
                </button>
                <button
                  onClick={() => {
                    if (window.confirm(language === "it" ? "Sei sicuro di voler ripulire tutti i log storici?" : "Are you sure you want to clear all historical logs?")) {
                      localStorage.removeItem("foraging_prediction_logs");
                      setPredictionLogs([]);
                      showToast("Historical logs cleared successfully.", "success");
                    }
                  }}
                  disabled={predictionLogs.length === 0}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-red-950/40 border border-red-900/40 text-red-400 hover:bg-red-900/20 transition disabled:opacity-40 disabled:pointer-events-none"
                >
                  {language === "it" ? "Cancella Tutto" : "Clear All"}
                </button>
              </div>
            </div>

            {predictionLogs.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-dark-border/60 rounded-2xl">
                <Database className="h-10 w-10 text-gray-600 mx-auto mb-3 animate-pulse" />
                <p className="text-sm font-semibold text-gray-400">
                  {language === "it" ? "Nessun log disponibile." : "No prediction logs captured yet."}
                </p>
                <p className="text-xs text-gray-500 mt-1 max-w-sm mx-auto">
                  {language === "it"
                    ? "Effettua una predizione sulla dashboard per popolare automaticamente questo archivio locale."
                    : "Analyze coordinates on your active dashboard to automatically trigger and persist local logs."}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {predictionLogs.map((log) => (
                  <ExpandedLogCard key={log.id} log={log} language={language} t={t} />
                ))}
              </div>
            )}
          </div>
        )}

      </main>

      {/* PROFESSIONAL FOOTER */}
      <footer className="bg-card-bg border-t border-dark-border mt-12 py-6 text-center text-xs text-gray-500 font-sans">
        <div className="max-w-7xl mx-auto px-4 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="flex items-center justify-center sm:justify-start">
            <span>{t.footerDescription}</span>
            <span className="mx-1.5 text-red-500">❤️</span>
          </p>
          <div className="flex gap-4 text-[10px] font-mono">
            <span>{t.footerPoweredBy}</span>
            <span>•</span>
            <span className="text-accent-green font-semibold">{t.offlineFirstLabel}</span>
          </div>
        </div>
      </footer>

    </div>
  );
}

/**
 * Creates 100% biological optimum environment pattern vectors for Porcini.
 * Mimics 15-20mm rains with a -4.5°C thermal shock followed by steady warm high-humidity days.
 */
function generateSyntheticGoldenWeatherPattern(): DailyWeather[] {
  const dummy: DailyWeather[] = [];
  
  // Day -13 to -9 (Shock window)
  dummy.push({ date: "2026-06-03", tempMean: 22.1, tempMax: 26.5, tempMin: 18.0, precipitation: 1.2, humidityMean: 58 });
  dummy.push({ date: "2026-06-04", tempMean: 21.8, tempMax: 25.1, tempMin: 17.5, precipitation: 0.0, humidityMean: 62 });
  
  // Massive thunderstorm weather shock day!
  dummy.push({ date: "2026-06-05", tempMean: 15.1, tempMax: 18.2, tempMin: 11.0, precipitation: 28.5, humidityMean: 95 }); // 28.5mm rain, cold drop!
  dummy.push({ date: "2026-06-06", tempMean: 14.8, tempMax: 17.1, tempMin: 11.2, precipitation: 12.3, humidityMean: 92 });
  dummy.push({ date: "2026-06-07", tempMean: 16.2, tempMax: 19.5, tempMin: 12.0, precipitation: 0.0, humidityMean: 78 });

  // Day -8 to -0 (Incubation warmth window)
  dummy.push({ date: "2026-06-08", tempMean: 17.0, tempMax: 21.0, tempMin: 13.0, precipitation: 0.0, humidityMean: 79 });
  dummy.push({ date: "2026-06-09", tempMean: 17.8, tempMax: 22.4, tempMin: 13.5, precipitation: 0.0, humidityMean: 82 });
  dummy.push({ date: "2026-06-10", tempMean: 18.5, tempMax: 23.0, tempMin: 14.0, precipitation: 0.0, humidityMean: 85 });
  dummy.push({ date: "2026-06-11", tempMean: 19.1, tempMax: 24.1, tempMin: 14.2, precipitation: 0.0, humidityMean: 80 });
  dummy.push({ date: "2026-06-12", tempMean: 19.8, tempMax: 24.5, tempMin: 15.0, precipitation: 0.0, humidityMean: 81 });
  dummy.push({ date: "2026-06-13", tempMean: 18.9, tempMax: 23.1, tempMin: 14.3, precipitation: 0.5, humidityMean: 83 });
  dummy.push({ date: "2026-06-14", tempMean: 18.0, tempMax: 22.0, tempMin: 13.8, precipitation: 0.0, humidityMean: 76 });
  dummy.push({ date: "2026-06-15", tempMean: 18.6, tempMax: 23.5, tempMin: 13.9, precipitation: 0.0, humidityMean: 83 });
  dummy.push({ date: "2026-06-16", tempMean: 19.5, tempMax: 25.0, tempMin: 14.5, precipitation: 0.0, humidityMean: 84 });

  // Forecast Days (Next 16 Days, starting on current time June 17, 2026)
  dummy.push({ date: "2026-06-17", tempMean: 19.8, tempMax: 24.8, tempMin: 14.8, precipitation: 0.0, humidityMean: 80 });
  dummy.push({ date: "2026-06-18", tempMean: 20.2, tempMax: 25.2, tempMin: 15.0, precipitation: 0.0, humidityMean: 78 });
  dummy.push({ date: "2026-06-19", tempMean: 20.8, tempMax: 26.0, tempMin: 15.5, precipitation: 0.0, humidityMean: 75 });
  
  // Forecast Day 4/5: INCOMING WEATHER SHOCK EVENT! June 21 & June 22
  dummy.push({ date: "2026-06-20", tempMean: 21.5, tempMax: 27.0, tempMin: 16.2, precipitation: 0.0, humidityMean: 70 });
  dummy.push({ date: "2026-06-21", tempMean: 15.4, tempMax: 18.0, tempMin: 11.0, precipitation: 22.5, humidityMean: 95 }); // 22.5mm rain and cold drop!
  dummy.push({ date: "2026-06-22", tempMean: 14.8, tempMax: 17.5, tempMin: 10.8, precipitation: 8.0, humidityMean: 92 });
  
  // Subsequent days: activation and soil temperatures in the critical 12-18°C range
  dummy.push({ date: "2026-06-23", tempMean: 15.8, tempMax: 19.0, tempMin: 11.5, precipitation: 0.0, humidityMean: 85, soilTemp7to28Mean: 13.5 });
  dummy.push({ date: "2026-06-24", tempMean: 16.5, tempMax: 20.2, tempMin: 12.0, precipitation: 0.0, humidityMean: 80, soilTemp7to28Mean: 14.0 });
  dummy.push({ date: "2026-06-25", tempMean: 17.0, tempMax: 21.0, tempMin: 12.5, precipitation: 0.0, humidityMean: 78, soilTemp7to28Mean: 14.5 });
  
  // Peak expectation around June 26 - June 29!
  dummy.push({ date: "2026-06-26", tempMean: 17.5, tempMax: 22.0, tempMin: 13.0, precipitation: 0.0, humidityMean: 75, soilTemp7to28Mean: 15.0 });
  dummy.push({ date: "2026-06-27", tempMean: 18.0, tempMax: 23.0, tempMin: 13.5, precipitation: 0.0, humidityMean: 76, soilTemp7to28Mean: 15.2 });
  dummy.push({ date: "2026-06-28", tempMean: 18.5, tempMax: 24.0, tempMin: 14.0, precipitation: 0.0, humidityMean: 74, soilTemp7to28Mean: 15.5 });
  dummy.push({ date: "2026-06-29", tempMean: 19.0, tempMax: 24.5, tempMin: 14.2, precipitation: 0.0, humidityMean: 72, soilTemp7to28Mean: 15.8 });
  dummy.push({ date: "2026-06-30", tempMean: 19.5, tempMax: 25.0, tempMin: 14.5, precipitation: 0.0, humidityMean: 70, soilTemp7to28Mean: 16.0 });
  dummy.push({ date: "2026-07-01", tempMean: 20.0, tempMax: 25.5, tempMin: 14.8, precipitation: 0.0, humidityMean: 68, soilTemp7to28Mean: 16.5 });

  return dummy;
}

function ExpandedLogCard({ log, language, t }: { log: PredictionLog; language: "en" | "it"; t: any; key?: any }) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <div className="border border-dark-border/80 bg-[#0A0A0C] rounded-2xl overflow-hidden hover:border-dark-border transition duration-200">
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="p-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 cursor-pointer select-none hover:bg-card-bg/20"
      >
        <div className="w-full sm:w-auto">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs bg-forest-bg border border-forest-border text-[10px] text-accent-green px-2 py-0.5 rounded-md font-mono uppercase font-bold">
              {log.overallScore}% Probability
            </span>
            <span className="text-xs text-gray-500 font-mono">
              {new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} • {new Date(log.timestamp).toLocaleDateString()}
            </span>
          </div>
          <h4 className="text-sm font-bold text-white mt-1.5 font-sans flex items-center gap-1.5">
            <MapPin className="h-3.5 w-3.5 text-accent-green flex-shrink-0" />
            <span>{log.locationName}</span>
          </h4>
          <p className="text-[10px] text-gray-400 font-mono mt-0.5">
            Lat: {log.latitude.toFixed(4)} / Lon: {log.longitude.toFixed(4)} • Radius: {log.radius} km
          </p>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto flex-shrink-0">
          <div className="flex gap-1.5">
            {log.bandsData.map((b, i) => (
              <span key={i} className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                b.score >= 70 
                  ? "bg-forest-bg text-accent-green border-forest-border" 
                  : b.score >= 40 
                  ? "bg-amber-950/20 text-amber-400 border-amber-900/30" 
                  : "bg-stone-900 text-stone-500 border-stone-800"
              }`}>
                {b.bandName === "Valley Floor" ? "Low" : b.bandName === "Mid-Slope" ? "Mid" : "High"}: {b.score}%
              </span>
            ))}
          </div>
          <span className="text-xs text-gray-550 ml-1">
            {isOpen ? "▲" : "▼"}
          </span>
        </div>
      </div>

      {isOpen && (
        <div className="p-4 border-t border-dark-border/40 bg-[#050506]/80 space-y-4 animate-fade-in text-gray-300">
          {/* Subsampled Elevation Bands Breakdown */}
          <div>
            <h5 className="text-[10px] text-gray-400 font-sans font-bold tracking-wider uppercase mb-2 flex items-center gap-1">
              <Layers className="h-3 w-3 text-accent-green" />
              <span>{language === "it" ? "PROFILO ELEVAZIONE & COPERTURA SUOLO" : "ELEVATION PROFILE & LAND COVER"}</span>
            </h5>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {log.bandsData.map((b, i) => (
                <div key={i} className="p-3 bg-[#0D0D10] border border-dark-border/40 rounded-xl space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-semibold text-white">{b.bandName}</span>
                    <span className="text-[10px] text-stone-400 font-mono">{b.elevation}m</span>
                  </div>
                  <p className="text-[10px] font-mono text-gray-500 flex items-center gap-1">
                    <span className={`w-1.5 h-1.5 rounded-full ${b.hasForest ? "bg-accent-green" : "bg-red-500"}`}></span>
                    <span>{b.landCover}</span>
                  </p>
                  <div className="w-full bg-stone-900 h-1.5 rounded-full overflow-hidden mt-2 border border-dark-border/25">
                    <div 
                      className={`h-full rounded-full ${b.score >= 70 ? "bg-accent-green" : b.score >= 40 ? "bg-amber-500" : "bg-stone-700"}`}
                      style={{ width: `${b.score}%` }}
                    ></div>
                  </div>
                  <div className="flex justify-between text-[9px] font-mono pt-1 text-gray-400">
                    <span>Mushroom Index:</span>
                    <span className="font-bold text-white">{b.score}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Snapshot Daily Weather Values */}
          <div>
            <h5 className="text-[10px] text-gray-400 font-sans font-bold tracking-wider uppercase mb-2">
              {language === "it" ? "METEO GIORNALIERO REGISTRATO" : "RECORDED DAILY WEATHER"}
            </h5>
            <div className="overflow-x-auto rounded-xl border border-dark-border/40">
              <table className="w-full text-left border-collapse text-[10px] font-mono">
                <thead>
                  <tr className="bg-[#0D0D10] border-b border-dark-border/45 text-stone-300">
                    <th className="p-2 py-1.5 font-bold">Date</th>
                    <th className="p-2 py-1.5 font-bold">Air Temp (Min/Max)</th>
                    <th className="p-2 py-1.5 font-bold">Soil Temp (7-28cm)</th>
                    <th className="p-2 py-1.5 font-bold">Precipitation</th>
                    <th className="p-2 py-1.5 font-bold">Humidity</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-dark-border/30 text-stone-400">
                  {log.snapshot?.map((day, idx) => (
                    <tr key={idx} className="hover:bg-[#0E0E11]/80">
                      <td className="p-2 py-1 font-semibold text-white">{day.date}</td>
                      <td className="p-2 py-1">{day.tempMin.toFixed(1)}°C / {day.tempMax.toFixed(1)}°C</td>
                      <td className="p-2 py-1 font-semibold text-accent-green">{(day.soilTemp7to28Mean ?? day.tempMean - 1.2).toFixed(1)}°C</td>
                      <td className="p-2 py-1 text-sky-450 font-bold">{day.precipitation.toFixed(1)} mm</td>
                      <td className="p-2 py-1">{day.humidityMean.toFixed(0)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
