import React, { useState, useEffect, useRef } from 'react';
import { Sparkles, Send, User, Bot, RotateCcw } from 'lucide-react';
import Button from '../common/Button';
import Modal from '../common/Modal';
import api from '../../services/api';
import toast from 'react-hot-toast';

export const PatientAiAssistant = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([]);
  const [disclaimer, setDisclaimer] = useState(
    'Educational health guidance only — consult a qualified doctor for medical advice.'
  );
  const chatEndRef = useRef(null);

  const fetchGuidance = async (promptText = '', appendUserMsg = false) => {
    const trimmed = promptText.trim();
    if (appendUserMsg && trimmed) {
      setMessages((prev) => [...prev, { sender: 'user', text: trimmed }]);
    }

    setLoading(true);
    try {
      const res = await api.post('/ai/patient-assistant', {
        message: trimmed,
      });
      if (res.data.success) {
        const d = res.data.data;
        if (d.disclaimer) setDisclaimer(d.disclaimer);
        setMessages((prev) => [
          ...prev,
          {
            sender: 'assistant',
            text: d.reply,
          },
        ]);
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to reach Medi Vault AI Assistant.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleOpen = () => setIsOpen(true);
    window.addEventListener('open-medivault-ai-assistant', handleOpen);
    return () => window.removeEventListener('open-medivault-ai-assistant', handleOpen);
  }, []);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      fetchGuidance('', false);
    }
  }, [isOpen]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!question.trim() || loading) return;
    const text = question.trim();
    setQuestion('');
    fetchGuidance(text, true);
  };

  return (
    <>
      {/* Floating AI Care Guide Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="no-print fixed bottom-5 right-5 z-40 inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-gradient-to-r from-medivault-900 via-medivault-800 to-cyan-600 text-white shadow-xl hover:shadow-2xl hover:scale-[1.03] transition-all cursor-pointer border border-cyan-400/40"
        title="Open Medi Vault AI Health Guide"
      >
        <Sparkles className="w-4 h-4 text-cyan-300 animate-pulse" />
        <span className="text-xs font-bold tracking-wide">AI Health Guide</span>
      </button>

      {/* Clean Minimal Chat Modal */}
      {isOpen && (
        <Modal
          isOpen={isOpen}
          onClose={() => setIsOpen(false)}
          title="Medi Vault AI Health Assistant"
          subtitle="Ask any health question in Hindi (Hinglish) or English"
          maxWidth="max-w-xl"
        >
          <div className="flex flex-col space-y-3 text-xs">
            {/* Minimal Reset Row */}
            <div className="flex items-center justify-end pb-1">
              <button
                type="button"
                onClick={() => {
                  setMessages([]);
                  fetchGuidance('', false);
                }}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Clear Chat
              </button>
            </div>

            {/* Clean Chat Thread */}
            <div className="h-[380px] overflow-y-auto space-y-3 pr-1 bg-slate-50/60 rounded-2xl p-3.5 border border-slate-200/70">
              {messages.map((m, idx) =>
                m.sender === 'user' ? (
                  <div key={idx} className="flex justify-end">
                    <div className="max-w-[82%] px-3.5 py-2.5 rounded-2xl rounded-br-sm bg-medivault-800 text-white shadow-xs flex items-start gap-2">
                      <span className="leading-relaxed">{m.text}</span>
                      <User className="w-3.5 h-3.5 text-cyan-300 shrink-0 mt-0.5" />
                    </div>
                  </div>
                ) : (
                  <div key={idx} className="flex justify-start">
                    <div className="max-w-[88%] p-3.5 rounded-2xl rounded-bl-sm bg-white border border-slate-200 text-slate-800 shadow-xs space-y-1">
                      <div className="flex items-center gap-1.5 text-[10px] font-bold text-cyan-700">
                        <Bot className="w-3.5 h-3.5 text-cyan-600" />
                        Medi Vault AI
                      </div>
                      <p className="leading-relaxed text-xs text-slate-800">{m.text}</p>
                    </div>
                  </div>
                )
              )}

              {loading && (
                <div className="flex justify-start">
                  <div className="px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-500 flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-cyan-600 animate-spin" />
                    <span>Checking...</span>
                  </div>
                </div>
              )}
              <div ref={chatEndRef} />
            </div>

            {/* Chat Input */}
            <form onSubmit={handleSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Apna sawaal Hindi (Hinglish) ya English mein likhein..."
                className="flex-1 text-xs rounded-xl border-slate-300 focus:border-medivault-500 focus:ring-medivault-500 bg-white px-3.5 py-2.5"
              />
              <Button type="submit" variant="primary" size="sm" loading={loading} icon={Send}>
                Send
              </Button>
            </form>

            {/* Minimal Single-Line Disclaimer */}
            <p className="text-[10px] text-slate-400 text-center">{disclaimer}</p>
          </div>
        </Modal>
      )}
    </>
  );
};

export default PatientAiAssistant;
