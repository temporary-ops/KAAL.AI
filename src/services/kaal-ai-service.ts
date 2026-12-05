/**
 * KAAL AI Service — runs on a local open model (see services/local-ai).
 * Coaching chat, deep insights and work-pattern analysis. Every method has a
 * heuristic fallback, so KAAL keeps working when no model is set up.
 */

import * as localAI from './local-ai';

interface SessionContext {
  focusHistory: Array<{ level: number; quality: string; duration: number }>;
  energyHistory: number[];
  contextSwitches: number;
  taskHistory: Array<{ title: string; completed: boolean; duration: number }>;
  timeOfDay: number;
  dayOfWeek: number;
}

interface AIResponse {
  insights: string[];
  recommendations: string[];
  focusPrediction: number;
  energyForecast: number[];
  suggestedBreakTime?: number;
  taskPrioritization?: Array<{ taskId: string; reason: string }>;
}

class KaalAIService {
  private lastAPICall = 0;
  // Local inference is free, but still costs battery: keep deep analysis occasional
  private MIN_API_INTERVAL = 5 * 60 * 1000;

  /** Detect a local model (bundled engine, Ollama or LM Studio). */
  async initialize() {
    await localAI.refresh();
  }

  /** True when a local model is loaded and answering. */
  isAvailable(): boolean {
    return localAI.isReady();
  }

  /**
   * Generate deep insights with the local model
   * Only called at strategic moments, not continuously
   */
  async generateDeepInsights(context: SessionContext): Promise<AIResponse> {
    // Rate limiting - prevent excessive API calls
    const now = Date.now();
    if (now - this.lastAPICall < this.MIN_API_INTERVAL) {
      console.log('⏳ API rate limit - using cached insights');
      return this.generateHeuristicInsights(context);
    }

    try {
      this.lastAPICall = now;
      
      // Construct prompt for the model
      const prompt = this.buildContextPrompt(context);
      
      // Run on the local model
      const response = await this.callModel(prompt, true);
      
      return this.parseInsightsResponse(response);
    } catch (error) {
      console.warn('Local model unavailable, falling back to heuristics:', error);
      return this.generateHeuristicInsights(context);
    }
  }

  /**
   * Quick AI nudge for immediate feedback
   * Uses lightweight heuristics, not API
   */
  generateQuickNudge(focusLevel: number, energyLevel: number, sessionDuration: number): string | null {
    // Pure heuristic - no API call needed
    if (sessionDuration >= 90 && energyLevel < 50) {
      return '☕ You\'ve been working for 90+ minutes with declining energy. Time for a break!';
    }

    if (focusLevel < 40 && sessionDuration >= 15) {
      return '🎯 Focus is slipping. Try enabling Do Not Disturb or switching tasks.';
    }

    if (focusLevel >= 85 && sessionDuration >= 45) {
      return '🔥 You\'re in deep flow! This is peak productivity time.';
    }

    return null;
  }

  /**
   * Analyze patterns and suggest optimal work schedule
   * Called once per day or on-demand, not continuously
   */
  async analyzeWorkPatterns(historicalData: {
    sessions: Array<{
      date: string;
      duration: number;
      productivity: number;
      energyLevels: number[];
      focusQuality: number;
    }>;
  }): Promise<{
    peakHours: number[];
    optimalSessionLength: number;
    recommendedBreakPattern: string;
    insights: string[];
  }> {
    try {
      const prompt = `Analyze this user's work patterns over the past week and provide personalized productivity insights:

Sessions: ${JSON.stringify(historicalData.sessions, null, 2)}

Please provide:
1. Peak productivity hours (array of hours 0-23)
2. Optimal session length in minutes
3. Recommended break pattern (e.g., "25/5 Pomodoro" or "90/15 Ultradian")
4. 3-5 actionable insights based on patterns

Format as JSON.`;

      const response = await this.callModel(prompt, true);
      return JSON.parse(response);
    } catch (error) {
      console.warn('Pattern analysis failed, using heuristics:', error);
      return this.analyzeWorkPatternsHeuristic(historicalData);
    }
  }

  /**
   * Chat with KAAL — the primary method for powering agent chat responses.
   * Sends the full user context + conversation history to the local model and gets
   * a KAAL-style response back.
   *
   * Falls back gracefully if Supabase not connected or rate-limited.
   */
  async chatWithKAAL(params: {
    userText: string;
    context: {
      tasks: Array<{ title: string; priority: string; status: string; dueDate?: string | null; estimatedMinutes?: number }>;
      energyLevel: number;
      todayFocusMinutes: number;
      streakDays: number;
      hour: number;
      continuousWorkMin: number;
      completedToday: number;
      overdueCount: number;
    };
    precomputedSignals: Array<{ label: string; weight: number; detail: string }>;
    recommendedAction: string;
    conversationHistory: Array<{ role: 'user' | 'kaal'; text: string }>;
  }): Promise<{
    text: string;
    emotion: 'encouraging' | 'coaching' | 'celebrating' | 'warning' | 'neutral';
    suggestions: string[];
    poweredByAI: boolean;
  } | null> {
    try {
      const prompt = this.buildChatPrompt(params);
      const raw = await this.callModel(prompt, true);
      return this.parseChatResponse(raw);
    } catch (err) {
      // Silently return null so the brain falls back to heuristics
      return null;
    }
  }

  lastCallDiagnostic: { path: 'local' | 'none'; error?: string } = { path: 'none' };

  /** Run a prompt on the local model. Throws 'notConfigured' when none is set up. */
  private async callModel(prompt: string, json = false): Promise<string> {
    if (!localAI.isReady()) {
      await localAI.refresh();
      if (!localAI.isReady()) {
        this.lastCallDiagnostic = { path: 'none', error: 'notConfigured' };
        throw new Error('notConfigured');
      }
    }
    try {
      const text = await localAI.complete(prompt, { json, temperature: 0.7, maxTokens: 1200 });
      this.lastCallDiagnostic = { path: 'local' };
      return text;
    } catch (e: any) {
      this.lastCallDiagnostic = { path: 'none', error: String(e?.message ?? e) };
      throw e;
    }
  }

  /** Alias with a clearer name for new code. */
  async callModelRaw(prompt: string, json = false): Promise<string> {
    return this.callModel(prompt, json);
  }

  /**
   * Private: Build the full KAAL chat system prompt with all context
   */
  /**
   * Streaming coach reply in plain text (fast first token, short answers).
   * Returns null when no local model is available or it fails.
   */
  async streamChat(
    params: Parameters<KaalAIService['chatWithKAAL']>[0],
    onText: (textSoFar: string) => void,
  ): Promise<string | null> {
    if (!localAI.isReady()) return null;
    try {
      const prompt = this.buildChatPrompt(params, 'text');
      const text = await localAI.chatStream([{ role: 'user', content: prompt }], onText, {
        temperature: 0.7,
        maxTokens: 320,
      });
      this.lastCallDiagnostic = { path: 'local' };
      return text.trim() || null;
    } catch (e: any) {
      this.lastCallDiagnostic = { path: 'none', error: String(e?.message ?? e) };
      return null;
    }
  }

  private buildChatPrompt(params: {
    userText: string;
    context: {
      tasks: Array<{ title: string; priority: string; status: string; dueDate?: string | null; estimatedMinutes?: number }>;
      energyLevel: number;
      todayFocusMinutes: number;
      streakDays: number;
      hour: number;
      continuousWorkMin: number;
      completedToday: number;
      overdueCount: number;
    };
    precomputedSignals: Array<{ label: string; weight: number; detail: string }>;
    recommendedAction: string;
    conversationHistory: Array<{ role: 'user' | 'kaal'; text: string }>;
  }, format: 'json' | 'text' = 'json'): string {
    const { userText, context, precomputedSignals, recommendedAction, conversationHistory } = params;
    const { tasks, energyLevel, todayFocusMinutes, streakDays, hour, continuousWorkMin, completedToday, overdueCount } = context;

    const now      = new Date();
    const timeStr  = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const dayStr   = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][now.getDay()];
    const pending  = tasks.filter(t => t.status !== 'completed');
    const overdue  = tasks.filter(t => t.dueDate && new Date(t.dueDate) < now && t.status !== 'completed');

    const taskSummary = pending.slice(0, 8).map((t, i) =>
      `  ${i + 1}. "${t.title}" [${t.priority}] ${t.dueDate ? `due ${new Date(t.dueDate).toLocaleDateString()}` : ''} ${overdue.some(o => o.title === t.title) ? '⚠️ OVERDUE' : ''}`
    ).join('\n');

    const recentHistory = conversationHistory.slice(-4).map(m =>
      `${m.role === 'kaal' ? 'KAAL' : 'User'}: ${m.text.slice(0, 200)}`
    ).join('\n');

    const signalSummary = precomputedSignals.slice(0, 5).map(s =>
      `  • ${s.label} (${Math.round(s.weight * 100)}%) — ${s.detail}`
    ).join('\n');

    return `You are KAAL — a personal assistant that helps people decide what to do next and get it done. You can see the user's tasks, energy and focus time below; use them. You run privately on the user's own computer.

KAAL's rules:
- Decisive: say what you're recommending, not what they "could" try.
- Specific: always use actual task names, real numbers, real times from the context below.
- Direct: no filler phrases. Every sentence earns its place.
- Practical: starting is harder than continuing, so make the first step small; too many options cause paralysis, so pick one; vague advice is useless.
- Concise: 2–3 short paragraphs max.

═══ LIVE CONTEXT — ${timeStr}, ${dayStr} ═══
Energy: ${energyLevel}/5 | Focus today: ${todayFocusMinutes} min | Continuous work: ${Math.round(continuousWorkMin)} min
Completed today: ${completedToday} | Overdue: ${overdueCount} | Streak: ${streakDays} days

TASK QUEUE (${pending.length} pending):
${taskSummary || '  (empty)'}

═══ PRE-ANALYZED SIGNALS ═══
${signalSummary || '  No strong signals right now'}
My recommended action: ${recommendedAction}

═══ RECENT CONVERSATION ═══
${recentHistory || '  (start of conversation)'}

═══ USER SAID ═══
"${userText}"

Respond as KAAL — reference the actual tasks above by name. ${
  format === 'text'
    ? 'Reply in plain text only: 2 to 4 short sentences, no markdown, no lists, no preamble.'
    : `Return ONLY valid JSON (no markdown):
{"text":"your response — use \\n for line breaks","emotion":"coaching|encouraging|celebrating|warning|neutral","suggestions":["action 1","action 2","action 3"]}`
}`;
  }

  /**
   * Private: Parse the chat JSON response from the model.
   * Lenient — handles markdown wrappers, partial JSON, and plain text fallback.
   */
  private parseChatResponse(raw: string): {
    text: string;
    emotion: 'encouraging' | 'coaching' | 'celebrating' | 'warning' | 'neutral';
    suggestions: string[];
    poweredByAI: boolean;
  } | null {
    if (!raw || typeof raw !== 'string' || raw.trim().length < 5) return null;

    const validEmotions = ['encouraging', 'coaching', 'celebrating', 'warning', 'neutral'] as const;

    // ── Attempt 1: strip markdown fences and parse JSON ─────────────────────
    try {
      const cleaned = raw
        .replace(/```json\s*/gi, '')
        .replace(/```\s*/gi, '')
        .trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.text && typeof parsed.text === 'string' && parsed.text.length > 5) {
          return {
            text: parsed.text,
            emotion: validEmotions.includes(parsed.emotion) ? parsed.emotion : 'neutral',
            suggestions: Array.isArray(parsed.suggestions)
              ? parsed.suggestions.filter((s: unknown) => typeof s === 'string').slice(0, 4)
              : [],
            poweredByAI: true,
          };
        }
      }
    } catch { /* try next strategy */ }

    // ── Attempt 2: JSON has unescaped newlines — try to fix it ───────────────
    try {
      const cleaned = raw.replace(/```json\s*/gi, '').replace(/```\s*/gi, '').trim();
      const fixed = cleaned.replace(/:\s*"((?:[^"\\]|\\[\s\S])*?)"/g, (match, p1) => {
        const escaped = p1.replace(/\n/g, '\\n').replace(/\r/g, '\\r');
        return `: "${escaped}"`;
      });
      const jsonMatch = fixed.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        if (parsed.text && typeof parsed.text === 'string' && parsed.text.length > 5) {
          return {
            text: parsed.text,
            emotion: validEmotions.includes(parsed.emotion) ? parsed.emotion : 'neutral',
            suggestions: Array.isArray(parsed.suggestions)
              ? parsed.suggestions.filter((s: unknown) => typeof s === 'string').slice(0, 4)
              : [],
            poweredByAI: true,
          };
        }
      }
    } catch { /* try next strategy */ }

    // ── Attempt 3: the model returned plain text (not JSON) — use it directly ───
    // This happens when the model ignores the JSON instruction.
    const plainText = raw
      .replace(/```json\s*/gi, '')
      .replace(/```\s*/gi, '')
      .replace(/^\s*\{[\s\S]*"text"\s*:\s*"/, '')  // strip partial JSON prefix
      .trim();

    if (plainText.length > 20) {
      // Guess emotion from content
      const lower = plainText.toLowerCase();
      const emotion: typeof validEmotions[number] =
        /great|excellent|amazing|congrat|well done|crushing|momentum/.test(lower) ? 'celebrating' :
        /warn|urgent|overdue|deadline|behind|critical/.test(lower)               ? 'warning'     :
        /can do|you got|believe|capable|progress/.test(lower)                     ? 'encouraging' :
        /suggest|recommend|try|consider|let's|focus|start/.test(lower)           ? 'coaching'    :
        'neutral';

      return {
        text: plainText.slice(0, 800),
        emotion,
        suggestions: [],
        poweredByAI: true,
      };
    }

    return null;
  }

  /**
   * Private: Build context-aware prompt
   */
  private buildContextPrompt(context: SessionContext): string {
    return `You are KAAL, a personal productivity assistant. Analyze this work session and provide insights:

Current Context:
- Time: ${new Date().toLocaleTimeString()}
- Day: ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][context.dayOfWeek]}
- Recent Focus Levels: ${context.focusHistory.map(f => f.level).join(', ')}
- Recent Energy Levels: ${context.energyHistory.join(', ')}
- Context Switches: ${context.contextSwitches}

Based on this data, provide:
1. 2-3 actionable insights about their current work patterns
2. 2-3 specific recommendations for improving focus/energy
3. Predicted focus level for next hour (0-100)
4. 6-hour energy forecast (array of 6 numbers, 0-100)
5. Suggested break time in minutes (if applicable)

Format as JSON with keys: insights (array), recommendations (array), focusPrediction (number), energyForecast (array), suggestedBreakTime (number or null).`;
  }

  /**
   * Private: Parse the insights response
   */
  private parseInsightsResponse(response: string): AIResponse {
    try {
      // Try to extract JSON from response
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]);
      }
    } catch (error) {
      console.warn('Failed to parse model response:', error);
    }

    // Fallback
    return {
      insights: ['AI analysis in progress...'],
      recommendations: ['Continue your current work pattern'],
      focusPrediction: 75,
      energyForecast: [75, 70, 65, 70, 75, 80]
    };
  }

  /**
   * Private: Heuristic-based insights (no API needed)
   */
  private generateHeuristicInsights(context: SessionContext): AIResponse {
    const avgFocus = context.focusHistory.length > 0
      ? context.focusHistory.reduce((sum, f) => sum + f.level, 0) / context.focusHistory.length
      : 75;

    const avgEnergy = context.energyHistory.length > 0
      ? context.energyHistory.reduce((sum, e) => sum + e, 0) / context.energyHistory.length
      : 75;

    const insights: string[] = [];
    const recommendations: string[] = [];

    // Pattern detection
    if (avgFocus < 60) {
      insights.push('Your focus has been below optimal levels this session');
      recommendations.push('Try enabling Do Not Disturb mode and closing unnecessary apps');
    }

    if (avgEnergy < 50) {
      insights.push('Energy levels are declining - this is normal for extended sessions');
      recommendations.push('Take a 10-15 minute break to recharge');
    }

    if (context.contextSwitches > 10) {
      insights.push('High number of context switches detected - this fragments focus');
      recommendations.push('Block specific time for single-task deep work');
    }

    // Time-based recommendations
    const hour = context.timeOfDay;
    if (hour >= 14 && hour <= 16 && avgEnergy < 60) {
      recommendations.push('Afternoon energy dip detected - perfect time for routine tasks, not creative work');
    }

    if (insights.length === 0) {
      insights.push('You\'re maintaining good focus and energy levels');
      recommendations.push('Keep up the current work pattern');
    }

    // Simple forecasting
    const energyForecast = this.forecastEnergy(avgEnergy, hour);

    return {
      insights,
      recommendations,
      focusPrediction: Math.max(50, avgFocus - 5), // Slight decline prediction
      energyForecast,
      suggestedBreakTime: avgEnergy < 50 ? 15 : undefined
    };
  }

  /**
   * Private: Heuristic work pattern analysis
   */
  private analyzeWorkPatternsHeuristic(data: any): any {
    // Simple statistical analysis
    const sessions = data.sessions || [];
    
    // Find peak hours by averaging productivity by hour
    const hourlyProductivity: { [hour: number]: number[] } = {};
    sessions.forEach((session: any) => {
      const hour = new Date(session.date).getHours();
      if (!hourlyProductivity[hour]) hourlyProductivity[hour] = [];
      hourlyProductivity[hour].push(session.productivity);
    });

    const peakHours = Object.entries(hourlyProductivity)
      .map(([hour, prods]) => ({
        hour: parseInt(hour),
        avg: prods.reduce((a, b) => a + b, 0) / prods.length
      }))
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 4)
      .map(h => h.hour)
      .sort();

    // Calculate average session duration
    const avgDuration = sessions.length > 0
      ? sessions.reduce((sum: number, s: any) => sum + s.duration, 0) / sessions.length
      : 90;

    return {
      peakHours: peakHours.length > 0 ? peakHours : [9, 10, 14, 15],
      optimalSessionLength: Math.round(avgDuration),
      recommendedBreakPattern: avgDuration > 60 ? '90/15 Ultradian' : '25/5 Pomodoro',
      insights: [
        `Your most productive hours are typically ${peakHours.join(', ')}:00`,
        `Average session length is ${Math.round(avgDuration)} minutes`,
        'Consider scheduling demanding tasks during your peak hours'
      ]
    };
  }

  /**
   * Private: Simple energy forecasting
   */
  private forecastEnergy(current: number, hour: number): number[] {
    const forecast: number[] = [];
    
    for (let i = 0; i < 6; i++) {
      const futureHour = (hour + i) % 24;
      let energy = current;
      
      // Morning peak (9-11)
      if (futureHour >= 9 && futureHour <= 11) {
        energy = Math.min(100, current + 15);
      }
      // Afternoon dip (14-16)
      else if (futureHour >= 14 && futureHour <= 16) {
        energy = Math.max(40, current - 20);
      }
      // Evening decline (18+)
      else if (futureHour >= 18) {
        energy = Math.max(30, current - 30);
      }
      
      forecast.push(Math.round(energy));
    }
    
    return forecast;
  }
}

// Singleton instance
export const kaalAI = new KaalAIService();