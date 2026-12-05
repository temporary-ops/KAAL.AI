import { Bell, Brain, Download, HardDrive, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ModelSetupCard } from "./ModelSetupCard";
import { exportBackup, importBackup, wipeAll, flush } from "../lib/local-db";
import { requestNotificationPermission } from "../services/desktop-notify";
import { isDesktop } from "../services/local-ai";
import { invoke } from "@tauri-apps/api/core";
import { useSettings } from "../context/SettingsContext";
import { toast } from "sonner";
import { ScreenHeader, SCREEN_ANIMATIONS } from "./ui/ScreenHeader";
import { NudgePreferences } from "./NudgePreferences";

interface ToggleSetting {
  id: string;
  label: string;
  description: string;
  enabled: boolean;
}

export function SettingsScreen() {
  const { settings, updateSettings, resetSettings } = useSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  // Desktop only: launch at login (minimized to the tray)
  const [autostart, setAutostart] = useState<boolean | null>(null);
  useEffect(() => {
    if (!isDesktop()) return;
    import("@tauri-apps/plugin-autostart")
      .then((a) => a.isEnabled())
      .then(setAutostart)
      .catch(() => setAutostart(null));
  }, []);
  const toggleAutostart = async () => {
    const a = await import("@tauri-apps/plugin-autostart");
    try {
      if (autostart) await a.disable();
      else await a.enable();
      const now = await a.isEnabled();
      setAutostart(now);
      toast.success(now ? "KAAL will start when you log in" : "KAAL won't start at login");
    } catch (e: any) {
      toast.error("Couldn't change the startup setting", { description: String(e?.message ?? e) });
    }
  };

  const toggleNotifications = async () => {
    const next = !settings.pushNotifications;
    if (next && !(await requestNotificationPermission())) {
      toast.error("Notifications are blocked", { description: "Allow them for KAAL in your system settings." });
      return;
    }
    updateSettings({ pushNotifications: next });
    toast.success(`Desktop notifications ${next ? "on" : "off"}`);
  };

  const handleExport = async () => {
    await flush();
    const contents = JSON.stringify(exportBackup(), null, 2);
    const name = `kaal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (isDesktop()) {
      // Native "Save as" dialog: reliable on Windows, macOS and Linux webviews
      try {
        const saved = await invoke<string | null>("export_backup", { contents, suggestedName: name });
        if (saved) toast.success("Backup saved", { description: saved });
      } catch (e: any) {
        toast.error("Couldn't save the backup", { description: String(e?.message ?? e) });
      }
      return;
    }
    const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Backup saved");
  };

  const handleImport = async (file: File) => {
    if (!window.confirm("Restoring replaces everything currently in KAAL with the backup. Continue?")) return;
    setBusy(true);
    try {
      await importBackup(JSON.parse(await file.text()));
      toast.success("Backup restored. Reloading…");
      setTimeout(() => window.location.reload(), 800);
    } catch (e: any) {
      toast.error("Couldn't restore that file", { description: e?.message });
    } finally {
      setBusy(false);
    }
  };

  const handleWipe = async () => {
    if (!window.confirm("Delete all your tasks, check-ins and history from this device? This can't be undone.")) return;
    if (!window.confirm("Really delete everything? Consider exporting a backup first.")) return;
    await wipeAll();
    Object.keys(localStorage).filter((k) => k.startsWith("kaal")).forEach((k) => localStorage.removeItem(k));
    window.location.href = "/";
  };

  const handleResetDefaults = () => {
    if (window.confirm('Are you sure you want to reset all settings to default values?')) {
      resetSettings();
      toast.success('Settings reset to defaults');
    }
  };
  
  
  return (
    <div className="flex-1 overflow-hidden flex flex-col" style={{ backgroundColor: "#F8F9FA" }}>
      <ScreenHeader
        label="Settings"
        title="Preferences"
        actions={
          <div className="flex gap-2">
            <button
              onClick={handleResetDefaults}
              className="px-4 py-2 rounded-xl border text-sm font-medium transition-all hover:shadow-sm"
              style={{ background: "rgba(255,255,255,0.5)", borderColor: "rgba(0,0,0,0.08)", color: "#6B7280" }}
            >
              Reset preferences
            </button>
          </div>
        }
      />

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-10 scroll-smooth">
        <div className="max-w-7xl mx-auto space-y-10 pb-24">
          {/* Title Section */}
          <div
            style={{ animation: "fadeInUp 0.7s ease-out forwards", opacity: 0 }}
          >
            <h2
              className="text-4xl font-medium italic"
              style={{ fontFamily: "'Playfair Display', serif", color: "#111827" }}
            >
              Settings & <span className="italic">Controls</span>
            </h2>
            <p className="mt-2 text-sm" style={{ color: "#9CA3AF" }}>
              Customize your workspace environment and AI interactions.
            </p>
          </div>

          {/* Settings Grid */}
          <div className="grid grid-cols-12 gap-8">
            {/* Notifications */}
            <SettingsCard
              icon={<Bell className="w-7 h-7" />}
              title="Notifications"
              description="How KAAL reaches you when it's in the background."
              className="col-span-12 lg:col-span-5"
              delay="0.3s"
            >
              <div className="space-y-6">
                <ToggleRow
                  label="Desktop notifications"
                  description="Nudges and reminders while KAAL is hidden or in the tray"
                  enabled={settings.pushNotifications}
                  onToggle={toggleNotifications}
                />
                {autostart !== null && (
                  <ToggleRow
                    label="Start KAAL when I log in"
                    description="Opens quietly in the tray so nudges work all day"
                    enabled={autostart}
                    onToggle={toggleAutostart}
                  />
                )}
              </div>
            </SettingsCard>

            {/* Your data */}
            <SettingsCard
              icon={<HardDrive className="w-7 h-7" />}
              title="Your data"
              description="Everything is stored on this device only."
              className="col-span-12 lg:col-span-7"
              delay="0.35s"
            >
              <div className="flex flex-wrap gap-3">
                <button
                  onClick={handleExport}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-black"
                >
                  <Download className="w-4 h-4" /> Export backup
                </button>
                <button
                  onClick={() => fileRef.current?.click()}
                  disabled={busy}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-[#E5E7EB] text-[#374151] text-sm font-semibold hover:border-[#9CA3AF] disabled:opacity-60"
                >
                  <Upload className="w-4 h-4" /> Restore from backup
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleImport(f);
                    e.target.value = "";
                  }}
                />
                <button
                  onClick={handleWipe}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-red-600 text-sm font-semibold hover:bg-red-50"
                >
                  <Trash2 className="w-4 h-4" /> Delete all data
                </button>
              </div>
              <p className="text-xs text-[#6B7280] mt-4 leading-relaxed">
                Backups are a single JSON file with your tasks, check-ins, focus sessions and settings. Keep one
                somewhere safe; KAAL has no cloud copy.
              </p>
            </SettingsCard>

            {/* Local AI */}
            <SettingsCard
              icon={<Brain className="w-7 h-7" />}
              title="Local AI"
              description="The open model behind coaching and smart brain dumps. Runs on this computer."
              className="col-span-12"
              delay="0.4s"
            >
              <div className="max-w-2xl">
                <ModelSetupCard />
              </div>
            </SettingsCard>

            {/* Nudge Preferences */}
            <SettingsCard 
              icon={<Bell className="w-7 h-7" />}
              title="Nudge Preferences"
              description="Customize nudge settings"
              className="col-span-12"
              delay="0.6s"
            >
              <NudgePreferences />
            </SettingsCard>

          </div>
        </div>
      </div>

      {/* Animations */}
      <style>{SCREEN_ANIMATIONS}</style>
    </div>
  );
}

interface SettingsCardProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
  className?: string;
  delay?: string;
  headerAction?: React.ReactNode;
}

function SettingsCard({ icon, title, description, children, className = "", delay = "0s", headerAction }: SettingsCardProps) {
  return (
    <div 
      className={`rounded-3xl p-8 border transition-all duration-500 opacity-0 ${className}`}
      style={{
        background: "rgba(255, 255, 255, 0.65)",
        backdropFilter: "blur(24px) saturate(180%)",
        WebkitBackdropFilter: "blur(24px) saturate(180%)",
        borderColor: "rgba(255, 255, 255, 0.6)",
        boxShadow: "0 10px 40px -10px rgba(0,0,0,0.08), inset 0 0 0 1px rgba(255,255,255,0.4)",
        animation: `fadeInUp 0.8s ease-out ${delay} forwards`
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.boxShadow = "0 10px 15px -3px rgba(0, 0, 0, 0.03), 0 4px 6px -2px rgba(0, 0, 0, 0.01)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.boxShadow = "0 10px 40px -10px rgba(0,0,0,0.08), inset 0 0 0 1px rgba(255,255,255,0.4)";
      }}
    >
      <div className={`flex items-center mb-8 ${headerAction ? "justify-between" : "gap-4"}`}>
        <div className="flex items-center gap-4">
          <div 
            className="w-12 h-12 rounded-2xl bg-white shadow-sm border border-gray-100 flex items-center justify-center"
            style={{ color: "#111827" }}
          >
            {icon}
          </div>
          <div>
            <h3 
              className="text-xl font-medium"
              style={{ fontFamily: "'Playfair Display', serif", color: "#111827" }}
            >
              {title}
            </h3>
            <p className="text-sm" style={{ color: "#6B7280" }}>{description}</p>
          </div>
        </div>
        {headerAction}
      </div>
      {children}
    </div>
  );
}

interface ToggleRowProps {
  label: string;
  description: string;
  enabled: boolean;
  onToggle: () => void;
}

function ToggleRow({ label, description, enabled, onToggle }: ToggleRowProps) {
  return (
    <div 
      className="flex items-center justify-between p-4 rounded-2xl border transition-colors"
      style={{
        backgroundColor: "rgba(255, 255, 255, 0.4)",
        borderColor: "rgba(255, 255, 255, 0.5)"
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.6)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.backgroundColor = "rgba(255, 255, 255, 0.4)";
      }}
    >
      <div className="flex flex-col">
        <span className="font-medium" style={{ color: "#111827" }}>{label}</span>
        <span className="text-xs mt-0.5" style={{ color: "#6B7280" }}>{description}</span>
      </div>
      
      <ToggleSwitch enabled={enabled} onToggle={onToggle} />
    </div>
  );
}

interface ToggleSwitchProps {
  enabled: boolean;
  onToggle: () => void;
}

function ToggleSwitch({ enabled, onToggle }: ToggleSwitchProps) {
  return (
    <button
      onClick={onToggle}
      className="relative inline-block w-11 h-6 cursor-pointer"
      role="switch"
      aria-checked={enabled}
    >
      <div 
        className="absolute top-0 left-0 right-0 bottom-0 rounded-full transition-all duration-400"
        style={{
          backgroundColor: enabled ? "#111827" : "#E5E7EB",
          boxShadow: "inset 0 2px 4px 0 rgba(0, 0, 0, 0.06)"
        }}
      />
      <div 
        className="absolute h-5 w-5 left-0.5 bottom-0.5 bg-white rounded-full transition-transform duration-400"
        style={{
          transform: enabled ? "translateX(20px)" : "translateX(0)",
          boxShadow: "0 2px 4px 0 rgba(0,0,0,0.2)"
        }}
      />
    </button>
  );
}