import React from "react";
import { Compass, Thermometer, Activity, Lightbulb } from "lucide-react";
import { Dictionary } from "../types";

interface EducationalWikiProps {
  t: Dictionary;
}

export default function EducationalWiki({ t }: EducationalWikiProps) {
  return (
    <div className="bg-card-bg border border-dark-border rounded-2xl p-6 md:p-8 text-[#E0E0E0]" id="edu-wiki">
      <div className="flex items-center space-x-3 mb-6">
        <div className="bg-forest-bg text-accent-green p-2.5 rounded-xl border border-forest-border/40">
          <Activity className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold font-sans text-white leading-tight">{t.wikiTitle}</h2>
          <p className="text-xs text-gray-500 font-mono">{t.wikiSubtitle}</p>
        </div>
      </div>

      <p className="text-gray-400 leading-relaxed mb-6">
        {t.wikiIntroduction}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        {/* Phase 1 card */}
        <div className="bg-[#0A0A0B] border border-dark-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center space-x-2 text-white font-bold font-sans mb-3 text-sm tracking-wide uppercase">
            <Thermometer className="h-5 w-5 text-amber-500" />
            <span>{t.wikiPhase1Title}</span>
          </div>
          <p className="text-xs text-gray-500 mb-3 font-mono">{t.wikiPhase1Subtitle}</p>
          <p className="text-gray-400 text-sm leading-relaxed mb-4">
            {t.wikiPhase1Body}
          </p>
          <ul className="space-y-2.5 text-xs text-gray-400">
            <li className="flex items-start">
              <span className="text-accent-green font-bold mr-1.5">•</span>
              <span>
                <strong>{t.wikiPrecipitationTitle}</strong> {t.wikiPrecipitationBody}
              </span>
            </li>
            <li className="flex items-start">
              <span className="text-accent-green font-bold mr-1.5">•</span>
              <span>
                <strong>{t.wikiTempDropTitle}</strong> {t.wikiTempDropBody}
              </span>
            </li>
          </ul>
        </div>

        {/* Phase 2 card */}
        <div className="bg-[#0A0A0B] border border-dark-border rounded-xl p-5 shadow-sm">
          <div className="flex items-center space-x-2 text-white font-bold font-sans mb-3 text-sm tracking-wide uppercase">
            <Compass className="h-5 w-5 text-accent-green" />
            <span>{t.wikiPhase2Title}</span>
          </div>
          <p className="text-xs text-gray-500 mb-3 font-mono">{t.wikiPhase2Subtitle}</p>
          <p className="text-gray-400 text-sm leading-relaxed mb-4">
            {t.wikiPhase2Body}
          </p>
          <ul className="space-y-2.5 text-xs text-gray-400">
            <li className="flex items-start">
              <span className="text-accent-green font-bold mr-1.5">•</span>
              <span>
                <strong>{t.wikiWarmthTitle}</strong> {t.wikiWarmthBody}
              </span>
            </li>
            <li className="flex items-start">
              <span className="text-accent-green font-bold mr-1.5">•</span>
              <span>
                <strong>{t.wikiHumidityTitle}</strong> {t.wikiHumidityBody}
              </span>
            </li>
            <li className="flex items-start">
              <span className="text-accent-green font-bold mr-1.5">•</span>
              <span>
                <strong>{t.wikiNightProtectionTitle}</strong> {t.wikiNightProtectionBody}
              </span>
            </li>
          </ul>
        </div>
      </div>

      <div className="bg-[#1C1A14] border border-amber-500/20 rounded-xl p-4 flex items-start space-x-3 text-amber-400">
        <Lightbulb className="h-5 w-5 text-amber-500 mt-0.5 flex-shrink-0 animate-pulse" />
        <div className="text-xs leading-relaxed">
          <p className="font-bold mb-1">{t.wikiExpertTipTitle}</p>
          <p className="text-amber-300/80">
            {t.wikiExpertTipBody}
          </p>
        </div>
      </div>
    </div>
  );
}
