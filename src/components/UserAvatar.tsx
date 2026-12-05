import { useNavigate } from "react-router";
import { useProfile } from "../context/ProfileContext";

/** Profile photo, or initials when there is none. Links to the profile. */
export function UserAvatar({ size = 40 }: { size?: number }) {
  const { profile } = useProfile();
  const navigate = useNavigate();
  const initials =
    (profile.fullName || "")
      .split(/\s+/)
      .filter(Boolean)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "K";
  return (
    <button
      onClick={() => navigate("/profile")}
      title="Your profile"
      className="rounded-full ring-2 ring-surface shadow-lg overflow-hidden flex-shrink-0 hover:ring-border-strong transition-all"
      style={{ width: size, height: size }}
    >
      {profile.profileImage ? (
        <img src={profile.profileImage} alt={profile.fullName || "Profile"} className="w-full h-full object-cover" />
      ) : (
        <span className="w-full h-full flex items-center justify-center text-xs font-bold bg-primary text-primary-fg">
          {initials}
        </span>
      )}
    </button>
  );
}
