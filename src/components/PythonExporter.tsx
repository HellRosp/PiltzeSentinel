import React, { useState } from "react";
import { ChevronDown, ChevronUp, Copy, Check, Terminal, ExternalLink, Download } from "lucide-react";
import { Dictionary } from "../types";

export default function PythonExporter({ t }: { t: Dictionary }) {
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<"streamlit" | "telegram">("streamlit");

  const handleCopy = () => {
    navigator.clipboard.writeText(
      activeTab === "streamlit" ? streamlitCode : telegramCode
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const streamlitCode = `import streamlit as st
import requests
import pandas as pd
from datetime import datetime, timedelta
import json
import os

# --- TITLE & STYLES ---
st.set_page_config(page_title="Mushroom Forager Alerter", page_icon="🍄", layout="centered")
st.title("🍄 Mushroom Foraging Weather Alerter")
st.markdown("""
Monitor geographical areas and notify foragers when weather conditions of the past 14 days 
match the biological thermal shock & incubation trigger for **Porcini (Boletus edulis)**.
""")

# --- CONFIG / DATABASE (JSON-based localized cache) ---
DB_FILE = "foraging_locations.json"

def load_favorite_locations():
    if os.path.exists(DB_FILE):
        try:
            with open(DB_FILE, "r") as f:
                return json.load(f)
        except Exception:
            return []
    return [
        {"name": "Salzburg, Austria", "lat": 47.8095, "lon": 13.055, "radius": 30},
        {"name": "Munich Foothills, Germany", "lat": 48.1351, "lon": 11.5820, "radius": 45},
        {"name": "Bolzano Dolomites, Italy", "lat": 46.4908, "lon": 11.3398, "radius": 30},
    ]

def save_favorite_locations(locations):
    with open(DB_FILE, "w") as f:
        json.dump(locations, f, indent=4)

# Load favorite locations
favorites = load_favorite_locations()

# --- THE PORCINI ALGORITHM ---
def evaluate_porcini_trigger(hourly_data):
    """
    Evaluates weather patterns of the past 14 days and returns a probability score.
    """
    df = pd.DataFrame({
        "time": pd.to_datetime(hourly_data["time"]),
        "temp": hourly_data["temperature_2m"],
        "rh": hourly_data["relative_humidity_2m"],
        "precipitation": hourly_data["precipitation"]
    })
    
    # Segment hourly data into 14 distinct daily buckets
    df["date"] = df["time"].dt.date
    daily = df.groupby("date").agg(
        temp_mean=("temp", "mean"),
        temp_max=("temp", "max"),
        temp_min=("temp", "min"),
        humidity_mean=("rh", "mean"),
        precipitation_sum=("precipitation", "sum")
    ).reset_index()
    
    if len(daily) < 14:
        return {"error": "Insufficient meteorological days returned (14 required)."}
        
    # Standardize to 14 days. Index 0: 13 days ago -> Index 13: Today
    daily = daily.tail(14).reset_index(drop=True)
    
    # 1. THE SHOCK WINDOW (Days 10 to 14 ago) -> indices 0 to 4
    shock_period = daily.iloc[0:5]
    
    # a) Rain Component (Max 25 points): Check rolling 48h accumulated precipitation
    max_48h_rain = 0
    for i in range(len(shock_period) - 1):
        two_day_sum = shock_period.iloc[i]["precipitation_sum"] + shock_period.iloc[i+1]["precipitation_sum"]
        max_48h_rain = max(max_48h_rain, two_day_sum)
        
    if max_48h_rain >= 20.0:
        rain_score = 25.0
    elif max_48h_rain <= 4.0:
        rain_score = 0.0
    else:
        rain_score = 25.0 * ((max_48h_rain - 4.0) / 16.0)
        
    # b) Thermal Shock Drop Component (Max 15 points)
    # Average background temperature of first 2 days vs lowest daily average latter 3 days
    early_avg = (shock_period.iloc[0]["temp_mean"] + shock_period.iloc[1]["temp_mean"]) / 2
    latter_min = shock_period.iloc[2:5]["temp_mean"].min()
    temp_drop = max(0.0, early_avg - latter_min)
    
    if temp_drop >= 4.0:
        drop_score = 15.0
    elif temp_drop <= 0.0:
        drop_score = 0.0
    else:
        drop_score = 15.0 * (temp_drop / 4.0)
        
    shock_score = rain_score + drop_score
    
    # 2. THE INCUBATION WINDOW (Days 1 to 9 ago) -> indices 5 to 13
    incubation_period = daily.iloc[5:14]
    
    # a) Incubation Warmth Consistency (Max 25 points) - Ideal range: 15°C to 23°C
    temp_scores = []
    for _, day in incubation_period.iterrows():
        t = day["temp_mean"]
        if 15.0 <= t <= 23.0:
            temp_scores.append(1.0)
        elif t < 15.0:
            temp_scores.append(1.0 - min(1.0, (15.0 - t) / 5.0)) # 0 score at 10°C
        else:
            temp_scores.append(1.0 - min(1.0, (t - 23.0) / 7.0)) # 0 score at 30°C
    avg_temp_incubation_score = sum(temp_scores) / len(temp_scores)
    incubation_temp_score = 25.0 * avg_temp_incubation_score
    
    # b) Humidity Consistency (Max 20 points) - Ideal: > 70%
    humidity_scores = []
    for _, day in incubation_period.iterrows():
        rh = day["humidity_mean"]
        if rh >= 70.0:
            humidity_scores.append(1.0)
        elif rh < 45.0:
            humidity_scores.append(0.0)
        else:
            humidity_scores.append((rh - 45.0) / 25.0)
    avg_humidity_score = sum(humidity_scores) / len(humidity_scores)
    incubation_humidity_score = 20.0 * avg_humidity_score
    
    # c) Night Low Safety Component (Max 15 points) - Ideal: > 8°C
    night_scores = []
    freezing_nights = 0
    for _, day in incubation_period.iterrows():
        t_min = day["temp_min"]
        if t_min < 0:
            freezing_nights += 1
            
        if t_min >= 8.0:
            night_scores.append(1.0)
        elif t_min <= 4.0:
            night_scores.append(0.0)
        else:
            night_scores.append((t_min - 4.0) / 4.0)
            
    avg_night_score = sum(night_scores) / len(night_scores)
    freeze_penalty = freezing_nights * 3.5
    incubation_night_score = max(0.0, (15.0 * avg_night_score) - freeze_penalty)
    
    incubation_score = incubation_temp_score + incubation_humidity_score + incubation_night_score
    
    # Calculations
    total_score = min(100, int(round(shock_score + incubation_score)))
    
    return {
        "total_score": total_score,
        "shock_score": int(round(shock_score)),
        "incubation_score": int(round(incubation_score)),
        "max_48h_rain": round(max_48h_rain, 1),
        "temp_drop": round(temp_drop, 1),
        "avg_incubation_temp": round(incubation_period["temp_mean"].mean(), 1),
        "min_night_temp": round(incubation_period["temp_min"].min(), 1),
        "avg_incubation_rh": round(incubation_period["humidity_mean"].mean(), 1),
        "freezing_nights": freezing_nights,
        "daily_df": daily
    }

# --- GEOGRAPHIC LOCATION SEARCH VIA OPEN-METEO ---
def search_location(query):
    if not query:
        return None
    url = f"https://geocoding-api.open-meteo.com/v1/search?name={query}&count=1&language=en&format=json"
    r = requests.get(url).json()
    if "results" in r and r["results"]:
        res = r["results"][0]
        return {
            "name": f"{res['name']}, {res.get('country', '')}",
            "lat": res["latitude"],
            "lon": res["longitude"]
        }
    return None

# --- STREAMLIT CONTROL PANEL ---
st.sidebar.header("🌲 Areas of Interest Database")

# Add Area Segment
with st.sidebar.expander("➕ Add New Custom Area"):
    search_q = st.text_input("City/Region Name (e.g., Salzburg):")
    radius_km = st.slider("Monitoring Radius (km):", 5, 100, 30)
    if st.button("Search & Insert"):
        result = search_location(search_q)
        if result:
            new_area = {
                "name": f"{result['name']} ({radius_km}km)",
                "lat": result["lat"],
                "lon": result["lon"],
                "radius": radius_km
            }
            favorites.append(new_area)
            save_favorite_locations(favorites)
            st.success(f"Added {result['name']}!")
            st.rerun()
        else:
            st.error("Location not discovered. Try another spelling!")

# Display Saved Areas
st.sidebar.markdown("### 📌 Saved Foraging Zones")
if favorites:
    location_names = [f["name"] for f in favorites]
    selected_name = st.sidebar.selectbox("Select Zone to Analyze:", location_names)
    selected_area = next(f for f in favorites if f["name"] == selected_name)
    
    if st.sidebar.button("🗑️ Delete Selected Zone") and len(favorites) > 1:
        favorites = [f for f in favorites if f["name"] != selected_name]
        save_favorite_locations(favorites)
        st.success("Deleted!")
        st.rerun()
else:
    selected_area = {"name": "Salzburg, Austria", "lat": 47.8095, "lon": 13.055, "radius": 30}

# Fetch Weather Data
st.subheader(f"Current Status: {selected_area['name']}")
st.write(f"**Coordinates:** Latitude {selected_area['lat']:.4f}°N, Longitude {selected_area['lon']:.4f}°E  |  **Radius:** {selected_area['radius']} km")

with st.spinner("Synchronizing satellites with local microclimates (fetching weather)..."):
    try:
        weather_url = (
            f"https://api.open-meteo.com/v1/forecast?"
            f"latitude={selected_area['lat']}&longitude={selected_area['lon']}"
            f"&past_days=14&forecast_days=1&hourly=temperature_2m,relative_humidity_2m,precipitation"
            f"&timezone=auto"
        )
        res = requests.get(weather_url).json()
        
        if "hourly" in res:
            report = evaluate_porcini_trigger(res["hourly"])
            
            # Gauge & Alerts
            score = report["total_score"]
            st.metric(label="Mushroom Growth probability Score", value=f"{score}%")
            
            if score >= 75:
                st.balloons()
                st.success("🌟 HIGH PROBABILITY DETECTED! Both heavy rains (thermal shock) and high humidity incubation patterns have matched Porcini biological blueprints.")
            elif score >= 50:
                st.warning("⚠️ PROBABILITY DETECTED: Conditions are decent, but rainfall or evening cold swings might have capped active mycelial fruiting.")
            else:
                st.info("❄️ Dormant Period: The soil is either too dry, too cold, or hasn't received a significant thermal storm shock in the last 14 days.")

            # Metrics columns
            c1, c2, c3, c4 = st.columns(4)
            c1.metric("Max 48h Rain", f"{report['max_48h_rain']} mm")
            c2.metric("Thermal Temp Drop", f"{report['temp_drop']} °C")
            c3.metric("Avg Incubation Temp", f"{report['avg_incubation_temp']} °C")
            c4.metric("Avg Humid", f"{report['avg_incubation_rh']}%")
            
            # Dynamic Chart
            st.markdown("### 📊 14-Day Microclimate Timeline")
            daily_df = report["daily_df"]
            daily_df["Precipitation (mm)"] = daily_df["precipitation_sum"]
            daily_df["Average Temp (°C)"] = daily_df["temp_mean"]
            
            st.line_chart(daily_df, x="date", y=["Average Temp (°C)", "Precipitation (mm)"])
            
            # Expand details
            with st.expander("🔍 See Exact Step-by-Step Scoring Parameters"):
                st.json({
                    "Thermal Shock Score (Max 40)": report["shock_score"],
                    "Incubation Score (Max 60)": report["incubation_score"],
                    "Incubation Night Freezing Lows": f"{report['freezing_nights']} days",
                    "Lowest Incubation Minimum Temp": f"{report['min_night_temp']} °C"
                })
        else:
            st.error("Invalid response format received from meteorology server.")
    except Exception as e:
        st.error(f"Fungi satellites could not be connected: {e}")
`;

  const telegramCode = `import requests
import json
import time
from datetime import datetime

# --- CONFIGURATION SETTINGS ---
TELEGRAM_BOT_TOKEN = "YOUR_TELEGRAM_BOT_TOKEN"  # Get from @BotFather
TELEGRAM_CHAT_ID = "YOUR_TELEGRAM_CHAT_ID"      # Get from @IDBot or your logs
LATITUDE = 47.8095                             # Target monitoring center (e.g. Salzburg)
LONGITUDE = 13.055
MONITORING_NAME = "Salzburg Woodland Sector"
CHECK_INTERVAL_HOURS = 12                       # Run check twice a day

def query_open_meteo_history():
    """Fetches past 14 days + 1 day forecast of hourly variables."""
    url = f"https://api.open-meteo.com/v1/forecast?latitude={LATITUDE}&longitude={LONGITUDE}&past_days=14&forecast_days=1&hourly=temperature_2m,relative_humidity_2m,precipitation&timezone=auto"
    try:
        response = requests.get(url)
        if response.status_code == 200:
            return response.json().get("hourly", {})
    except Exception as e:
        print(f"Error fetching weather data: {e}")
    return {}

def calculate_trigger_score(hourly):
    """Calculates Mushroom Growth Probability score (returns 0-100)"""
    if not hourly or "time" not in hourly:
        return 0, {}
        
    # Standard Python data structuring from JSON arrays
    times = hourly["time"]
    temps = hourly["temperature_2m"]
    hums = hourly["relative_humidity_2m"]
    precip = hourly["precipitation"]
    
    # Bucket into 14 distinct days
    daily_records = []
    for d in range(14):
        start_h = d * 24
        end_h = start_h + 24
        
        day_temps = temps[start_h:end_h]
        day_hums = hums[start_h:end_h]
        day_precips = precip[start_h:end_h]
        
        daily_records.append({
            "temp_mean": sum(day_temps) / 24,
            "temp_max": max(day_temps),
            "temp_min": min(day_temps),
            "humidity_mean": sum(day_hums) / 24,
            "precipitation": sum(day_precips)
        })
        
    # 1. SHOCK CALCULATIONS (0-40) - Indices 0 to 4 (Days 10-14 ago)
    shock_period = daily_records[0:5]
    
    # Rain component
    max_48h_rain = 0
    for i in range(len(shock_period)-1):
        two_day_sum = shock_period[i]["precipitation"] + shock_period[i+1]["precipitation"]
        if two_day_sum > max_48h_rain:
            max_48h_rain = two_day_sum
            
    if max_48h_rain >= 20.0:
        rain_score = 25.0
    elif max_48h_rain <= 4.0:
        rain_score = 0
    else:
        rain_score = 25.0 * ((max_48h_rain - 4.0) / 16.0)
        
    # Temp crop drop component
    early_avg = (shock_period[0]["temp_mean"] + shock_period[1]["temp_mean"]) / 2
    latter_min = min(shock_period[2]["temp_mean"], shock_period[3]["temp_mean"], shock_period[4]["temp_mean"])
    temp_drop = max(0.0, early_avg - latter_min)
    
    if temp_drop >= 4.0:
        drop_score = 15.0
    elif temp_drop <= 0.0:
        drop_score = 0
    else:
        drop_score = 15.0 * (temp_drop / 4.0)
        
    shock_score = rain_score + drop_score
    
    # 2. INCUBATION CALCULATIONS (0-60) - Indices 5 to 13 (Days 1-9 ago)
    inc_period = daily_records[5:14]
    
    # Warmth scores
    t_scores = []
    for d in inc_period:
        t = d["temp_mean"]
        if 15.0 <= t <= 23.0:
            t_scores.append(1.0)
        elif t < 15.0:
            t_scores.append(1.0 - min(1.0, (15.0 - t) / 5.0))
        else:
            t_scores.append(1.0 - min(1.0, (t - 23.0) / 7.0))
    inc_temp_score = 25.0 * (sum(t_scores) / len(t_scores))
    
    # Humidity scores
    h_scores = []
    for d in inc_period:
        rh = d["humidity_mean"]
        if rh >= 70.0:
            h_scores.append(1.0)
        elif rh < 45.0:
            h_scores.append(0.0)
        else:
            h_scores.append((rh - 45.0) / 25.0)
    inc_humidity_score = 20.0 * (sum(h_scores) / len(h_scores))
    
    # Night safety
    n_scores = []
    freezing_nights = 0
    for d in inc_period:
        t_min = d["temp_min"]
        if t_min < 0:
            freezing_nights += 1
            
        if t_min >= 8.0:
            n_scores.append(1.0)
        elif t_min <= 4.0:
            n_scores.append(0.0)
        else:
            n_scores.append((t_min - 4.0) / 4.0)
    inc_night_score = max(0.0, (15.0 * (sum(n_scores) / len(n_scores))) - (freezing_nights * 3.5))
    
    total_score = min(100, int(round(shock_score + inc_temp_score + inc_humidity_score + inc_night_score)))
    
    details = {
        "score": total_score,
        "max_48h_rain": max_48h_rain,
        "temp_drop": temp_drop,
        "avg_humidity": sum(d["humidity_mean"] for d in inc_period) / len(inc_period),
        "freezing_nights": freezing_nights
    }
    
    return total_score, details

def send_telegram_notification(msg):
    url = f"https://api.telegram.org/bot{TELEGRAM_BOT_TOKEN}/sendMessage"
    payload = {
        "chat_id": TELEGRAM_CHAT_ID,
        "text": msg,
        "parse_mode": "HTML"
    }
    try:
        r = requests.post(url, json=payload)
        if r.status_code == 200:
            print("[TeleBot] Notification sent successfully!")
        else:
            print(f"[TeleBot] Failed to fire alert: {r.text}")
    except Exception as e:
        print(f"[TeleBot] Communication error: {e}")

def monitor_cycle():
    print(f"🍄 Beginning weather probe for {MONITORING_NAME}...")
    hourly_weather = query_open_meteo_history()
    
    if not hourly_weather:
        print("❌ Weather API unavailable. Skipping this cycle.")
        return
        
    score, stats = calculate_trigger_score(hourly_weather)
    print(f"📈 Analyzed Mushroom Growth probability Score: {score}%")
    
    # Choose alert message based on score
    if score >= 75:
        emoji = "🌟🍄🚀"
        status = "CRITICAL PORCINI TRIGGER MATCHED!"
        body = (
            f"An absolute thermal mycelial shock event occurred successfully.\\n"
            f"<b>Precipitation Event:</b> {stats['max_48h_rain']:.1f}mm in 48 hours!\\n"
            f"<b>Thermal Shock drop:</b> {stats['temp_drop']:.1f}°C drop.\\n"
            f"<b>Average Incubation Humidity:</b> {stats['avg_humidity']:.1f}%!"
        )
        should_send = True
    elif score >= 55:
        emoji = "⚠️🍄"
        status = "MODERATE PORCINI GROWTH PROBABILITY"
        body = "Conditions are decent. A rainfall event was detected, but incubation warmth might be slightly low."
        should_send = True
    else:
        print("💤 Mycelium remains dormant. No alerts sent.")
        should_send = False
        
    if should_send:
        msg = (
            f"{emoji} <b>{status}</b> {emoji}\\n"
            f"<b>Zone:</b> {MONITORING_NAME}\\n"
            f"<b>Probability Score:</b> {score}%\\n\\n"
            f"{body}\\n\\n"
            f"<i>Time to check your secret foraging coordinates in 2-3 days!</i>"
        )
        send_telegram_notification(msg)

if __name__ == "__main__":
    print("🤖 Porcini Forager Telegram Sentinel active.")
    print("Hit Ctrl+C to terminate.")
    
    # Run first scan immediately
    monitor_cycle()
    
    # Loop indefinitely
    while True:
        time.sleep(CHECK_INTERVAL_HOURS * 3600)
        monitor_cycle()
`;

  return (
    <div className="bg-card-bg border border-dark-border rounded-2xl p-6 md:p-8 text-stone-100 shadow-xl" id="py-exporter">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
        <div className="flex items-center space-x-3">
          <div className="bg-forest-bg text-accent-green p-2.5 rounded-xl border border-forest-border/40">
            <Terminal className="h-6 w-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold font-sans text-stone-100">{t.pyTitle}</h2>
            <p className="text-xs text-gray-500 font-mono">{t.pySubtitle}</p>
          </div>
        </div>

        {/* Tab Selector */}
        <div className="flex bg-[#0A0A0B] p-1 rounded-xl border border-dark-border text-sm font-medium">
          <button
            onClick={() => { setActiveTab("streamlit"); setCopied(false); }}
            className={`px-4 py-1.5 rounded-lg transition-all duration-200 ${
              activeTab === "streamlit"
                ? "bg-forest-bg border border-forest-border text-accent-green shadow-md"
                : "text-gray-400 hover:text-stone-200"
            }`}
          >
            {t.pyStreamlitTab}
          </button>
          <button
            onClick={() => { setActiveTab("telegram"); setCopied(false); }}
            className={`px-4 py-1.5 rounded-lg transition-all duration-200 ${
              activeTab === "telegram"
                ? "bg-forest-bg border border-forest-border text-accent-green shadow-md"
                : "text-gray-400 hover:text-stone-200"
            }`}
          >
            {t.pyTelegramTab}
          </button>
        </div>
      </div>

      <p className="text-gray-400 text-sm leading-relaxed mb-6">
        {activeTab === "streamlit" ? t.pyStreamlitDescription : t.pyTelegramDescription}
      </p>

      {/* Code Block Container */}
      <div className="relative border border-dark-border rounded-xl bg-[#09090A] overflow-hidden mb-6">
        <div className="flex items-center justify-between px-4 py-2 bg-card-bg text-xs text-gray-500 border-b border-[#1F1F22] font-mono">
          <span>{activeTab === "streamlit" ? "app.py" : "telegram_sentinel.py"}</span>
          <button
            onClick={handleCopy}
            className="flex items-center space-x-1.5 text-stone-400 hover:text-stone-200 transition-colors bg-[#0D0D10] hover:bg-[#1A1A20] border border-dark-border px-2.5 py-1 rounded-md"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-accent-green" />
                <span className="text-accent-green font-medium">{t.pyButtonCopied}</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>{t.pyButtonCopyCode}</span>
              </>
            )}
          </button>
        </div>

        <pre className="p-4 overflow-x-auto text-xs text-stone-300 font-mono max-h-96 leading-relaxed select-all">
          <code>{activeTab === "streamlit" ? streamlitCode : telegramCode}</code>
        </pre>
      </div>

      {/* Installation Parameters */}
      <div className="bg-[#09090A] border border-dark-border rounded-xl p-5">
        <h3 className="text-sm font-semibold font-sans text-stone-200 mb-4 flex items-center">
          <Terminal className="h-4 w-4 mr-2 text-accent-green" />
          <span>{t.pyInstructionsTitle}</span>
        </h3>
        <ol className="space-y-4 text-xs text-gray-400 leading-relaxed font-sans">
          <li>
            <p className="font-semibold text-stone-200 mb-1">{t.pyStep1Title}</p>
            <div className="bg-[#0E0E10] p-2.5 rounded-lg font-mono text-[11px] text-accent-green border border-dark-border select-all">
              python -m venv venv<br />
              source venv/bin/activate  # On Windows: venv\Scripts\activate
            </div>
          </li>
          <li>
            <p className="font-semibold text-stone-200 mb-1">{t.pyStep2Title}</p>
            <div className="bg-[#0E0E10] p-2.5 rounded-lg font-mono text-[11px] text-accent-green border border-dark-border select-all">
              pip install streamlit pandas requests ujson geopy
            </div>
            <p className="mt-1 text-gray-600">
              {activeTab === "streamlit" ? t.pyStep2NoteSteamlit : t.pyStep2NoteTelegram}
            </p>
          </li>
          <li>
            <p className="font-semibold text-stone-200 mb-1">{t.pyStep3Title}</p>
            {activeTab === "streamlit" ? (
              <div className="bg-[#0E0E10] p-2.5 rounded-lg font-mono text-[11px] text-accent-green border border-dark-border select-all">
                streamlit run app.py
              </div>
            ) : (
              <div>
                <p className="text-amber-400/80 mb-1 font-mono text-[11px] flex items-center">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 mr-1.5 animate-ping"></span>
                  {t.pyStep3NoteTelegram}
                </p>
                <div className="bg-[#0E0E10] p-2.5 rounded-lg font-mono text-[11px] text-accent-green border border-dark-border select-all">
                  python telegram_sentinel.py
                </div>
              </div>
            )}
          </li>
        </ol>
      </div>
    </div>
  );
}
