import { useState, useEffect } from "react";
import { 
  CheckCircle, 
  Brain, 
  Hourglass, 
  Flame, 
  Heart, 
  LogOut 
} from "lucide-react";
import { useNavigate } from "react-router";
import { supabase } from "../services/supabase-client";
import { useAuth } from "../contexts/AuthContext";

export function DailyCheckoutScreen() {
  const [isSigningOff, setIsSigningOff] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [stats, setStats] = useState({
    deepWorkSessions: 0,
    focusHours: 0,
    currentStreak: 0
  });
  const navigate = useNavigate();
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      fetchDailyStats();
    }
  }, [user]);

  const fetchDailyStats = async () => {
    if (!user) return;
    
    setIsLoading(true);
    
    try {
      // Get today's start and end timestamps (in milliseconds)
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const todayStart = today.getTime();
      const todayEnd = todayStart + (24 * 60 * 60 * 1000);

      // Fetch today's completed focus sessions
      const { data: sessions, error: sessionsError } = await supabase
        .from('focus_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'completed')
        .gte('start_time', todayStart)
        .lt('start_time', todayEnd);

      if (sessionsError) {
        console.error('Error fetching focus sessions:', sessionsError);
      }

      // Calculate deep work sessions count
      const deepWorkCount = sessions?.length || 0;

      // Durations are stored in milliseconds
      const totalMinutes = Math.round((sessions ?? []).reduce((sum, session) => {
        return sum + (session.actual_duration || session.planned_duration || 0) / 60000;
      }, 0));
      const focusHours = Math.round((totalMinutes / 60) * 10) / 10;

      // Update or create today's streak data if there's activity
      if (deepWorkCount > 0 || focusHours > 0) {
        const todayDate = today.toISOString().split('T')[0]; // YYYY-MM-DD format
        
        const { error: upsertError } = await supabase
          .from('streak_data')
          .upsert({
            user_id: user.id,
            date: todayDate,
            focus_minutes: totalMinutes,
            tasks_completed: 0, // This could be fetched from tasks table if needed
            energy_logs_count: 0, // This could be fetched from energy_logs if needed
            is_active_day: true
          }, {
            onConflict: 'user_id,date'
          });

        if (upsertError) {
          console.error('Error updating streak data:', upsertError);
        }
      }

      // Fetch current streak
      const { data: streakData, error: streakError } = await supabase
        .from('streak_data')
        .select('*')
        .eq('user_id', user.id)
        .eq('is_active_day', true)
        .order('date', { ascending: false });

      if (streakError) {
        console.error('Error fetching streak data:', streakError);
      }

      // Calculate consecutive streak
      let currentStreak = 0;
      if (streakData && streakData.length > 0) {
        const sortedDates = streakData.map(d => new Date(d.date));
        currentStreak = 1;
        
        for (let i = 0; i < sortedDates.length - 1; i++) {
          const current = sortedDates[i];
          const next = sortedDates[i + 1];
          const diffDays = Math.floor((current.getTime() - next.getTime()) / (1000 * 60 * 60 * 24));
          
          if (diffDays === 1) {
            currentStreak++;
          } else {
            break;
          }
        }
      }

      setStats({
        deepWorkSessions: deepWorkCount,
        focusHours: focusHours,
        currentStreak: currentStreak
      });
    } catch (error) {
      console.error('Error fetching daily stats:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSignOff = () => {
    setIsSigningOff(true);
    // Simulate sign off animation
    setTimeout(() => {
      navigate("/dashboard");
    }, 1500);
  };

  return (
    <div 
      className="relative min-h-screen flex flex-col justify-center items-center overflow-hidden"
      style={{
        backgroundColor: "var(--surface-2)",
        backgroundImage: `
          var(--accent-soft),
          var(--warning-soft),
          var(--accent-soft),
          var(--warning-soft),
          var(--surface)
        `,
        backgroundSize: "150% 150%",
        opacity: isSigningOff ? 0 : 1,
        filter: isSigningOff ? "blur(10px)" : "none",
        transition: "opacity 1.5s ease-in-out, filter 1.5s ease-in-out"
      }}
    >
      {/* Noise Texture */}
      <div 
        className="absolute inset-0 z-0 pointer-events-none opacity-40"
        style={{
          backgroundImage: "url('data:image/svg+xml,%3Csvg viewBox=\"0 0 200 200\" xmlns=\"http://www.w3.org/2000/svg\"%3E%3Cfilter id=\"noiseFilter\"%3E%3CfeTurbulence type=\"fractalNoise\" baseFrequency=\"0.65\" numOctaves=\"3\" stitchTiles=\"stitch\"/%3E%3C/filter%3E%3Crect width=\"100%25\" height=\"100%25\" filter=\"url(%23noiseFilter)\" opacity=\"0.04\"/%3E%3C/svg%3E')"
        }}
      />

      {/* Animated Background Blobs */}
      <div 
        className="absolute top-[-10%] left-[-10%] rounded-full blur-[100px]"
        style={{
          width: "40vw",
          height: "40vw",
          backgroundColor: "var(--accent-soft)",
          animation: "pulse 6s cubic-bezier(0.4, 0, 0.6, 1) infinite"
        }}
      />
      <div 
        className="absolute bottom-[-10%] right-[-10%] rounded-full blur-[100px]"
        style={{
          width: "40vw",
          height: "40vw",
          backgroundColor: "var(--warning-soft)",
          animation: "pulse 6s cubic-bezier(0.4, 0, 0.6, 1) infinite 2s"
        }}
      />

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-5xl px-6 flex flex-col items-center justify-center">
        {/* Top Badge */}
        <div 
          className="absolute top-12 left-1/2 transform -translate-x-1/2 opacity-0"
          style={{ animation: "fadeIn 1s ease-out 0.2s forwards" }}
        >
          <div 
            className="flex items-center gap-3 px-6 py-2 rounded-full border shadow-sm"
            style={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--border)"
            }}
          >
            <div 
              className="w-6 h-6 text-primary-fg rounded flex items-center justify-center font-serif font-bold text-sm"
              style={{ backgroundColor: "var(--primary)" }}
            >
              K
            </div>
            <span 
              className="text-sm font-bold tracking-[0.2em] font-serif uppercase"
              style={{ color: "var(--fg)" }}
            >
              Daily Close
            </span>
          </div>
        </div>

        {/* Glass Card */}
        <div 
          className="rounded-[2rem] p-12 w-full shadow-lg relative overflow-hidden opacity-0"
          style={{
            background: "var(--surface)",
            border: "1px solid var(--border)",
            boxShadow: "var(--shadow-md)",
            animation: "slideUp 0.8s ease-out 0.3s forwards"
          }}
        >
          {/* Top Glow */}
          <div 
            className="absolute top-0 left-1/2 -translate-x-1/2 w-2/3 h-1/2 opacity-50 blur-xl pointer-events-none"
            style={{
              background: "var(--surface)"
            }}
          />

          <div className="relative z-10 flex flex-col items-center text-center">
            {/* Icon */}
            <div className="mb-8 relative">
              <div 
                className="absolute inset-0 rounded-full blur-2xl opacity-20"
                style={{
                  backgroundColor: "var(--success)",
                  animation: "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite"
                }}
              />
              <div 
                className="w-20 h-20 rounded-full border shadow-lg flex items-center justify-center relative z-10"
                style={{
                  background: "var(--success-soft)",
                  borderColor: "color-mix(in srgb, var(--success) 30%, transparent)",
                  animation: "float 8s ease-in-out infinite"
                }}
              >
                <CheckCircle 
                  className="w-10 h-10 fill-success" 
                  style={{ color: "var(--success)" }}
                />
              </div>
            </div>

            {/* Title */}
            <h1 
              className="text-3xl md:text-4xl font-semibold mb-4 tracking-tight"
              style={{ 

                color: "var(--fg)"
              }}
            >
              Day{" "}
              <span className="" style={{ color: "var(--fg)" }}>
                wrapped
              </span>
            </h1>

            <p 
              className="text-lg font-light tracking-wide mb-12 max-w-md mx-auto"
              style={{ color: "var(--fg-muted)" }}
            >
              Here's what you got done today.
            </p>

            {/* Stats Grid */}
            {isLoading ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full mb-12">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="rounded-2xl p-6 flex flex-col items-center justify-center gap-3 animate-pulse"
                    style={{
                      background: "var(--surface)",
                      border: "1px solid var(--border)",
                      minHeight: "180px"
                    }}
                  >
                    <div className="w-12 h-12 rounded-full bg-surface-3" />
                    <div className="w-16 h-10 bg-surface-3 rounded" />
                    <div className="w-32 h-4 bg-surface-3 rounded" />
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full mb-12">
                <StatCard
                  icon={<Brain className="w-6 h-6" />}
                  value={stats.deepWorkSessions.toString()}
                  label="Deep Work Sessions"
                  bgColor="var(--fg-subtle)"
                  iconColor="var(--accent)"
                />
                <StatCard
                  icon={<Hourglass className="w-6 h-6" />}
                  value={stats.focusHours.toString()}
                  label="Focus Hours"
                  bgColor="var(--warning)"
                  iconColor="var(--warning)"
                />
                <StatCard
                  icon={<Flame className="w-6 h-6" />}
                  value={stats.currentStreak.toString()}
                  suffix="days"
                  label="Daily Streak Maintained"
                  bgColor="var(--accent)"
                  iconColor="var(--accent)"
                />
              </div>
            )}

            {/* Divider */}
            <div 
              className="w-full h-px mb-10 opacity-50"
              style={{
                background: "var(--border)"
              }}
            />

            {/* Bottom Section */}
            <div className="flex flex-col md:flex-row justify-between items-center w-full gap-8">
              {/* Recovery Tip */}
              <div 
                className="flex items-start gap-4 text-left max-w-md p-4 rounded-xl border shadow-sm"
                style={{
                  backgroundColor: "var(--surface)",
                  borderColor: "var(--border)"
                }}
              >
                <Heart 
                  className="w-5 h-5 mt-1 flex-shrink-0" 
                  style={{ color: "var(--accent)" }}
                />
                <div>
                  <h4 
                    className="text-sm font-bold uppercase tracking-wide mb-1"
                    style={{ color: "var(--fg)" }}
                  >
                    Before you go
                  </h4>
                  <p 
                    className="text-sm leading-relaxed"
                    style={{ color: "var(--fg-muted)" }}
                  >
                    Step away from screens for 15 minutes before your evening starts.
                  </p>
                </div>
              </div>

              {/* Sign Off Button */}
              <button
                onClick={handleSignOff}
                className="group relative overflow-hidden rounded-full text-primary-fg shadow-xl hover:shadow-2xl transition-all duration-500 hover:scale-[1.02] active:scale-95 pl-8 pr-2 py-2 flex items-center gap-4 border w-full md:w-auto justify-between md:justify-start"
                style={{
                  backgroundColor: "var(--primary)",
                  borderColor: "var(--border)"
                }}
              >
                {/* Shine Effect */}
                <div 
                  className="absolute inset-0 opacity-20 pointer-events-none"
                  style={{
                    background: "var(--surface)",
                    backgroundSize: "200% 100%",
                    animation: "shine 3s infinite linear"
                  }}
                />
                
                <span className="font-medium tracking-wide text-sm whitespace-nowrap z-10">
                  Sign off for Today
                </span>
                
                <div 
                  className="w-10 h-10 rounded-full flex items-center justify-center group-hover:bg-surface transition-colors z-10"
                  style={{ backgroundColor: "var(--surface-2)" }}
                >
                  <LogOut 
                    className="w-5 h-5 group-hover:rotate-[-45deg] transition-transform duration-500" 
                  />
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <footer 
          className="absolute bottom-8 text-center opacity-0"
          style={{ animation: "fadeIn 1s ease-out 1s forwards" }}
        >
          <p 
            className="text-xs font-medium tracking-widest uppercase"
            style={{ color: "var(--fg-muted)" }}
          >
            See you tomorrow
          </p>
        </footer>
      </main>

      {/* Animations */}
      <style>{`
        @keyframes fadeIn {
          0% { opacity: 0; }
          100% { opacity: 1; }
        }
        @keyframes slideUp {
          0% { opacity: 0; transform: translateY(20px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes float {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-10px); }
        }
        @keyframes shine {
          0% { background-position: -200% center; }
          100% { background-position: 200% center; }
        }
      `}</style>
    </div>
  );
}

interface StatCardProps {
  icon: React.ReactNode;
  value: string;
  suffix?: string;
  label: string;
  bgColor: string;
  iconColor: string;
}

function StatCard({ icon, value, suffix, label, bgColor, iconColor }: StatCardProps) {
  return (
    <div 
      className="rounded-2xl p-6 flex flex-col items-center justify-center gap-3 group transition-all duration-300 hover:scale-[1.02]"
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        cursor: "default"
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.background = "var(--surface)";
        e.currentTarget.style.transform = "translateY(-2px)";
        e.currentTarget.style.boxShadow = "0 10px 30px -5px rgba(0,0,0,0.05)";
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.background = "var(--surface)";
        e.currentTarget.style.transform = "translateY(0)";
        e.currentTarget.style.boxShadow = "none";
      }}
    >
      <div 
        className="p-3 rounded-full mb-1 group-hover:scale-110 transition-transform duration-300"
        style={{ backgroundColor: bgColor, color: iconColor }}
      >
        {icon}
      </div>
      
      <div 
        className="text-4xl font-bold flex items-start"
        style={{ 

          color: "var(--fg)"
        }}
      >
        {value}
        {suffix && (
          <span 
            className="text-sm font-sans font-normal mt-1 ml-1"
            style={{ color: "var(--fg-muted)" }}
          >
            {suffix}
          </span>
        )}
      </div>
      
      <div 
        className="text-xs font-bold uppercase tracking-widest text-center"
        style={{ color: "var(--fg-muted)" }}
      >
        {label}
      </div>
    </div>
  );
}