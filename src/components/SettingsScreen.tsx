import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Download, Monitor, Moon, Sun, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useSettings } from "../context/SettingsContext";
import { useTheme, type ThemePreference } from "../lib/theme";
import { exportBackup, importBackup, wipeAll, flush } from "../lib/local-db";
import { notify, requestNotificationPermission } from "../services/desktop-notify";
import { generateNudgeMessage } from "../services/nudge-service";
import { isDesktop } from "../services/local-ai";
import { ModelSetupCard } from "./ModelSetupCard";
import { Button, Card, Page, PageHeader, Segmented, SettingRow, Switch } from "./kit";

export function SettingsScreen() {
  const { settings, updateSettings } = useSettings();
  const { preference, setPreference } = useTheme();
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
      setAutostart(await a.isEnabled());
    } catch (e: any) {
      toast.error("Couldn't change the startup setting", { description: String(e?.message ?? e) });
    }
  };

  const toggleNotifications = async (next: boolean) => {
    if (next && !(await requestNotificationPermission())) {
      toast.error("Notifications are blocked", { description: "Allow them for KAAL in your system settings." });
      return;
    }
    updateSettings({ pushNotifications: next });
  };

  const previewNudge = async () => {
    const { message } = await generateNudgeMessage({
      task_title: "your next task",
      estimated_minutes: 25,
      nudge_type: "gentle",
      energy_level: 2,
      cognitive_mode: "unknown",
      tasks_done_today: 0,
      minutes_overdue: 5,
      history_hint: "",
    });
    toast(message, { description: "This is what a nudge looks like." });
    void notify("KAAL", message);
  };

  const handleExport = async () => {
    await flush();
    const contents = JSON.stringify(exportBackup(), null, 2);
    const name = `kaal-backup-${new Date().toISOString().slice(0, 10)}.json`;
    if (isDesktop()) {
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
    Object.keys(localStorage)
      .filter((k) => k.startsWith("kaal"))
      .forEach((k) => localStorage.removeItem(k));
    window.location.href = "/";
  };

  return (
    <Page width="sm">
      <PageHeader title="Settings" />

      <Section title="Appearance">
        <SettingRow title="Theme" description="Follow your system, or pick one.">
          <Segmented<ThemePreference>
            label="Theme"
            size="sm"
            value={preference}
            onChange={setPreference}
            options={[
              { value: "system", label: (<><Monitor className="w-3.5 h-3.5" /> System</>) },
              { value: "light", label: (<><Sun className="w-3.5 h-3.5" /> Light</>) },
              { value: "dark", label: (<><Moon className="w-3.5 h-3.5" /> Dark</>) },
            ]}
          />
        </SettingRow>
      </Section>

      <Section title="Nudges and notifications">
        <SettingRow title="Nudges" description="Short reminders about your next task, breaks and streaks.">
          <Switch label="Nudges" checked={settings.nudges !== false} onChange={(nudges) => updateSettings({ nudges })} />
        </SettingRow>
        <SettingRow title="Desktop notifications" description="Show nudges as system notifications when KAAL is in the background.">
          <Switch label="Desktop notifications" checked={settings.pushNotifications} onChange={toggleNotifications} />
        </SettingRow>
        {autostart !== null && (
          <SettingRow title="Start KAAL when I log in" description="Opens quietly in the tray so nudges work all day.">
            <Switch label="Start KAAL when I log in" checked={autostart} onChange={toggleAutostart} />
          </SettingRow>
        )}
        <SettingRow title="See an example" description="Shows one nudge now.">
          <Button size="sm" onClick={previewNudge}>
            Preview a nudge
          </Button>
        </SettingRow>
      </Section>

      <Section title="Local AI" padded>
        <ModelSetupCard />
      </Section>

      <Section title="Your data" padded>
        <p className="text-sm text-fg-muted mb-4">
          Everything is stored on this device only. A backup is one file with your tasks, check-ins, focus sessions and settings; KAAL keeps no
          cloud copy.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button icon={<Download className="w-4 h-4" />} onClick={handleExport}>
            Export backup
          </Button>
          <Button icon={<Upload className="w-4 h-4" />} disabled={busy} onClick={() => fileRef.current?.click()}>
            Restore from backup
          </Button>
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
          <Button variant="danger" icon={<Trash2 className="w-4 h-4" />} onClick={handleWipe}>
            Delete all data
          </Button>
        </div>
      </Section>
    </Page>
  );
}

function Section({ title, padded, children }: { title: string; padded?: boolean; children: React.ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="text-sm font-medium text-fg mb-2 px-1">{title}</h2>
      <Card className={padded ? "p-5" : "px-5 divide-y divide-border"}>{children}</Card>
    </section>
  );
}
