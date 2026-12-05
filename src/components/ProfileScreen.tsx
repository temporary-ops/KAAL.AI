import { useState } from "react";
import { useProfile } from "../context/ProfileContext";
import { ProfileEditModal } from "./ProfileEditModal";
import { Edit3, Mail, Phone, Calendar, MapPin } from "lucide-react";
import { ScreenHeader, SCREEN_ANIMATIONS } from "./ui/ScreenHeader";
import { getLocalProfile } from "../lib/local-db";

export function ProfileScreen() {
  const { profile, loading } = useProfile();
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col" style={{ backgroundColor: "var(--surface)" }}>
        <ScreenHeader label="Profile" title="My Profile" />
        <div className="flex-1 overflow-y-auto p-10">
          <div className="max-w-6xl mx-auto space-y-8">
            <div className="p-8 rounded-3xl bg-surface border border-border animate-pulse">
              <div className="flex gap-8 items-center">
                <div className="w-28 h-28 bg-surface-3 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-3">
                  <div className="h-8 bg-surface-3 rounded-lg w-64" />
                  <div className="h-5 bg-surface-3 rounded-lg w-40" />
                  <div className="flex gap-2">
                    <div className="h-6 bg-surface-3 rounded-full w-24" />
                    <div className="h-6 bg-surface-3 rounded-full w-32" />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-hidden flex flex-col" style={{ backgroundColor: "var(--surface)" }}>
      <ScreenHeader
        label="Profile"
        title={profile.fullName || "My Profile"}
        actions={
          <button
            onClick={() => setIsEditModalOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:shadow-md active:scale-95"
            style={{ background: "var(--primary)", color: "var(--primary-fg)" }}
          >
            <Edit3 className="w-4 h-4" />
            Edit Profile
          </button>
        }
      />

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-10 scroll-smooth">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Profile Header Card */}
          <div
            className="p-8 rounded-3xl border opacity-0"
            style={{
              background: "var(--surface)",
              borderColor: "var(--border)",
              boxShadow: "var(--shadow-md)",
              animation: "fadeInUp 0.8s ease-out 0.1s forwards"
            }}
          >
            <div className="flex flex-col md:flex-row items-center gap-8">
              {/* Avatar */}
              <div className="relative flex-shrink-0">
                <div
                  className="w-28 h-28 rounded-full overflow-hidden ring-4 ring-surface shadow-lg"
                  style={{ background: "var(--surface-3)" }}
                >
                  {profile.profileImage ? (
                    <img src={profile.profileImage} alt="Profile" className="w-full h-full object-cover" />
                  ) : (
                    <div
                      className="w-full h-full flex items-center justify-center text-3xl font-bold"
                      style={{ background: "var(--primary)", color: "var(--primary-fg)", }}
                    >
                      {(profile.fullName || "U").charAt(0).toUpperCase()}
                    </div>
                  )}
                </div>
                {/* Online indicator */}
                <div className="absolute bottom-1 right-1 w-4 h-4 bg-success rounded-full border-2 border-border shadow" />
              </div>

              {/* Info */}
              <div className="flex-1 text-center md:text-left space-y-3">
                <div>
                  <h2
                    className="text-4xl font-medium "
                    style={{ color: "var(--fg)" }}
                  >
                    {profile.fullName || "Your Name"}
                  </h2>
                  <p className="mt-1 text-base" style={{ color: "var(--fg-muted)" }}>
                    {profile.professionalTitle || "No title set"}
                  </p>
                </div>

                <div className="flex flex-wrap items-center justify-center md:justify-start gap-4 pt-1">
                  <span
                    className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium border"
                    style={{ background: "var(--surface-2)", color: "var(--success)", borderColor: "color-mix(in srgb, var(--success) 30%, transparent)" }}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-success mr-1.5" />
                    Stored on this device
                  </span>
                  {profile.email && profile.email !== 'you@kaal.local' && (
                    <div className="flex items-center gap-1.5 text-sm" style={{ color: "var(--fg-muted)" }}>
                      <Mail className="w-4 h-4" />
                      {profile.email}
                    </div>
                  )}
                  {profile.phoneNumber && (
                    <div className="flex items-center gap-1.5 text-sm" style={{ color: "var(--fg-muted)" }}>
                      <Phone className="w-4 h-4" />
                      {profile.phoneNumber}
                    </div>
                  )}
                  {profile.website && (
                    <div className="flex items-center gap-1.5 text-sm" style={{ color: "var(--fg-muted)" }}>
                      <MapPin className="w-4 h-4" />
                      {profile.website}
                    </div>
                  )}
                  <div className="flex items-center gap-1.5 text-sm" style={{ color: "var(--fg-muted)" }}>
                    <Calendar className="w-4 h-4" />
                    Using KAAL since{' '}
                    {new Date(getLocalProfile()?.onboardedAt ?? Date.now()).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Content Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* About */}
            <div
              className="md:col-span-2 p-8 rounded-3xl border opacity-0"
              style={{
                background: "var(--surface)",
                borderColor: "var(--border)",
                boxShadow: "var(--shadow-md)",
                animation: "fadeInUp 0.8s ease-out 0.2s forwards"
              }}
            >
              <h3
                className="text-xl  font-medium mb-4"
                style={{ color: "var(--fg)" }}
              >
                About
              </h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--fg-muted)" }}>
                {profile.bio || "No bio added yet. Click Edit Profile to tell your story."}
              </p>

              {/* Skills */}
              {profile.skills && profile.skills.length > 0 && (
                <div className="mt-6">
                  <p
                    className="text-xs font-bold uppercase tracking-widest mb-3"
                    style={{ color: "var(--fg-subtle)" }}
                  >
                    Skills
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {profile.skills.map((skill, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 rounded-full text-xs font-medium border"
                        style={{
                          background: "var(--surface)",
                          borderColor: "var(--border)",
                          color: "var(--fg-muted)",
                        }}
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Preferences sidebar */}
            <div className="space-y-6">
              <div
                className="p-6 rounded-3xl border opacity-0"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                  boxShadow: "var(--shadow-md)",
                  animation: "fadeInUp 0.8s ease-out 0.3s forwards"
                }}
              >
                <h3
                  className="text-sm font-bold uppercase tracking-widest mb-4"
                  style={{ color: "var(--fg-subtle)" }}
                >
                  Preferences
                </h3>
                <div className="space-y-3">
                  {[
                    { label: "Deep Work Mode", value: profile.deepWorkMode ? "Enabled" : "Disabled", on: profile.deepWorkMode },
                    { label: "Quiet Mode",     value: profile.quietMode     ? "Enabled" : "Disabled", on: profile.quietMode },
                    { label: "Weekly Digest",  value: profile.weeklyDigest  ? "Enabled" : "Disabled", on: profile.weeklyDigest },
                  ].map((pref, i) => (
                    <div
                      key={i}
                      className="flex items-center justify-between py-2 border-b last:border-0"
                      style={{ borderColor: "var(--border)" }}
                    >
                      <span className="text-xs" style={{ color: "var(--fg-muted)" }}>{pref.label}</span>
                      <span
                        className="text-xs font-medium"
                        style={{ color: pref.on ? "var(--success)" : "var(--fg-subtle)" }}
                      >
                        {pref.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
          <div className="h-12" />
        </div>
      </div>

      <style>{SCREEN_ANIMATIONS}</style>

      {isEditModalOpen && (
        <ProfileEditModal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
        />
      )}
    </div>
  );
}