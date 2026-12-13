import React, { useState } from 'react';
import { ChevronDown, Mail, MapPin, Phone, Send } from 'lucide-react';
import { useApp } from '../context/AppContext';

const FAQS = [
  {
    q: 'How does Smart Rental Finder calculate the AI Match percentage?',
    a: 'Every match percentage is computed directly from your monthly budget, distance from your selected college or workplace, required facilities (like Wi-Fi, food, AC, and security), room sharing preference, and availability. We never inflate scores for listings that fail your key criteria.',
  },
  {
    q: 'Are the owner contact numbers and distances real?',
    a: 'This prototype includes curated sample properties across Bhopal, Indore, Pune, Bengaluru, and Delhi. Owner phone numbers are clearly labeled as sample data, and distances use Google Maps or coordinate-based Haversine estimates.',
  },
  {
    q: 'Can property owners list new PGs or rooms?',
    a: 'Yes. Open List Property from the top bar, sign in with the 1-click Demo Owner account (or register), and publish a property. It immediately appears in Explore Properties and AI Recommendations.',
  },
  {
    q: 'How many properties can I compare side by side?',
    a: 'You can compare up to 3 rental properties simultaneously. Our comparison table automatically highlights both the cheapest monthly rent and the stay closest to your destination.',
  },
];

export const AboutFaqPage: React.FC = () => {
  const { navigate } = useApp();
  const [openIdx, setOpenIdx] = useState<number | null>(0);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-12">
      <section className="bg-white border border-slate-200 rounded-2xl p-8">
        <p className="text-xs font-semibold text-sky-700">About Smart Rental Finder</p>
        <h1 className="mt-2 text-3xl font-bold text-[#0F1E36] tracking-tight">
          Built to Take the Stress Out of Student & Professional Relocation
        </h1>
        <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
          Moving to a new city for university or your first tech role shouldn’t mean weeks of
          unverified broker calls and hidden costs. Smart Rental Finder combines distance-first
          discovery, transparent side-by-side comparisons, and Gemini-powered preference matching
          so you can evaluate PGs, hostels, and rental rooms in minutes.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('explore')}
            className="px-5 py-2.5 bg-[#0F1E36] text-white text-xs font-semibold rounded-xl cursor-pointer"
          >
            Explore Stays
          </button>
          <button
            type="button"
            onClick={() => navigate('recommendations')}
            className="px-5 py-2.5 bg-sky-50 text-[#0F1E36] border border-sky-200 text-xs font-semibold rounded-xl cursor-pointer"
          >
            Try AI Match
          </button>
        </div>
      </section>

      <section>
        <h2 className="text-2xl font-bold text-[#0F1E36] mb-5">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {FAQS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div
                key={item.q}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm text-[#0F1E36] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

export const ContactSupportPage: React.FC = () => {
  const { showToast, user } = useApp();
  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [topic, setTopic] = useState('Property Verification');
  const [message, setMessage] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (
      name.trim().length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
      message.trim().length < 10
    ) {
      showToast('Please enter your name, valid email, and message (min 10 chars).', 'error');
      return;
    }
    setSubmitted(true);
    showToast('Support ticket submitted! Our team will respond shortly.', 'success');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        <div className="md:col-span-5 space-y-5">
          <h1 className="text-3xl font-bold text-[#0F1E36] tracking-tight">
            Contact & Support
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            Have a question about a listing, owner onboarding, or distance calculation? Reach out
            to our support desk.
          </p>

          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 text-sm">
            <div className="flex items-start gap-3">
              <MapPin className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-[#0F1E36]">Headquarters</p>
                <p className="text-slate-600">Zone II, MP Nagar, Bhopal, MP 462011</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-[#0F1E36]">Support Email</p>
                <p className="text-slate-600">support@smartrentalfinder.in</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Phone className="w-4 h-4 text-sky-700 shrink-0 mt-1" />
              <div>
                <p className="font-semibold text-[#0F1E36]">Helpline (Sample)</p>
                <p className="text-slate-600 tabular-nums">+91 755 000 4100 (Mon–Sat, 9 AM–7 PM)</p>
              </div>
            </div>
          </div>
        </div>

        <div className="md:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
          {submitted ? (
            <div className="py-10 text-center space-y-3">
              <h2 className="text-xl font-bold text-[#0F1E36]">Message Received</h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Thank you, {name}. We’ve logged your inquiry regarding <strong>{topic}</strong>{' '}
                and will reply to {email}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSubmitted(false);
                  setMessage('');
                }}
                className="px-4 py-2 text-xs font-semibold bg-[#0F1E36] text-white rounded-lg cursor-pointer"
              >
                Send Another Inquiry
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-lg font-bold text-[#0F1E36]">Send a Support Message</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Email *
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Topic</label>
                <select
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Property Verification">Property Verification</option>
                  <option value="Owner Listing Support">Owner Listing Support</option>
                  <option value="AI Recommendation Feedback">AI Recommendation Feedback</option>
                  <option value="General Inquiry">General Inquiry</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Message *
                </label>
                <textarea
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="How can we help you?"
                  className="w-full p-3 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#0F1E36] hover:bg-[#162b4d] text-white text-sm font-semibold rounded-xl inline-flex items-center gap-2 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span>Submit Message</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
