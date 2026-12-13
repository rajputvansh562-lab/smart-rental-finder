import React, { useEffect, useRef, useState } from 'react';
import { Bot, MessageSquare, RotateCcw, Send, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DESTINATION_HUBS } from '../data/mockProperties';
import { getT } from '../i18n/translations';
import { authFetch } from '../lib/firebase';
import { RentMateMatchedItem, RentMateMessage } from '../types/rental';
import { calculateDistanceKm, formatINR } from '../utils/distance';
import { PropertyImage } from './PropertyImage';
import { VoiceSearchButton } from './VoiceSearchButton';

const CHAT_STORAGE_KEY = 'srf_chat_history_v1';

function buildWelcomeMessage(language: 'en' | 'hi'): RentMateMessage {
  return {
    id: 'welcome',
    role: 'assistant',
    text:
      language === 'hi'
        ? 'नमस्ते! मैं RentMate AI हूँ। मुझसे पूछें जैसे: "TIT College Bhopal के पास ₹6000 में लड़कियों का PG दिखाएं" या "MANIT के पास खाना और Wi-Fi वाला हॉस्टल"।'
        : 'Hi! I am RentMate AI, your personal rental assistant. Ask me anything like "Find a girls PG near TIT College Bhopal under ₹6000" and I will filter, ask quick follow-ups, and explain each match.',
    timestamp: new Date().toISOString(),
  };
}

export const AiAssistantWidget: React.FC = () => {
  const {
    properties,
    selectedDestination,
    navigate,
    language,
    aiAssistantOpen,
    setAiAssistantOpen,
  } = useApp();
  const t = getT(language);

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<RentMateMessage[]>(() => {
    try {
      const raw = localStorage.getItem(CHAT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RentMateMessage[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return [buildWelcomeMessage('en')];
  });

  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(messages.slice(-30)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    if (aiAssistantOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, loading, aiAssistantOpen]);

  const samplePrompts =
    language === 'hi'
      ? [
          'TIT College Bhopal के पास ₹6000 में गर्ल्स PG',
          'MANIT के पास ₹8000 में खाना और Wi-Fi वाला PG',
          'पुणे हिंजेवाड़ी के पास AC वाला रूम',
        ]
      : [
          'Find a girls PG near TIT College Bhopal under ₹6000',
          'Find a PG near MANIT under ₹8000 with food and Wi-Fi',
          'Cheapest verified hostel under ₹6500',
        ];

  const resetChat = () => {
    const welcome = buildWelcomeMessage(language);
    setMessages([welcome]);
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify([welcome]));
    } catch {
      // ignore
    }
  };

  const resolveHubCoordsFromHistory = (currentMsg: string) => {
    const combined = [...messages.slice(-4).map((m) => m.text), currentMsg].join(' ').toLowerCase();
    const matchedHub = DESTINATION_HUBS.find(
      (h) =>
        combined.includes(h.shortName.toLowerCase()) ||
        (h.shortName === 'TIT College Bhopal' && combined.includes('tit')) ||
        (h.shortName === 'MANIT Bhopal' && combined.includes('manit')) ||
        (h.shortName === 'AIIMS Bhopal' && combined.includes('aiims')) ||
        (h.shortName === 'LNCT Bhopal' && combined.includes('lnct')) ||
        (h.shortName === 'DU North Campus' && combined.includes('north campus'))
    );
    return matchedHub || selectedDestination;
  };

  const sendMessage = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || loading) return;

    const userMsg: RentMateMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput('');
    setLoading(true);

    const activeHub = resolveHubCoordsFromHistory(trimmed);

    try {
      const payloadProps = properties.map((p) => ({
        ...p,
        computedDistanceKm: calculateDistanceKm(activeHub.lat, activeHub.lng, p.lat, p.lng),
      }));

      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: messages.slice(-8).map((m) => ({ role: m.role, text: m.text })),
          properties: payloadProps,
          destinationName: activeHub.shortName,
          destinationLat: activeHub.lat,
          destinationLng: activeHub.lng,
          language,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        matchedItems?: RentMateMatchedItem[];
        matchedPropertyIds?: string[];
        followUpQuestion?: string;
        source?: string;
      };

      const matchedItems: RentMateMatchedItem[] =
        data.matchedItems && data.matchedItems.length > 0
          ? data.matchedItems
          : (data.matchedPropertyIds || []).map((pid) => ({
              propertyId: pid,
              reason: 'Matches your budget, location, and facility preferences.',
            }));

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text:
            data.reply ||
            (language === 'hi'
              ? 'मैं आपकी मदद नहीं कर सका। कृपया दोबारा प्रयास करें।'
              : 'Sorry, I could not process that query right now.'),
          matchedItems,
          followUpQuestion: data.followUpQuestion,
          source: data.source,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text:
            language === 'hi'
              ? 'नेटवर्क त्रुटि। कृपया पुनः प्रयास करें।'
              : 'Network error reaching RentMate AI. Please try again.',
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      {/* Floating Chatbot Icon at Bottom-Right */}
      {!aiAssistantOpen && (
        <button
          type="button"
          onClick={() => setAiAssistantOpen(true)}
          className="fixed bottom-5 right-5 z-40 px-4 py-3 bg-[#0F1E36] hover:bg-[#162b4d] text-white rounded-full shadow-xl border border-sky-400/40 inline-flex items-center gap-2.5 text-xs sm:text-sm font-semibold transition-transform hover:scale-105 cursor-pointer"
          aria-label="Open RentMate AI Assistant"
        >
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <MessageSquare className="w-4 h-4 text-sky-300" />
          <span>{t.assistant.openBtn}</span>
        </button>
      )}

      {/* Modern RentMate AI Chat Drawer */}
      {aiAssistantOpen && (
        <div className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] sm:w-[440px] h-[590px] max-h-[84vh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="bg-[#0F1E36] text-white px-4 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
                <Bot className="w-4 h-4 text-sky-300" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-sm font-bold leading-tight">{t.assistant.title}</p>
                  <Sparkles className="w-3.5 h-3.5 text-sky-300" />
                </div>
                <p className="text-[11px] text-sky-200">{t.assistant.subtitle}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={resetChat}
                title="Clear chat history"
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Clear chat history"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setAiAssistantOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
                aria-label="Close RentMate AI"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Chat Messages */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
            {messages.map((msg, idx) => {
              const isLatestAssistant =
                msg.role === 'assistant' && idx === messages.length - 1;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F1E36] text-white rounded-br-sm'
                        : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-xs'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.source && (
                      <p className="mt-1 text-[10px] text-slate-400">
                        {msg.source === 'gemini' ? 'RentMate AI · Gemini' : 'RentMate AI · Smart Match'}
                      </p>
                    )}
                  </div>

                  {/* Quick Follow-Up Reply Buttons when AI asks a clarifying question */}
                  {isLatestAssistant && msg.followUpQuestion && !loading && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => sendMessage(msg.followUpQuestion!)}
                        className="px-3 py-1.5 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] transition-colors cursor-pointer"
                      >
                        {msg.followUpQuestion}
                      </button>
                      <button
                        type="button"
                        onClick={() => sendMessage('Show all matching options')}
                        className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        Show all options
                      </button>
                    </div>
                  )}

                  {/* Property Recommendation Cards Inside Chat */}
                  {msg.matchedItems && msg.matchedItems.length > 0 && (
                    <div className="mt-2.5 w-full space-y-2.5">
                      {msg.matchedItems.map((item) => {
                        const prop = properties.find((p) => p.id === item.propertyId);
                        if (!prop) return null;
                        const activeHub = resolveHubCoordsFromHistory(msg.text);
                        const dist = calculateDistanceKm(
                          activeHub.lat,
                          activeHub.lng,
                          prop.lat,
                          prop.lng
                        );
                        return (
                          <div
                            key={prop.id}
                            className="bg-white border border-slate-200 rounded-xl p-3 shadow-xs space-y-2"
                          >
                            <div className="flex gap-3 items-start">
                              <div className="w-16 h-16 rounded-lg overflow-hidden bg-slate-100 shrink-0">
                                <PropertyImage
                                  src={prop.images[0]}
                                  alt={prop.name}
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2">
                                  <div className="flex items-center gap-1 min-w-0">
                                    <p className="text-xs font-bold text-[#0F1E36] truncate">
                                      {prop.name}
                                    </p>
                                    {prop.verificationStatus === 'verified' && (
                                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                    )}
                                  </div>
                                  <span className="text-xs font-extrabold text-[#0F1E36] tabular-nums shrink-0">
                                    {formatINR(prop.monthlyRent)}/mo
                                  </span>
                                </div>
                                <p className="text-[11px] text-slate-600 truncate tabular-nums mt-0.5">
                                  ~{dist} km from {activeHub.shortName} · {prop.locality} · {prop.genderAllowed}
                                </p>
                                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                                  {prop.facilities.slice(0, 4).join(' · ')}
                                </p>
                              </div>
                            </div>

                            {/* Why this property matches */}
                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                              <p className="text-[11px] text-sky-900 bg-sky-50 px-2.5 py-1 rounded-md flex-1 leading-snug">
                                {item.reason}
                              </p>
                              <button
                                type="button"
                                onClick={() => {
                                  navigate('property', prop.id);
                                  setAiAssistantOpen(false);
                                }}
                                className="px-3 py-1.5 text-[11px] font-semibold bg-[#0F1E36] text-white rounded-lg hover:bg-[#162b4d] whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                View Details
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}

            {/* Typing Animation */}
            {loading && (
              <div className="flex items-start">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-3.5 py-2.5 inline-flex items-center gap-1.5 shadow-xs">
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-bounce [animation-delay:0ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-bounce [animation-delay:150ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-bounce [animation-delay:300ms]" />
                  <span className="ml-1 text-[11px] text-slate-500">
                    {language === 'hi' ? 'RentMate AI सोच रहा है...' : 'RentMate AI is searching...'}
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Suggested Questions */}
          <div className="px-3 py-2 bg-white border-t border-slate-100 flex gap-1.5 overflow-x-auto shrink-0">
            {samplePrompts.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => sendMessage(p)}
                className="px-2.5 py-1 text-[11px] font-medium bg-sky-50 hover:bg-sky-100 text-[#0F1E36] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={t.assistant.placeholder}
              className="flex-1 h-9 px-3 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-sky-600"
            />
            <VoiceSearchButton onTranscript={(txt) => sendMessage(txt)} />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="h-9 px-3 bg-[#0F1E36] hover:bg-[#162b4d] disabled:opacity-50 text-white rounded-lg inline-flex items-center justify-center cursor-pointer"
              aria-label={t.assistant.send}
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </>
  );
};
