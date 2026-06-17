import React, { useState, useEffect } from "react";
import { 
  Compass, MapPin, Search, Plus, Trash2, Sliders, Bell, Sparkles, Check, Send, AlertTriangle, CloudRain, Thermometer
} from "lucide-react";
import { ForagingLocation, NotificationSettings, Dictionary } from "../types";
import { PRESET_LOCATIONS } from "../utils/algorithm";

interface SidebarProps {
  selectedLocation: ForagingLocation;
  setSelectedLocation: (loc: ForagingLocation) => void;
  locations: ForagingLocation[];
  setLocations: React.Dispatch<React.SetStateAction<ForagingLocation[]>>;
  isSimulating: boolean;
  setIsSimulating: (sim: boolean) => void;
  notificationSettings: NotificationSettings;
  setNotificationSettings: (settings: NotificationSettings) => void;
  testNotification: (mode: "telegram" | "discord" | "desktop") => void;
  t: Dictionary;
  language: "en" | "it";
}

export default function Sidebar({
  selectedLocation,
  setSelectedLocation,
  locations,
  setLocations,
  isSimulating,
  setIsSimulating,
  notificationSettings,
  setNotificationSettings,
  testNotification,
  t,
  language,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [showSearchResults, setShowSearchResults] = useState(false);
  const [customRadius, setCustomRadius] = useState(30);

  // Address search via Open-Meteo Geocoding API (Free, no key required)
  const handleLocationSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;

    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);

    try {
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        searchQuery
      )}&count=4&language=en&format=json`;
      const response = await fetch(url);
      const data = await response.json();

      if (data.results && data.results.length > 0) {
        setSearchResults(data.results);
        setShowSearchResults(true);
      } else {
        setSearchError(t.errorNoLocations);
      }
    } catch (err) {
      setSearchError(t.errorGeocodingFailed);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleAddLocation = (result: any) => {
    const newLoc: ForagingLocation = {
      id: `custom-${Date.now()}`,
      name: `${result.name}, ${result.country || ""}`,
      latitude: result.latitude,
      longitude: result.longitude,
      radius: customRadius,
    };

    const updatedLocations = [...locations, newLoc];
    setLocations(updatedLocations);
    localStorage.setItem("foraging_locations", JSON.stringify(updatedLocations));
    
    setSelectedLocation(newLoc);
    setSearchQuery("");
    setShowSearchResults(false);
    setSearchResults([]);
  };

  const handleDeleteLocation = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();

    const updated = locations.filter((loc) => loc.id !== id);
    let finalLocations = updated;

    // Safety fallback: if everything is deleted, restore defaults
    if (finalLocations.length === 0) {
      finalLocations = PRESET_LOCATIONS;
    }

    setLocations(finalLocations);
    localStorage.setItem("foraging_locations", JSON.stringify(finalLocations));

    if (selectedLocation.id === id) {
      setSelectedLocation(finalLocations[0]);
    }
  };

  const handleUpdateRadius = (id: string, radius: number) => {
    const updated = locations.map((loc) => {
      if (loc.id === id) {
        return { ...loc, radius };
      }
      return loc;
    });
    setLocations(updated);
    localStorage.setItem("foraging_locations", JSON.stringify(updated));
    if (selectedLocation.id === id) {
      setSelectedLocation({ ...selectedLocation, radius });
    }
  };

  const isDefaultList = locations.length === PRESET_LOCATIONS.length && 
    locations.every((loc, i) => loc.id === PRESET_LOCATIONS[i].id);

  const handleRestoreDefaults = () => {
    const confirmation = window.confirm(
      language === "it"
        ? "Ripristinare l'elenco dei settori predefiniti?"
        : "Restore default foraging sectors list?"
    );
    if (!confirmation) return;

    setLocations(PRESET_LOCATIONS);
    localStorage.setItem("foraging_locations", JSON.stringify(PRESET_LOCATIONS));
    setSelectedLocation(PRESET_LOCATIONS[0]);
  };

  return (
    <div className="space-y-6" id="sidebar-container">
      {/* 1. SECTOR / ANCHOR SELECTOR */}
      <div className="bg-card-bg border border-dark-border rounded-2xl p-5 shadow-lg">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-white font-bold font-sans text-sm tracking-wide uppercase flex items-center">
            <Compass className="h-4.5 w-4.5 mr-2 text-accent-green" />
            <span>{t.titleForagingSectors}</span>
          </h3>
          {!isDefaultList && (
            <button
              onClick={handleRestoreDefaults}
              className="text-[10px] uppercase tracking-wider font-mono font-bold text-emerald-400 hover:text-emerald-300 transition duration-150 py-0.5 px-2 bg-emerald-950/20 hover:bg-emerald-950/40 border border-emerald-900/30 rounded-md"
              title={language === "it" ? "Ripristina settori predefiniti" : "Restore default sectors"}
            >
              {language === "it" ? "Ripristina" : "Restore"}
            </button>
          )}
        </div>

        {/* Saved Zones Grid */}
        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {locations.map((loc) => {
            const isSelected = selectedLocation.id === loc.id;
            return (
              <div
                key={loc.id}
                onClick={() => setSelectedLocation(loc)}
                className={`group flex items-center justify-between p-3.5 rounded-xl border text-left cursor-pointer transition-all duration-200 ${
                  isSelected
                    ? "bg-forest-bg border-forest-border text-white shadow-sm"
                    : "bg-[#0A0A0B] border-dark-border hover:bg-card-bg hover:border-gray-700 text-gray-400"
                }`}
                id={`sector-item-${loc.id}`}
              >
                <div className="flex items-start space-x-2.5 min-w-0">
                  <MapPin className={`h-4.5 w-4.5 mt-0.5 flex-shrink-0 ${
                    isSelected ? "text-accent-green animate-bounce" : "text-gray-600"
                  }`} />
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold leading-normal truncate ${isSelected ? "text-white" : "text-gray-300"}`}>
                      {loc.isPreset ? (t.presetNames[loc.id] || loc.name) : loc.name}
                    </p>
                    <p className="text-[10px] font-mono text-gray-500 mt-0.5 leading-none">
                      {loc.latitude.toFixed(4)}°N, {loc.longitude.toFixed(4)}°E • {loc.radius}km
                    </p>
                  </div>
                </div>

                <button
                  onClick={(e) => handleDeleteLocation(loc.id, e)}
                  className="opacity-40 hover:opacity-100 group-hover:opacity-100 text-gray-500 hover:text-red-400 hover:bg-red-500/10 p-1 rounded-lg transition-all ml-2 flex-shrink-0"
                  title={language === "it" ? "Elimina settore" : "Delete sector"}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        {/* Dynamic Radius Modifier */}
        <div className="mt-4 pt-4 border-t border-dark-border">
          <label className="block text-xs font-medium text-gray-400 mb-2 font-mono flex justify-between items-center">
            <span>{t.influenceRadiusLabel}</span>
            <span className="text-accent-green font-bold font-sans">{selectedLocation.radius} km</span>
          </label>
          <input
            type="range"
            min="5"
            max="100"
            value={selectedLocation.radius}
            onChange={(e) => handleUpdateRadius(selectedLocation.id, parseInt(e.target.value))}
            className="w-full h-1.5 bg-dark-bg rounded-lg appearance-none cursor-pointer accent-accent-green"
          />
        </div>
      </div>

      {/* 2. DISCOVER NEW AREA */}
      <div className="bg-card-bg border border-dark-border rounded-2xl p-5 shadow-lg">
        <h3 className="text-white font-bold font-sans text-sm tracking-wide uppercase mb-3 flex items-center">
          <Plus className="h-4.5 w-4.5 mr-2 text-accent-green" />
          <span>{t.titleAddCustomArea}</span>
        </h3>
        
        <form onSubmit={handleLocationSearch} className="relative">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-gray-600" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-9 pr-3 py-2 text-xs border border-dark-border rounded-xl bg-dark-bg focus:ring-1 focus:ring-accent-green/30 focus:border-accent-green focus:outline-none transition-all placeholder:text-gray-600 text-[#E0E0E0]"
              />
            </div>
            <button
              type="submit"
              disabled={searchLoading}
              className="bg-forest-bg text-accent-green border border-forest-border hover:brightness-110 font-medium px-4 py-2 rounded-xl text-xs flex items-center space-x-1 transition-all disabled:opacity-50"
            >
              {searchLoading ? "..." : t.buttonSearch}
            </button>
          </div>

          <div className="mt-2.5 flex items-center justify-between">
            <span className="text-[10px] text-gray-500 font-mono">{t.radiusForSearchLabel}</span>
            <select 
              value={customRadius}
              onChange={(e) => setCustomRadius(parseInt(e.target.value))}
              className="text-[10px] font-semibold text-accent-green bg-forest-bg border border-forest-border rounded px-1.5 py-0.5 outline-none cursor-pointer"
            >
              <option value="15">15 km</option>
              <option value="30">30 km</option>
              <option value="55">50 km</option>
              <option value="75">75 km</option>
            </select>
          </div>
        </form>

        {searchError && (
          <p className="text-[11px] text-red-400 mt-2 font-medium flex items-center bg-red-950/20 border border-red-900/30 p-2 rounded-xl">
            <AlertTriangle className="h-3 w-3 mr-1 flex-shrink-0" />
            {searchError}
          </p>
        )}

        {/* Geocoder Results Overlay */}
        {showSearchResults && searchResults.length > 0 && (
          <div className="mt-3 divide-y divide-dark-border border border-dark-border rounded-xl overflow-hidden shadow-2xl max-h-52 overflow-y-auto bg-[#0F0F11] z-10">
            <div className="bg-dark-bg px-3 py-1.5 text-[10px] text-gray-500 font-mono flex justify-between items-center">
              <span>{t.geocoderTitle}</span>
              <button 
                onClick={() => setShowSearchResults(false)} 
                className="text-[10px] text-accent-green hover:underline"
              >
                {t.buttonCloseGeocoding}
              </button>
            </div>
            {searchResults.map((res: any, idx: number) => (
              <div
                key={idx}
                onClick={() => handleAddLocation(res)}
                className="p-2.5 hover:bg-card-bg cursor-pointer text-left transition-colors flex items-start justify-between space-x-2"
              >
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-white truncate leading-snug">
                    {res.name}
                  </p>
                  <p className="text-[10px] text-gray-500 truncate leading-none mt-1">
                    {res.admin1 || ""}, {res.country || ""}
                  </p>
                </div>
                <span className="text-[9px] font-mono text-gray-400 bg-dark-bg px-1.5 py-0.5 rounded flex-shrink-0">
                  {res.latitude.toFixed(2)}°N
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. SIMULATOR TOGGLE */}
      <div className="bg-[#1C1A14]/70 border border-amber-500/20 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3 text-amber-500">
          <h3 className="font-bold font-sans text-sm tracking-wide uppercase flex items-center">
            <Sparkles className="h-4.5 w-4.5 mr-2" />
            <span>{t.titleWeatherSimulator}</span>
          </h3>
          <span className="flex h-2 w-2 relative">
            <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              isSimulating ? "bg-amber-400" : "bg-accent-green"
            }`}></span>
            <span className={`relative inline-flex rounded-full h-2 w-2 ${
              isSimulating ? "bg-amber-500" : "bg-[#4ADE80]"
            }`}></span>
          </span>
        </div>

        <p className="text-gray-400 text-xs leading-relaxed mb-4">
          {t.simulatorDescription}
        </p>

        <div className="flex gap-2">
          <button
            onClick={() => setIsSimulating(false)}
            className={`flex-1 py-2 text-xs font-medium rounded-xl border transition-all ${
              !isSimulating
                ? "bg-forest-bg border-forest-border text-accent-green shadow-sm"
                : "bg-dark-bg border-dark-border text-gray-400 hover:bg-card-bg"
            }`}
          >
            {t.buttonSatellite}
          </button>
          <button
            onClick={() => setIsSimulating(true)}
            className={`flex-1 py-2 text-xs font-medium rounded-xl border transition-all flex items-center justify-center space-x-1 ${
              isSimulating
                ? "bg-amber-955/45 border-amber-900/30 text-amber-400 shadow-sm"
                : "bg-dark-bg border-dark-border text-gray-400 hover:bg-card-bg"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 mr-1" />
            <span>{t.buttonSimulation}</span>
          </button>
        </div>
      </div>

      {/* 4. WEBHOOK / TELEGRAM ALERT GATEWAY */}
      <div className="bg-card-bg border border-dark-border rounded-2xl p-5 shadow-lg">
        <h3 className="text-white font-bold font-sans text-sm tracking-wide uppercase mb-4 flex items-center">
          <Bell className="h-4.5 w-4.5 mr-2 text-accent-green" />
          <span>{t.titleNotificationNode}</span>
        </h3>

        <div className="space-y-4">
          {/* Telegram Settings */}
          <div>
            <label className="block text-[11px] font-semibold text-gray-500 font-mono uppercase mb-1">
              {t.telegramTokenLabel}
            </label>
            <input
              type="password"
              value={notificationSettings.telegramToken}
              onChange={(e) =>
                setNotificationSettings({
                  ...notificationSettings,
                  telegramToken: e.target.value,
                })
              }
              placeholder="e.g. 5239...abc"
              className="w-full text-xs px-3 py-2 border border-dark-border rounded-xl bg-dark-bg focus:ring-1 focus:ring-accent-green/35 focus:border-accent-green focus:outline-none text-white placeholder-gray-700"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-gray-500 font-mono uppercase mb-1">
              {t.telegramChatIdLabel}
            </label>
            <input
              type="text"
              value={notificationSettings.telegramChatId}
              onChange={(e) =>
                setNotificationSettings({
                  ...notificationSettings,
                  telegramChatId: e.target.value,
                })
              }
              placeholder="e.g. 104...] or @mychannel"
              className="w-full text-xs px-3 py-2 border border-dark-border rounded-xl bg-dark-bg focus:ring-1 focus:ring-accent-green/35 focus:border-accent-green focus:outline-none text-white placeholder-gray-700"
            />
          </div>

          {/* Test Buttons */}
          <div className="pt-2 border-t border-dark-border">
            <p className="text-[10px] text-gray-500 font-mono mb-2">{t.testNotificationLabel}</p>
            <div className="flex gap-2">
              <button
                onClick={() => testNotification("telegram")}
                className="flex-1 bg-dark-bg text-gray-300 hover:bg-[#121214] border border-dark-border rounded-xl py-1.5 text-xs font-medium transition-all flex items-center justify-center space-x-1"
                title="Send test Telegram message"
              >
                <Send className="h-3 w-3 text-sky-400" />
                <span>{t.buttonTestTelegram}</span>
              </button>
              
              <button
                onClick={() => testNotification("desktop")}
                className="flex-1 bg-forest-bg text-accent-green hover:brightness-110 border border-forest-border rounded-xl py-1.5 text-xs font-medium transition-all flex items-center justify-center space-x-1"
                title="Fire dynamic system notification"
              >
                <Bell className="h-3 w-3 text-accent-green animate-pulse" />
                <span>{t.buttonTestDesktop}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
