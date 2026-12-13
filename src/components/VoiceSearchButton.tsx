import React, { useState } from 'react';
import { Mic, MicOff, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getT } from '../i18n/translations';

interface VoiceSearchButtonProps {
  onTranscript: (text: string) => void;
  className?: string;
}

interface SpeechRecognitionAlternative {
  transcript: string;
}
interface SpeechRecognitionResult {
  0: SpeechRecognitionAlternative;
}
interface SpeechRecognitionEventLike {
  results: {
    0: SpeechRecognitionResult;
  };
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

export const VoiceSearchButton: React.FC<VoiceSearchButtonProps> = ({
  onTranscript,
  className = '',
}) => {
  const { language, showToast } = useApp();
  const t = getT(language);
  const [listening, setListening] = useState(false);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [fallbackText, setFallbackText] = useState('');

  const handleVoiceClick = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechRec) {
      setFallbackOpen(true);
      showToast(
        language === 'hi'
          ? 'इस ब्राउज़र में वॉइस API उपलब्ध नहीं है। टेक्स्ट फ़ॉलबैक का उपयोग करें।'
          : 'Voice recognition unavailable in this browser. Use the quick voice-text fallback.',
        'info'
      );
      return;
    }

    try {
      const recognition = new SpeechRec();
      recognition.lang = language === 'hi' ? 'hi-IN' : 'en-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setListening(true);

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          onTranscript(transcript.trim());
          showToast(`Heard: "${transcript.trim()}"`, 'success');
        }
        setListening(false);
      };

      recognition.onerror = () => {
        setListening(false);
        setFallbackOpen(true);
      };

      recognition.onend = () => {
        setListening(false);
      };

      recognition.start();
    } catch {
      setListening(false);
      setFallbackOpen(true);
    }
  };

  const handleFallbackSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fallbackText.trim()) return;
    onTranscript(fallbackText.trim());
    setFallbackText('');
    setFallbackOpen(false);
  };

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        onClick={handleVoiceClick}
        title={t.hero.voiceTooltip}
        aria-label={t.hero.voiceTooltip}
        className={`h-9 w-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer ${
          listening
            ? 'bg-rose-600 text-white border-rose-600'
            : 'bg-slate-50 hover:bg-sky-50 text-[#0F1E36] border-slate-300'
        } ${className}`}
      >
        {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>

      {fallbackOpen && (
        <div className="absolute right-0 top-11 z-40 w-72 bg-white border border-slate-200 rounded-xl shadow-xl p-3 text-slate-900">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-[#0F1E36]">
              {language === 'hi' ? 'वॉइस सर्च फ़ॉलबैक' : 'Voice Query Fallback'}
            </span>
            <button
              type="button"
              onClick={() => setFallbackOpen(false)}
              className="text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <form onSubmit={handleFallbackSubmit} className="flex gap-1.5">
            <input
              type="text"
              value={fallbackText}
              onChange={(e) => setFallbackText(e.target.value)}
              placeholder={
                language === 'hi'
                  ? 'जैसे: भोपाल में 8000 के अंदर PG'
                  : 'e.g. PG in Bhopal under 8000'
              }
              className="flex-1 h-8 px-2.5 text-xs border border-slate-300 rounded-lg"
            />
            <button
              type="submit"
              className="px-3 h-8 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg cursor-pointer"
            >
              Go
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
