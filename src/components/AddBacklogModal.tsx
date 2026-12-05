import { useState } from "react";
import { X, Zap, Clock, ArrowRight, ChevronDown } from "lucide-react";
import { BacklogItem } from "../services/storage-service";
import { toast } from "sonner";

interface AddBacklogModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddItem?: (item: BacklogItem) => void;
}

export function AddBacklogModal({ isOpen, onClose, onAddItem }: AddBacklogModalProps) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [energy, setEnergy] = useState<"low" | "medium" | "high">("medium");
  const [priority, setPriority] = useState<"low" | "medium" | "high">("medium");
  const [estimatedTime, setEstimatedTime] = useState("45 mins");

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error("Please enter a title");
      return;
    }
    
    const newItem: BacklogItem = {
      id: `backlog-${Date.now()}`,
      title: title.trim(),
      description: description.trim() || "No description provided.",
      priority: priority,
      energyLevel: energy,
      estimatedTime: `~${estimatedTime}`,
      createdAt: Date.now()
    };
    
    if (onAddItem) {
      onAddItem(newItem);
    }
    
    // Reset form
    setTitle("");
    setDescription("");
    setEnergy("medium");
    setPriority("medium");
    setEstimatedTime("45 mins");
    toast.success("Item added to backlog!");
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
      {/* Backdrop */}
      <div 
        className="absolute inset-0 transition-all duration-500"
        style={{
          backgroundColor: "var(--surface)",
        }}
        onClick={onClose}
      />

      {/* Modal */}
      <div 
        className="w-full max-w-2xl relative rounded-3xl p-8 md:p-10 transform transition-all duration-300 scale-100 opacity-100"
        style={{
          background: "var(--surface)",
          border: "1px solid var(--border)",
          borderTop: "1px solid var(--border)",
          boxShadow: "var(--shadow-md)"
        }}
      >
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-6 right-6 p-2 rounded-full transition-colors hover:bg-surface-2"
          style={{ color: "var(--fg-muted)" }}
          onMouseEnter={(e) => {
            e.currentTarget.style.color = "var(--fg)";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.color = "var(--fg-muted)";
          }}
        >
          <X className="w-5 h-5" />
        </button>

        {/* Header */}
        <div className="mb-8">
          <h2 
            className="text-4xl font-medium tracking-tight mb-2"
            style={{ 

              color: "var(--fg)"
            }}
          >
            Add to Backlog
          </h2>
          <p 
            className="font-light text-sm tracking-wide"
            style={{ color: "var(--fg-muted)" }}
          >
            Capture now, schedule later.
          </p>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-8">
          {/* Title Input */}
          <div className="space-y-2 group">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="What needs to be done?"
              className="w-full text-2xl border-0 rounded-lg p-4 placeholder-fg-subtle transition-all duration-300 focus:ring-0 focus:outline-none"
              style={{

                background: "var(--surface)",
                boxShadow: "var(--shadow-md)"
              }}
            />
          </div>

          {/* Description Textarea */}
          <div className="space-y-2">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add details, context, or subtasks..."
              rows={3}
              className="w-full border-0 rounded-xl px-4 py-3 text-sm placeholder-fg-subtle resize-none transition-all duration-300 focus:ring-0 focus:outline-none shadow-inner"
              style={{
                backgroundColor: "var(--surface)",
                color: "var(--fg)"
              }}
              onFocus={(e) => {
                e.currentTarget.style.backgroundColor = "var(--surface)";
              }}
              onBlur={(e) => {
                e.currentTarget.style.backgroundColor = "var(--surface)";
              }}
            />
          </div>

          {/* Energy Requirement & Priority/Time Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Energy Requirement */}
            <div className="space-y-3">
              <label 
                className="text-[10px] font-bold uppercase tracking-[0.15em] ml-1"
                style={{ color: "var(--fg-muted)" }}
              >
                Energy Requirement
              </label>
              <div className="flex gap-3">
                {[
                  { value: "low", color: "var(--success)", label: "Low" },
                  { value: "medium", color: "var(--warning)", label: "Med" },
                  { value: "high", color: "var(--danger)", label: "High" }
                ].map((option) => (
                  <label key={option.value} className="flex-1 cursor-pointer group">
                    <input
                      type="radio"
                      name="energy"
                      value={option.value}
                      checked={energy === option.value}
                      onChange={(e) => setEnergy(e.target.value as "low" | "medium" | "high")}
                      className="hidden"
                    />
                    <div 
                      className="h-24 rounded-2xl border flex flex-col items-center justify-center gap-2 transition-all duration-300 hover:bg-surface"
                      style={{
                        backgroundColor: energy === option.value ? "var(--surface)" : "var(--surface)",
                        borderColor: energy === option.value ? "var(--border)" : "var(--border)",
                        boxShadow: energy === option.value ? "0 4px 12px rgba(0,0,0,0.05)" : "none",
                        transform: energy === option.value ? "translateY(-2px)" : "translateY(0)"
                      }}
                    >
                      <Zap 
                        className="w-5 h-5 transition-all" 
                        style={{ color: option.color }}
                        fill={energy === option.value ? option.color : "none"}
                      />
                      <span 
                        className="text-xs font-medium transition-colors"
                        style={{ color: energy === option.value ? "var(--fg)" : "var(--fg-muted)" }}
                      >
                        {option.label}
                      </span>
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Priority & Time */}
            <div className="space-y-6">
              {/* Priority Level */}
              <div className="space-y-3">
                <label 
                  className="text-[10px] font-bold uppercase tracking-[0.15em] ml-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Priority Level
                </label>
                <div 
                  className="flex p-1 rounded-lg border shadow-inner"
                  style={{
                    backgroundColor: "var(--surface-2)",
                    borderColor: "var(--border)"
                  }}
                >
                  {["low", "medium", "high"].map((level) => (
                    <label key={level} className="flex-1 cursor-pointer">
                      <input
                        type="radio"
                        name="priority"
                        value={level}
                        checked={priority === level}
                        onChange={(e) => setPriority(e.target.value as "low" | "medium" | "high")}
                        className="hidden"
                      />
                      <span 
                        className="block text-center py-2 rounded-md text-xs font-medium transition-all duration-300"
                        style={{
                          backgroundColor: priority === level ? "var(--surface)" : "transparent",
                          color: priority === level ? "var(--fg)" : "var(--fg-muted)",
                          boxShadow: priority === level ? "0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06)" : "none",
                          borderColor: priority === level ? "var(--border)" : "transparent"
                        }}
                      >
                        {level === "medium" ? "Med" : level.charAt(0).toUpperCase() + level.slice(1)}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Estimated Time */}
              <div className="space-y-3">
                <label 
                  className="text-[10px] font-bold uppercase tracking-[0.15em] ml-1"
                  style={{ color: "var(--fg-muted)" }}
                >
                  Estimated Time
                </label>
                <div className="relative">
                  <Clock 
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-[18px] h-[18px]"
                    style={{ color: "var(--fg-muted)" }}
                  />
                  <select
                    value={estimatedTime}
                    onChange={(e) => setEstimatedTime(e.target.value)}
                    className="w-full border-0 rounded-xl pl-9 pr-4 py-3 text-sm cursor-pointer appearance-none transition-colors focus:ring-0 focus:outline-none shadow-sm"
                    style={{
                      backgroundColor: "var(--surface)",
                      color: "var(--fg)"
                    }}
                    onFocus={(e) => {
                      e.currentTarget.style.backgroundColor = "var(--surface)";
                    }}
                    onBlur={(e) => {
                      e.currentTarget.style.backgroundColor = "var(--surface)";
                    }}
                  >
                    <option>15 mins</option>
                    <option>30 mins</option>
                    <option>45 mins</option>
                    <option>1 hour</option>
                    <option>2 hours</option>
                    <option>4+ hours</option>
                  </select>
                  <ChevronDown 
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-[18px] h-[18px] pointer-events-none"
                    style={{ color: "var(--fg-muted)" }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Submit Button */}
          <div className="pt-6 flex justify-end">
            <button
              type="submit"
              className="group relative text-primary-fg pl-8 pr-10 py-4 rounded-xl shadow-lg hover:shadow-xl transition-all duration-300 flex items-center gap-3 overflow-hidden hover:scale-[1.02] active:scale-[0.98]"
              style={{ backgroundColor: "var(--primary)" }}
            >
              <div 
                className="absolute inset-0 bg-surface-2 translate-y-full group-hover:translate-y-0 transition-transform duration-300"
              />
              <span className="relative font-bold tracking-wide text-sm">
                Add to Hub
              </span>
              <ArrowRight className="w-4 h-4 relative group-hover:translate-x-1 transition-transform" />
              <span 
                className="absolute right-3 top-3 w-1.5 h-1.5 rounded-full animate-pulse"
                style={{ backgroundColor: "var(--success)" }}
              />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}